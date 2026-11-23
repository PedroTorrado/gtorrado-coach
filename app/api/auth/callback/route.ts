import { NextRequest, NextResponse } from "next/server";
import { exchangeCode } from "@/lib/google";
import { createSession } from "@/lib/session";
import { env } from "@/lib/env";

export async function GET(req: NextRequest) {
  const base = env("APP_URL");
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  if (!code || !state || state !== req.cookies.get("oauth_state")?.value) {
    return NextResponse.redirect(`${base}/login?error=state`);
  }
  try {
    const { email } = await exchangeCode(code);
    if (email !== env("ALLOWED_EMAIL").toLowerCase()) return NextResponse.redirect(`${base}/login?error=not-allowed`);
    await createSession(email);
    const res = NextResponse.redirect(`${base}/`);
    res.cookies.delete("oauth_state");
    return res;
  } catch (e) {
    console.error("auth callback", e);
    return NextResponse.redirect(`${base}/login?error=${callbackError(e)}`);
  }
}

/** A short code for the login page, so a setup mistake says which setting to fix. Never includes secret values. */
function callbackError(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/invalid_client|unauthorized_client/.test(m)) return "client";
  if (/redirect_uri_mismatch/.test(m)) return "redirect";
  if (/invalid_grant/.test(m)) return "grant";
  if (/ENCRYPTION_KEY|SESSION_SECRET/.test(m)) return "key";
  const missing = m.match(/Missing env var (\w+)/);
  if (missing) return `env-${missing[1]}`;
  if (/password authentication|ECONNREFUSED|ENOTFOUND|relation .* does not exist|database/i.test(m)) return "db";
  return "google";
}
