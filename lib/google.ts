/** Google OAuth (sign-in + Calendar read-only) and the Calendar API, without an auth library. */
import { decrypt, encrypt } from "./crypto";
import { env } from "./env";
import { getSetting, setSetting } from "./settings";

const SCOPES = ["openid", "email", "https://www.googleapis.com/auth/calendar.readonly"];
const REFRESH_KEY = "google_refresh_token";

export function redirectUri() {
  return `${env("APP_URL")}/api/auth/callback`;
}

export function authUrl(state: string, forceConsent: boolean) {
  const p = new URLSearchParams({
    client_id: env("GOOGLE_CLIENT_ID"),
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    include_granted_scopes: "true",
    login_hint: process.env.ALLOWED_EMAIL ?? "",
    state,
  });
  // Google only returns a refresh token on consent; ask for it until we have one stored.
  if (forceConsent) p.set("prompt", "consent");
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

type TokenResponse = { access_token: string; expires_in: number; refresh_token?: string; id_token?: string; scope?: string };

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET"), ...body }),
  });
  if (!r.ok) throw new Error(`Google token error ${r.status}: ${await r.text()}`);
  return r.json();
}

/** Exchange the callback code. Returns the verified email. Stores the refresh token encrypted. */
export async function exchangeCode(code: string): Promise<{ email: string; hasCalendar: boolean }> {
  const t = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: redirectUri() });
  if (!t.id_token) throw new Error("No id_token from Google");
  // The id_token comes straight from Google's token endpoint over TLS, so its claims can be read directly.
  const claims = JSON.parse(Buffer.from(t.id_token.split(".")[1], "base64url").toString());
  if (!claims.email_verified) throw new Error("Google email not verified");
  const email = String(claims.email).toLowerCase();
  if (email !== env("ALLOWED_EMAIL").toLowerCase()) return { email, hasCalendar: false };
  if (t.refresh_token) await setSetting(REFRESH_KEY, encrypt(t.refresh_token));
  return { email, hasCalendar: (t.scope ?? "").includes("calendar.readonly") };
}

export async function hasRefreshToken() {
  return Boolean(await getSetting(REFRESH_KEY));
}

let cached: { token: string; exp: number } | null = null;

async function accessToken(): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const stored = await getSetting(REFRESH_KEY);
  if (!stored) throw new Error("Google Calendar isn't connected: sign in again from Settings.");
  const t = await tokenRequest({ refresh_token: decrypt(stored), grant_type: "refresh_token" });
  cached = { token: t.access_token, exp: Date.now() + t.expires_in * 1000 };
  return t.access_token;
}

async function gcal<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const url = `https://www.googleapis.com/calendar/v3${path}?${new URLSearchParams(params)}`;
  const r = await fetch(url, { headers: { authorization: `Bearer ${await accessToken()}` } });
  if (!r.ok) throw new Error(`Google Calendar ${r.status}: ${await r.text()}`);
  return r.json();
}

export type GCalendar = { id: string; summary: string; primary?: boolean };
export type GEvent = {
  id: string; status: string; summary?: string; description?: string; location?: string; updated: string;
  start: { date?: string; dateTime?: string }; end: { date?: string; dateTime?: string };
};

export async function listCalendars(): Promise<GCalendar[]> {
  const r = await gcal<{ items: GCalendar[] }>("/users/me/calendarList", { maxResults: "250" });
  return r.items;
}

export async function listEvents(calendarId: string, timeMin: string, timeMax: string): Promise<GEvent[]> {
  const out: GEvent[] = [];
  let pageToken: string | undefined;
  do {
    const r = await gcal<{ items: GEvent[]; nextPageToken?: string }>(`/calendars/${encodeURIComponent(calendarId)}/events`, {
      timeMin, timeMax, singleEvents: "true", orderBy: "startTime", maxResults: "250", showDeleted: "true",
      ...(pageToken ? { pageToken } : {}),
    });
    out.push(...r.items);
    pageToken = r.nextPageToken;
  } while (pageToken);
  return out;
}
