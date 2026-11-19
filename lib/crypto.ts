import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "./env";

function key(name: string): Buffer {
  const k = Buffer.from(env(name), "base64");
  if (k.length !== 32) throw new Error(`${name} must be 32 bytes, base64-encoded`);
  return k;
}

/** AES-256-GCM. Output: base64(iv | tag | ciphertext). */
export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key("ENCRYPTION_KEY"), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
}

export function decrypt(packed: string): string {
  const b = Buffer.from(packed, "base64");
  const d = createDecipheriv("aes-256-gcm", key("ENCRYPTION_KEY"), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}

function hmac(data: string): string {
  return createHmac("sha256", key("SESSION_SECRET")).update(data).digest("base64url");
}

/** A signed value: "<payload>.<sig>". */
export function sign(payload: string): string {
  return `${payload}.${hmac(payload)}`;
}

export function verify(signed: string | undefined): string | null {
  if (!signed) return null;
  const i = signed.lastIndexOf(".");
  if (i < 0) return null;
  const payload = signed.slice(0, i);
  const a = Buffer.from(signed.slice(i + 1));
  const b = Buffer.from(hmac(payload));
  return a.length === b.length && timingSafeEqual(a, b) ? payload : null;
}

/** Constant-time comparison for bearer secrets. */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
