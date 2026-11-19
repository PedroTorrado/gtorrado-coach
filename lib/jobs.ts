import { NextRequest, NextResponse } from "next/server";
import { db, schema } from "@/db";
import { safeEqual } from "./crypto";

/** Jobs are called by Vercel cron or the VPS scheduler with `Authorization: Bearer $CRON_SECRET`. */
export function authorised(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  return Boolean(secret) && safeEqual(got, secret!);
}

export async function runJob(req: NextRequest, job: string, fn: () => Promise<unknown>) {
  if (!authorised(req)) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  try {
    const result = await fn();
    await db().insert(schema.jobRuns).values({ job, ok: true, detail: JSON.stringify(result).slice(0, 2000) });
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await db().insert(schema.jobRuns).values({ job, ok: false, detail: msg.slice(0, 2000) }).catch(() => {});
    console.error(job, e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
