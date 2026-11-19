import { beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { decrypt, encrypt, sign, verify } from "./crypto";

beforeAll(() => {
  process.env.ENCRYPTION_KEY = randomBytes(32).toString("base64");
  process.env.SESSION_SECRET = randomBytes(32).toString("base64");
});

describe("crypto", () => {
  it("round-trips encryption", () => {
    const c = encrypt("refresh-token");
    expect(c).not.toContain("refresh-token");
    expect(decrypt(c)).toBe("refresh-token");
  });
  it("rejects tampered signatures", () => {
    const s = sign("me@x.com|123");
    expect(verify(s)).toBe("me@x.com|123");
    expect(verify(s.replace("me@", "you@"))).toBeNull();
    expect(verify(undefined)).toBeNull();
  });
});
