import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { authUrl, needsConsent } from "@/lib/google";

export async function GET() {
  const state = randomBytes(16).toString("base64url");
  const res = NextResponse.redirect(authUrl(state, await needsConsent().catch(() => true)));
  res.cookies.set("oauth_state", state, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 600 });
  return res;
}
