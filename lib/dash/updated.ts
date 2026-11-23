import { lastSync } from "../garmin";

/** "14:05" or "Mon 14:05": when Garmin data last synced, in London time, for the coach-notes header. */
export async function lastSyncLabel(): Promise<string | null> {
  const s = await lastSync().catch(() => null);
  if (!s?.lastSyncUtc) return null;
  const d = new Date(s.lastSyncUtc);
  const sameDay = d.toDateString() === new Date().toDateString();
  return d.toLocaleString("en-GB", { timeZone: "Europe/London", ...(sameDay ? {} : { weekday: "short" }), hour: "2-digit", minute: "2-digit" });
}
