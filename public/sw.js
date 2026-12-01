// Service worker (U8): opens instantly from the last copy, then refreshes (stale-while-revalidate), and works offline.
//  - Opening a tab (a full page load): served from the cache at once and fetched again in the background; when the
//    fresh copy lands, the page is told and refreshes its data in place.
//  - Switching tabs inside the app (Next's data requests): network first, the saved copy when offline or slow.
//  - Next's hashed static files: cache first (they never change).
//  - Everything else (API calls, sign-in): straight to the network, never cached.
// Plus Web Push for the morning briefing (unchanged).
const VERSION = "v2";
const PAGES = `claudio-pages-${VERSION}`;
const STATIC = `claudio-static-${VERSION}`;
const TABS = ["/", "/running", "/strength", "/nutrition"];

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (![PAGES, STATIC].includes(k)) await caches.delete(k);
  await self.clients.claim();
})()));

const isTab = (path) => TABS.includes(path);
// One cache entry per tab and kind: the full page, or the data Next fetches when you switch tabs.
const keyFor = (req, url) => new Request(`${url.origin}${url.pathname}${req.headers.get("RSC") ? "?__rsc" : ""}`);
const cacheable = (res) => res && res.ok && !res.redirected && res.type === "basic" && !/\/login/.test(res.url);

async function tell(path, at) {
  for (const c of await self.clients.matchAll({ type: "window" })) c.postMessage({ type: "fresh", path, at });
}

async function revalidate(req, url, key) {
  try {
    const res = await fetch(req);
    if (cacheable(res)) {
      const copy = res.clone();
      const headers = new Headers(copy.headers);
      headers.set("x-sw-cached-at", new Date().toISOString());
      const body = await copy.blob();
      await (await caches.open(PAGES)).put(key, new Response(body, { status: copy.status, statusText: copy.statusText, headers }));
    }
    return res;
  } catch {
    return null;
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") {
    // Signing out clears the saved pages.
    const url = new URL(req.url);
    if (req.method === "POST" && url.pathname === "/api/auth/logout") event.waitUntil(caches.delete(PAGES));
    return;
  }
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) (await caches.open(STATIC)).put(req, res.clone());
      return res;
    })());
    return;
  }

  const rsc = Boolean(req.headers.get("RSC"));
  if (!isTab(url.pathname) || (!rsc && req.mode !== "navigate") || req.headers.get("Next-Router-Prefetch")) return;

  const key = keyFor(req, url);
  if (rsc) {
    event.respondWith((async () => {
      const net = revalidate(req, url, key);
      const slow = new Promise((r) => setTimeout(() => r(null), 4000));
      const res = await Promise.race([net, slow]);
      if (res) return res;
      return (await caches.match(key)) ?? (await net) ?? Response.error();
    })());
    return;
  }
  event.respondWith((async () => {
    const cached = await caches.match(key);
    const fresh = revalidate(req, url, key);
    if (cached) {
      // Shown at once; the page refreshes itself when the background copy arrives.
      event.waitUntil(fresh.then((res) => (res && cacheable(res) ? tell(url.pathname, new Date().toISOString()) : null)));
      return cached;
    }
    const res = await fresh;
    return res ?? new Response("<!doctype html><meta name=viewport content='width=device-width'><body style='font-family:system-ui;padding:40px 20px;background:#faf9f5;color:#1f1e1c'><h1 style='font-family:Georgia,serif;font-weight:400'>You're offline</h1><p>Open Claudio once with a connection and Today will work offline after that.</p>",
      { status: 503, headers: { "content-type": "text/html; charset=utf-8" } });
  })());
});

// Warm the cache for the other tabs once a page has loaded, so they open offline too.
self.addEventListener("message", (event) => {
  if (event.data?.type !== "warm") return;
  event.waitUntil(Promise.all(TABS.map(async (p) => {
    const url = new URL(p, self.location.origin);
    const key = new Request(url.href);
    if (await caches.match(key)) return;
    await revalidate(new Request(url.href, { credentials: "same-origin" }), url, key);
  })));
});

self.addEventListener("push", (event) => {
  let data = { title: "Claudio PT", body: "", url: "/" };
  try { data = { ...data, ...event.data.json() }; } catch {}
  event.waitUntil(self.registration.showNotification(data.title, {
    body: data.body, icon: "/icons/claudio-192.png", badge: "/icons/claudio-192.png", data: { url: data.url },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      if ("focus" in c) { await c.navigate(url).catch(() => {}); return c.focus(); }
    }
    return self.clients.openWindow(url);
  })());
});
