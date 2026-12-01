/**
 * Puts GT's strength week on their own Google Calendar (primary calendar):
 * - a planned session is an all-day event on its day, with the exercises and targets;
 * - once the session is logged (Hevy or the watch), the same event moves to the real start and end time.
 * The app remembers which event it made for each day, so re-planning the week moves, renames or removes them.
 */
import { addDays, londonDate } from "./dates";
import { syncCalendarsIfDue } from "./calendar-sync";
import { CALENDARS, env, TZ } from "./env";
import { activities, type ActivitySummary } from "./garmin";
import { canWriteCalendar, deleteEvent, insertEvent, listCalendars, listEvents, patchEvent, type NewEvent } from "./google";
import { getSetting, setSetting } from "./settings";
import { getSeason, getStrengthPlan, SNAPSHOT_KEY, type PlanDay, type TodayWorkout } from "./strength-plan";

// The events go on GT's "2027 London Strength Plan" calendar (GT's choice, 1 Dec 2026), replacing the plan's own
// sessions from 30 Nov 2026 on. Earlier events the app put on the main calendar are moved there.
export const OUT_NAME = process.env.CAL_STRENGTH_OUT ?? CALENDARS.strength;
const TAKEOVER_KEY = "strength_plan_takeover";
export const TAKEOVER_FROM = "2026-11-30";
export const NO_CALENDAR = `Create a calendar called "${OUT_NAME}" in Google Calendar`;
const MAP_KEY = "strength_gcal";
const STATUS_KEY = "strength_gcal_status";
const DONE_COLOUR = "2"; // Google's "Sage": a quiet green for sessions done

type Stored = Record<string, { id: string; sig: string; cal?: string }>; // cal: calendar id, "primary" when missing
export type CalStatus = { at: string; ok: boolean; message?: string };

const day = (a: ActivitySummary) => (a.start_local ?? "").slice(0, 10);

/** "2026-12-01 18:05:12" plus minutes, as a London wall-clock time "2026-12-01T18:57:12". */
export function localPlus(startLocal: string, minutes: number): string {
  const t = Date.parse(`${startLocal.replace(" ", "T").slice(0, 19)}Z`) + Math.round(minutes * 60_000);
  return new Date(t).toISOString().slice(0, 19);
}

const hhmm = (local: string) => local.replace(" ", "T").slice(11, 16);

/** The sets lines from the Hevy description ("• Squat: 60kg × 8, ..."). */
function setLines(description: string | undefined): string[] {
  return (description ?? "").split("\n").map((l) => l.trim()).filter((l) => l.startsWith("•") && !/^•\s*warm ?up/i.test(l));
}

/** Pure: the event each day of the plan should have, or none. */
export function desiredEvents(days: PlanDay[], workouts: Record<string, TodayWorkout>, done: ActivitySummary[], appUrl: string): Record<string, NewEvent> {
  const link = `${appUrl}/strength`;
  const out: Record<string, NewEvent> = {};
  for (const d of days) {
    const act = done.find((a) => day(a) === d.date && a.start_local);
    if (act) {
      const mins = Math.max(10, Math.round(act.duration_min ?? 45));
      const start = act.start_local!.replace(" ", "T").slice(0, 19);
      const sets = setLines(act.description);
      const stats = [`${mins} min`, act.avg_hr ? `average HR ${Math.round(act.avg_hr)}` : null].filter(Boolean).join(" · ");
      out[d.date] = {
        // Same icon as when planned (GT's choice): the green colour and real time show it's done.
        summary: `${d.mode === "home" || /^home/i.test(d.done ?? act.name ?? "") ? "🏠" : "🏋️"} ${d.done ?? act.name ?? "Strength"}`,
        description: [
          `Done: ${hhmm(act.start_local!)} to ${hhmm(localPlus(act.start_local!, mins))} · ${stats}`,
          ...(sets.length ? ["", ...sets] : []),
          "",
          `How did it go? Add your check-in in Claudio PT: ${link}`,
        ].join("\n"),
        colorId: DONE_COLOUR,
        start: { dateTime: start, timeZone: TZ },
        end: { dateTime: localPlus(act.start_local!, mins), timeZone: TZ },
        extendedProperties: { private: { claudio: "strength", state: "done" } },
      };
      continue;
    }
    if (!d.session || d.done || d.mode === "off") continue;
    const w = workouts[d.date];
    const where = d.mode === "home" ? "Home" : "Gym";
    const icon = d.mode === "home" ? "🏠" : "🏋️";
    const lines = [
      `Planned by Claudio PT · ${where}${w?.minutes ? ` · about ${w.minutes} min` : ""}`,
      ...(d.why ? ["", d.why] : []),
      ...d.flags.map((f) => `${f}.`),
    ];
    if (w?.exercises.length) lines.push("", ...w.exercises.map((e) => `• ${e.name}: ${e.target}`));
    lines.push("", `Open in Claudio PT: ${link}`, "Once you log it in Hevy, this event moves to the time you trained.");
    out[d.date] = {
      summary: `${icon} ${d.title ?? "Strength"}`,
      description: lines.join("\n"),
      start: { date: d.date },
      end: { date: addDays(d.date, 1) },
      extendedProperties: { private: { claudio: "strength", state: "planned" } },
    };
  }
  return out;
}

