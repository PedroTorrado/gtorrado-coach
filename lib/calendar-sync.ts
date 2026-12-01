/** Pull the four calendars into app.calendar_events and parse Runna into app.runna_sessions. */
import { and, eq, gte, inArray, not } from "drizzle-orm";
import { db, schema } from "@/db";
import { CALENDARS } from "./env";
import { addDays, londonDate, RACES } from "./dates";
import { listCalendars, listEvents, type GEvent } from "./google";
import { parseRunna } from "./runna";
import { getSetting, setSetting } from "./settings";

export type Key = "runna" | "strength" | "travel" | "primary";

const maxDate = (a: string, b: string) => (a > b ? a : b);

function localDate(t: { date?: string; dateTime?: string }): string {
  return t.date ?? londonDate(new Date(t.dateTime!));
}

export async function syncCalendars(): Promise<Record<string, number>> {
  const cals = await listCalendars();
  const byName = (name: string) => cals.find((c) => c.summary.trim().toLowerCase() === name.toLowerCase());
  const targets: [Key, string | undefined][] = [
    ["runna", byName(CALENDARS.runna)?.id],
    ["strength", byName(CALENDARS.strength)?.id],
    ["travel", byName(CALENDARS.travel)?.id],
    ["primary", cals.find((c) => c.primary)?.id ?? "primary"],
  ];

  const today = londonDate();
  const counts: Record<string, number> = {};
  for (const [key, id] of targets) {
    if (!id) { counts[key] = -1; continue; } // calendar not found by name
    // Runna: the whole plan up to race week. Others: 4 weeks back, 10 weeks ahead.
    const from = addDays(today, key === "runna" ? -60 : -28);
    const to = key === "runna" ? addDays(RACES[RACES.length - 1].date, 7) : addDays(today, 70);
    const events = await listEvents(id, `${from}T00:00:00Z`, `${to}T23:59:59Z`);
    counts[key] = await storeEvents(key, events, from);
  }
  await setSetting("calendar_synced_at", new Date().toISOString());
  return counts;
}

export async function storeEvents(key: Key, events: GEvent[], from: string): Promise<number> {
  // The app's own strength events are the planned sessions on the strength calendar, so they're kept there
  // (the strength plan ignores them as templates); anywhere else they're skipped.
  const live = events.filter((e) => e.status !== "cancelled" && (e.start.date || e.start.dateTime) && (key === "strength" || !e.extendedProperties?.private?.claudio));
  const gone = events.filter((e) => e.status === "cancelled").map((e) => `${key}:${e.id}`);
  const d = db();
  if (gone.length) {
    await d.delete(schema.calendarEvents).where(inArray(schema.calendarEvents.id, gone));
    await d.delete(schema.runnaSessions).where(inArray(schema.runnaSessions.eventId, gone));
  }
  for (const e of live) {
    const allDay = Boolean(e.start.date);
    const row = {
      id: `${key}:${e.id}`,
      calendar: key,
      googleId: e.id,
      title: e.summary ?? "(no title)",
      description: e.description ?? null,
      location: e.location ?? null,
      startDate: localDate(e.start),
      // all-day end dates are exclusive in Google
      endDate: allDay ? maxDate(localDate(e.start), addDays(e.end.date!, -1)) : localDate(e.end),
      startAt: e.start.dateTime ? new Date(e.start.dateTime) : null,
      endAt: e.end.dateTime ? new Date(e.end.dateTime) : null,
      allDay,
      updatedAt: new Date(e.updated),
    };
    await d.insert(schema.calendarEvents).values(row).onConflictDoUpdate({ target: schema.calendarEvents.id, set: row });
    if (key === "runna") {
      const p = parseRunna(row.title, row.description);
      const s = {
        eventId: row.id, date: row.startDate, kind: p.kind, title: p.title, distanceKm: p.distanceKm,
        durationMin: p.durationMin, durationMaxMin: p.durationMaxMin, easyPaceLimit: p.easyPaceLimit,
        segments: p.segments, completed: p.completed, garminActivityId: p.garminActivityId, actual: p.actual,
        parsedBy: "rules",
      };
      await d.insert(schema.runnaSessions).values(s).onConflictDoUpdate({ target: schema.runnaSessions.eventId, set: s });
    }
  }
  // Events that disappeared from the window without a "cancelled" record (e.g. moved by Runna).
  if (key === "runna" && live.length) {
    const ids = live.map((e) => `runna:${e.id}`);
    const stale = await d.select({ id: schema.calendarEvents.id }).from(schema.calendarEvents).where(and(
      eq(schema.calendarEvents.calendar, "runna"), gte(schema.calendarEvents.startDate, from),
      not(inArray(schema.calendarEvents.id, ids))));
    const staleIds = stale.map((r) => r.id);
    if (staleIds.length) {
      await d.delete(schema.calendarEvents).where(inArray(schema.calendarEvents.id, staleIds));
      await d.delete(schema.runnaSessions).where(inArray(schema.runnaSessions.eventId, staleIds));
    }
  }
  return live.length;
}

/** Page loads re-read the calendars at most every `minutes`, so a session moved in Runna shows up in the app. */
export async function syncCalendarsIfDue(minutes = 30): Promise<boolean> {
  const last = await getSetting("calendar_synced_at");
  if (last && Date.now() - Date.parse(last) < minutes * 60_000) return false;
  await syncCalendars();
  return true;
}
