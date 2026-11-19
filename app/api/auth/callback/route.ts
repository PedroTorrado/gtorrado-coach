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
    return NextResponse.redirect(`${base}/login?error=google`);
  }
}