/** A short fingerprint, so an event is only rewritten when something in it changed. */
export function signature(e: NewEvent): string {
  const s = JSON.stringify([e.summary, e.description, e.start, e.end, e.colorId ?? ""]);
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Bring the calendar in line with the season, up to two weeks after London. Past days that were never done are left alone. */
export async function syncStrengthCalendar(today = londonDate()): Promise<{ created: number; updated: number; removed: number } | { skipped: string }> {
  if (!(await canWriteCalendar())) return { skipped: "Google Calendar not allowed yet: sign in again" };
  let stored: Stored = {};
  const next: Stored = {}, gone = new Set<string>();
  try {
    const cal = (await listCalendars()).find((c) => c.summary.trim().toLowerCase() === OUT_NAME.toLowerCase())?.id;
    if (!cal) { await setStatus({ at: new Date().toISOString(), ok: false, message: NO_CALENDAR }); return { skipped: NO_CALENDAR }; }
    await takeOverPlanCalendar(cal);
    const [plan, season, acts, raw] = await Promise.all([
      getStrengthPlan(today),
      getSeason(today),
      activities(addDays(today, -7), today, "strength", 30),
      getSetting(MAP_KEY),
    ]);
    stored = raw ? JSON.parse(raw) : {};
    const days = season.weeks.flatMap((w) => w.days);
    const want = desiredEvents(days, plan.workouts, acts.slice().sort((a, b) => (a.start_local ?? "").localeCompare(b.start_local ?? "")), env("APP_URL"));
    let created = 0, updated = 0, removed = 0;
    for (const d of days) {
      let have: Stored[string] | undefined = stored[d.date];
      const e = want[d.date];
      // Made on another calendar (the main one, before the strength calendar existed): remove it there, recreate here.
      if (have && (have.cal ?? "primary") !== cal) {
        if (d.date >= today || e) { await deleteEvent(have.cal ?? "primary", have.id); have = undefined; if (!e) { gone.add(d.date); removed++; continue; } }
        else { next[d.date] = have; continue; }
      }
      if (e) {
        const sig = signature(e);
        if (have?.sig === sig) { next[d.date] = have; continue; }
        // Planned (all-day) to done (timed) is a patch of the same event; recreate it if GT deleted it in Google.
        const g = have ? await patchEvent(cal, have.id, e) : null;
        if (g) { updated++; next[d.date] = { id: g.id, sig, cal }; continue; }
        const n = await insertEvent(cal, e);
        created++;
        next[d.date] = { id: n.id, sig, cal };
      } else if (have) {
        if (d.date < today) { next[d.date] = have; continue; } // missed: keep it as a record
        await deleteEvent(cal, have.id);
        gone.add(d.date);
        removed++;
      }
    }
    // Last weeks' entries leave the store: their events stay in the calendar as they are.
    await setSetting(MAP_KEY, JSON.stringify(next));
    await setStatus({ at: new Date().toISOString(), ok: true });
    return { created, updated, removed };
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    // Keep what was already written, so the next run updates those events instead of adding them twice.
    const keep: Stored = { ...stored, ...next };
    for (const d of gone) delete keep[d];
    await setSetting(MAP_KEY, JSON.stringify(keep)).catch(() => {});
    await setStatus({ at: new Date().toISOString(), ok: false, message: (/403|insufficient/i.test(m) ? "Sign in again to allow calendar events. " : "") + m.slice(0, 300) }).catch(() => {});
    throw e;
  }
}

async function setStatus(s: CalStatus) {
  await setSetting(STATUS_KEY, JSON.stringify(s));
}

export async function calendarStatus(): Promise<{ allowed: boolean; last: CalStatus | null }> {
  const [allowed, raw] = await Promise.all([canWriteCalendar().catch(() => false), getSetting(STATUS_KEY).catch(() => null)]);
  let last: CalStatus | null = null;
  try { last = raw ? JSON.parse(raw) : null; } catch { /* ignore */ }
  return { allowed, last };
}

/** Run at most every 10 minutes from page loads, so a session logged in Hevy shows up when GT opens the app. */
export async function syncStrengthCalendarIfDue(): Promise<void> {
  // Runna moves (stretch sessions included) reach the app through Google Calendar: re-read it every 30 minutes.
  await syncCalendarsIfDue().catch((e) => console.error("calendar sync", e));
  const { allowed, last } = await calendarStatus();
  if (!allowed || (last && Date.now() - Date.parse(last.at) < 10 * 60_000)) return;
  await syncStrengthCalendar().catch((e) => console.error("strength calendar", e));
}

/**
 * Once: the plan's own sessions from TAKEOVER_FROM on are replaced by the app's. Before deleting them, every plan
 * session (past ones too) is saved in the app, because their descriptions hold the session contents week by week.
 */
async function takeOverPlanCalendar(cal: string) {
  if (OUT_NAME !== CALENDARS.strength || (await getSetting(TAKEOVER_KEY))) return;
  const evs = await listEvents(cal, "2026-09-01T00:00:00Z", "2027-06-30T23:59:59Z");
  const originals = evs.filter((e) => e.status !== "cancelled" && !e.extendedProperties?.private?.claudio && (e.start.date || e.start.dateTime));
  const day = (t: { date?: string; dateTime?: string }) => t.date ?? londonDate(new Date(t.dateTime!));
  await setSetting(SNAPSHOT_KEY, JSON.stringify(originals.map((e) => ({ date: day(e.start), title: e.summary ?? "", description: e.description ?? null }))));
  for (const e of originals) if (day(e.start) >= TAKEOVER_FROM) await deleteEvent(cal, e.id);
  await setSetting(TAKEOVER_KEY, new Date().toISOString());
}
