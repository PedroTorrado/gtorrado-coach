import { cookies } from "next/headers";
import { sign, verify } from "./crypto";

export const SESSION_COOKIE = "coach_session";
const MAX_AGE_S = 60 * 60 * 24 * 90; // 90 days: it's your own phone

export async function createSession(email: string) {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE_S;
  (await cookies()).set(SESSION_COOKIE, sign(`${email}|${exp}`), {
    httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: MAX_AGE_S,
  });
}

/** The signed-in email, or null. */
export async function currentUser(): Promise<string | null> {
  return readSession((await cookies()).get(SESSION_COOKIE)?.value);
}

export function readSession(value: string | undefined): string | null {
  const payload = verify(value);
  if (!payload) return null;
  const [email, exp] = payload.split("|");
  if (!email || Number(exp) < Date.now() / 1000) return null;
  return email.toLowerCase() === (process.env.ALLOWED_EMAIL ?? "").toLowerCase() ? email : null;
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}
