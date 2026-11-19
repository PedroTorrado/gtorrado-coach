import { beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { sign } from "@/lib/crypto";
import { proxy } from "./proxy";

beforeAll(() => {
  process.env.SESSION_SECRET = randomBytes(32).toString("base64");
  process.env.ENCRYPTION_KEY = randomBytes(32).toString("base64");
  process.env.ALLOWED_EMAIL = "me@example.com";
});

function req(cookie?: string, path = "/") {
  const r = new NextRequest(`https://coach.test${path}`);
  if (cookie) r.cookies.set("coach_session", cookie);
  return r;
}

describe("proxy", () => {
  const exp = () => Math.floor(Date.now() / 1000) + 3600;
  it("lets a valid session through", async () => {
    const res = await proxy(req(sign(`me@example.com|${exp()}`)));
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });
  it("redirects pages and 401s APIs without a session", async () => {
    expect((await proxy(req())).headers.get("location")).toBe("https://coach.test/login");
    expect((await proxy(req(undefined, "/api/chat"))).status).toBe(401);
  });
  it("rejects other emails, expired and forged cookies", async () => {
    for (const c of [sign(`you@example.com|${exp()}`), sign("me@example.com|1"), `me@example.com|${exp()}.AAAA`]) {
      expect((await proxy(req(c))).headers.get("location")).toContain("/login");
    }
  });
});
