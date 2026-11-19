"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "Today", icon: "M12 3v2m0 14v2m9-9h-2M5 12H3m15.4-6.4-1.4 1.4M7 17l-1.4 1.4m12.8 0L17 17M7 7 5.6 5.6M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z" },
  { href: "/running", label: "Running", icon: "M13 4a2 2 0 1 0 0-.01M7 21l3-6 3 2v4m-6-9 3-3 4 1 3 3 3 1" },
  { href: "/strength", label: "Strength", icon: "M6 7v10M3 9v6m15-8v10m3-8v6M6 12h12" },
  { href: "/nutrition", label: "Food", icon: "M7 3v8a2 2 0 0 0 2 2v8M11 3v6M3 3v6a4 4 0 0 0 4 4m10 8V3c-2 0-4 3-4 7h4" },
  { href: "/lifestyle", label: "Life", icon: "M20 12a8 8 0 1 1-8-8 6 6 0 0 0 8 8Z" },
];

export function TabBar() {
  const path = usePathname();
  if (path.startsWith("/login")) return null;
  const tab = TABS.find((t) => (t.href === "/" ? path === "/" : path.startsWith(t.href)))?.label.toLowerCase() ?? "coach";
  return (
    <>
      {!path.startsWith("/coach") && (
        <Link href={`/coach?tab=${tab}`} aria-label="Ask the coach"
          className="fixed right-4 z-20 flex h-14 w-14 items-center justify-center rounded-full bg-accent text-white shadow-lg"
          style={{ bottom: "calc(84px + env(safe-area-inset-bottom))" }}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
          </svg>
        </Link>
      )}
      <nav className="fixed inset-x-0 bottom-0 z-10 border-t line backdrop-blur-md"
        style={{ background: "color-mix(in srgb, var(--card) 88%, transparent)", paddingBottom: "env(safe-area-inset-bottom)" }}>
        <ul className="mx-auto flex max-w-xl justify-around">
          {TABS.map((t) => {
            const active = t.href === "/" ? path === "/" : path.startsWith(t.href);
            return (
              <li key={t.href}>
                <Link href={t.href} className={`flex w-16 flex-col items-center gap-0.5 py-2 text-[11px] ${active ? "text-accent" : "muted"}`}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={t.icon} /></svg>
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
