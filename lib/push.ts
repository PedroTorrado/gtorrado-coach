import webpush from "web-push";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { env } from "./env";

let ready = false;
function init() {
  if (ready) return;
  webpush.setVapidDetails(env("VAPID_SUBJECT"), env("NEXT_PUBLIC_VAPID_PUBLIC_KEY"), env("VAPID_PRIVATE_KEY"));
  ready = true;
}

/** Send to every subscribed device; drop subscriptions the push service says are gone. */
export async function pushAll(payload: { title: string; body: string; url: string }): Promise<number> {
  init();
  const subs = await db().select().from(schema.pushSubscriptions);
  let sent = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(payload), { TTL: 6 * 3600, urgency: "normal" });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db().delete(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.endpoint, s.endpoint));
      else console.error("push failed", code, e);
    }
  }
  return sent;
}
