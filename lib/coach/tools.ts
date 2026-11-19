import type Anthropic from "@anthropic-ai/sdk";
import { and, asc, desc, gte, inArray, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { activities, activityDetails, daySummaries } from "@/lib/garmin";
import { DOCS, readDoc } from "@/lib/knowledge";
import { addDays, daysBetween, londonDate } from "@/lib/dates";

type Tool = Anthropic.Beta.BetaTool;

const range = {
  start: { type: "string", description: "First date, YYYY-MM-DD (Europe/London)" },
  end: { type: "string", description: "Last date, YYYY-MM-DD, inclusive" },
} as const;

export const TOOLS: Tool[] = [
  {
    name: "get_daily_metrics",
    description: "Garmin daily health metrics per day: sleep (duration, stages, score), overnight HRV and status with baseline, resting HR, Body Battery, stress, steps, training readiness and its factors, training status/load (acute, chronic, ACWR), VO2 max, recovery time, weight. Max 120 days per call; for long trends pass fields to keep the result small.",
    input_schema: {
      type: "object",
      properties: {
        ...range,
        fields: { type: "array", items: { type: "string" }, description: "Optional dotted paths to keep, e.g. ['hrv.last_night_avg_ms','daily.resting_hr','training.vo2max_running']" },
      },
      required: ["start", "end"],
    },
  },
  {
    name: "get_activities",
    description: "Garmin activities in a date range, newest first: name, type, start time, duration, distance, pace, HR, cadence, power, HR zones, training effect and load. Strength sessions carry the Hevy sets in `description`.",
    input_schema: {
      type: "object",
      properties: { ...range, type: { type: "string", description: "Optional filter, e.g. running, strength" } },
      required: ["start", "end"],
    },
  },
  {
    name: "get_activity_details",
    description: "Everything for one activity: laps/splits (pace, HR, cadence, power), HR zones, running dynamics, stamina, weather, strength sets. Get the id from get_activities.",
    input_schema: { type: "object", properties: { id: { type: "integer" } }, required: ["id"] },
  },
  {
    name: "get_runna_sessions",
    description: "The Runna plan in a date range: each session's type, distance, duration, segments with target paces and rest, whether it's done and the matched Garmin activity id with actual distance/time/pace.",
    input_schema: { type: "object", properties: range, required: ["start", "end"] },
  },
  {
    name: "get_calendar",
    description: "Calendar events in a date range from: strength (GT's '2027 London Strength Plan'), travel ('Viagens'), primary (restaurant bookings, work dinners) and runna.",
    input_schema: {
      type: "object",
      properties: { ...range, calendars: { type: "array", items: { type: "string", enum: ["strength", "travel", "primary", "runna"] } } },
      required: ["start", "end"],
    },
  },
  {
    name: "read_knowledge",
    description: "Read one of GT's plan documents in full.",
    input_schema: { type: "object", properties: { doc: { type: "string", enum: DOCS.map((d) => d.slug) } }, required: ["doc"] },
  },
  {
    name: "save_coach_note",
    description: "Save a decision, preference, observation or injury note to the persistent coach log, so it's remembered in future conversations. Use for things agreed with GT, not for chit-chat.",
    input_schema: {
      type: "object",
      properties: {
        note: { type: "string", description: "One or two sentences, self-contained, with the date if relevant" },
        category: { type: "string", enum: ["decision", "preference", "observation", "injury"] },
      },
      required: ["note", "category"],
    },
  },
];

function pick(obj: Record<string, unknown>, paths: string[]) {
  const out: Record<string, unknown> = { date: obj.date };
  for (const p of paths) {
    let v: unknown = obj;
    for (const k of p.split(".")) v = v && typeof v === "object" ? (v as Record<string, unknown>)[k] : undefined;
    if (v !== undefined) out[p] = v;
  }
  return out;
}

function clampRange(start: string, end: string, maxDays: number) {
  const e = end || londonDate();
  const s = start && daysBetween(start, e) <= maxDays ? start : addDays(e, -maxDays);
  return [s, e] as const;
}

export async function runTool(name: string, input: Record<string, unknown>): Promise<unknown> {
  const str = (k: string) => String(input[k] ?? "");
  switch (name) {
    case "get_daily_metrics": {
      const [s, e] = clampRange(str("start"), str("end"), 120);
      const days = await daySummaries(s, e);
      const fields = Array.isArray(input.fields) ? (input.fields as string[]) : null;
      return fields ? days.map((d) => pick(d as Record<string, unknown>, fields)) : days.map(({ _synced_at_utc, ...d }) => d);
    }
    case "get_activities": {
      const [s, e] = clampRange(str("start"), str("end"), 365);
      return activities(s, e, input.type ? str("type") : undefined, 200);
    }
    case "get_activity_details":
      return (await activityDetails(Number(input.id))) ?? { error: "No activity with that id" };
    case "get_runna_sessions": {
      const [s, e] = clampRange(str("start"), str("end"), 200);
      return db().select({
        date: schema.runnaSessions.date, title: schema.runnaSessions.title, kind: schema.runnaSessions.kind,
        distanceKm: schema.runnaSessions.distanceKm, durationMin: schema.runnaSessions.durationMin,
        durationMaxMin: schema.runnaSessions.durationMaxMin, easyPaceLimit: schema.runnaSessions.easyPaceLimit,
        segments: schema.runnaSessions.segments, completed: schema.runnaSessions.completed,
        garminActivityId: schema.runnaSessions.garminActivityId, actual: schema.runnaSessions.actual,
      }).from(schema.runnaSessions).where(and(gte(schema.runnaSessions.date, s), lte(schema.runnaSessions.date, e))).orderBy(asc(schema.runnaSessions.date));
    }
    case "get_calendar": {
      const [s, e] = clampRange(str("start"), str("end"), 120);
      const cals = Array.isArray(input.calendars) && input.calendars.length ? (input.calendars as string[]) : ["strength", "travel", "primary", "runna"];
      const rows = await db().select().from(schema.calendarEvents).where(and(
        lte(schema.calendarEvents.startDate, e), gte(schema.calendarEvents.endDate, s), inArray(schema.calendarEvents.calendar, cals),
      )).orderBy(asc(schema.calendarEvents.startDate));
      return rows.map((r) => ({
        calendar: r.calendar, title: r.title, start: r.startAt?.toISOString() ?? r.startDate, end: r.endAt?.toISOString() ?? r.endDate,
        allDay: r.allDay, location: r.location, description: r.description?.split("📲")[0].trim().slice(0, 1500),
      }));
    }
    case "read_knowledge":
      return (await readDoc(str("doc"))) ?? { error: "No such document" };
    case "save_coach_note": {
      const [row] = await db().insert(schema.coachNotes).values({ note: str("note"), category: str("category") || null }).returning();
      return { saved: true, id: row.id };
    }
    default:
      return { error: `Unknown tool ${name}` };
  }
}

export async function recentNotes(limit = 40) {
  return db().select().from(schema.coachNotes).orderBy(desc(schema.coachNotes.createdAt)).limit(limit);
}
