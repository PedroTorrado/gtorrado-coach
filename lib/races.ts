/**
 * Races: the two fixed goal races (Cascais, London) plus any other race GT adds in Runna.
 * Runna writes a race as an event whose header is "Race • 10km • 40m - 40m50s" and whose only line
 * is "10km race at 4:00-4:05/km"; the parser gives it kind "race".
 */
import { and, asc, eq, gte } from "drizzle-orm";
import { db, schema } from "@/db";
import type { RunnaSegment } from "@/db/schema";
import { daysBetween, RACES } from "./dates";
import { raceTime, vdotFrom, type Prediction } from "./predict";

export type Race = {
  name: string; short: string; date: string; distanceKm: number; daysToGo: number;
  /** "A" for London, "B" for the tune-ups. */
  priority: "A" | "B";
  /** Runna's target, when it set one: pace range (s/km) and finish time range (s). */
  target: { paceLo: number; paceHi: number; timeLo: number; timeHi: number } | null;
};

type RunnaRaceRow = { date: string; title: string; distanceKm: number | null; segments: RunnaSegment[]; durationMin?: number | null; durationMaxMin?: number | null };

const sec = (p: string) => { const [m, s] = p.split(":").map(Number); return m * 60 + s; };

/** "LIDL São Silvestre de Lisboa" → "São Silvestre de Lisboa": drop an all-caps sponsor in front. */
export function raceName(title: string): string {
  return title.replace(/^[A-Z]{2,}\s+(?=\p{Lu}\p{Ll})/u, "").replace(/\s+/g, " ").trim();
}

/** A name short enough for a countdown chip. */
export function shortName(name: string): string {
  return name.replace(/^TCS /, "").replace(/ Marathon$/, "").replace(/\s+de\s+\p{Lu}\p{Ll}+$/u, "").trim();
}

/** Runna's target for a race, from its line ("10km race at 4:00-4:05/km"). */
export function raceTarget(r: Pick<RunnaRaceRow, "segments" | "distanceKm">): Race["target"] {
  const line = r.segments.map((s) => s.label).find((l) => /\bat \d+:\d{2}(?:-\d+:\d{2})?\/km/.test(l));
  const m = line?.match(/at (\d+:\d{2})(?:-(\d+:\d{2}))?\/km/);
  if (!m || !r.distanceKm) return null;
  const paceLo = sec(m[1]), paceHi = sec(m[2] ?? m[1]);
  return { paceLo, paceHi, timeLo: paceLo * r.distanceKm, timeHi: paceHi * r.distanceKm };
}

/** Pure: the fixed races plus Runna's extra races, from today on, by date. A Runna race on a fixed race's date is that race. */
export function mergeRaces(today: string, runna: RunnaRaceRow[]): Race[] {
  const fixed: Race[] = RACES.map((r) => {
    const twin = runna.find((x) => x.date === r.date);
    return { name: r.name, short: shortName(r.name), date: r.date, distanceKm: r.distanceKm, daysToGo: daysBetween(today, r.date),
      priority: r.name.includes("London") ? "A" : "B", target: twin ? raceTarget({ ...twin, distanceKm: r.distanceKm }) : null };
  });
  const extra: Race[] = runna.filter((x) => !RACES.some((r) => r.date === x.date)).map((x) => {
    const name = raceName(x.title);
    return { name, short: shortName(name), date: x.date, distanceKm: x.distanceKm ?? 0, daysToGo: daysBetween(today, x.date), priority: "B", target: raceTarget(x) };
  });
  return [...fixed, ...extra].filter((r) => r.date >= today).sort((a, b) => a.date.localeCompare(b.date));
}

/** Races from today on, reading Runna's race events from the synced calendar. Falls back to the fixed list. */
export async function getRaces(today: string): Promise<Race[]> {
  const rows = await db().select().from(schema.runnaSessions)
    .where(and(eq(schema.runnaSessions.kind, "race"), gte(schema.runnaSessions.date, today)))
    .orderBy(asc(schema.runnaSessions.date)).catch(() => []);
  return mergeRaces(today, rows);
}

export type TuneUp = {
  race: Race;
  /** Equal-fitness finish times (s) for the race distance. */
  now: number; onDay: number;
  /** The time that keeps sub-2:50 on track (the plan's remaining gain still to come), and the time at full sub-2:50 fitness. */
  onTrack: number; goal: number;
  /** Equal-fitness marathon (s) for Runna's target times, fastest and slowest. */
  targetMarathon: [number, number] | null;
};

/**
 * Pure: a tune-up race read against the London forecast. "Now" is today's fitness, "on the day" adds the share of the
 * plan's gain that lands before it, "on track" is the time that keeps sub-2:50 alive with the rest of the gain still to
 * come, and "goal" is this distance at full sub-2:50 fitness (where April needs you to be).
 * Marathon equivalents are the pure Daniels tables: they assume full marathon endurance.
 */
/** Racing mid-block, on legs that ran a long run that week and in a crowded street race, costs about 2%. */
const BLOCK = 1.02;

export function tuneUp(p: Prediction, race: Race, weeksLeft: number): TuneUp {
  const m = race.distanceKm * 1000;
  const weeksTo = race.daysToGo / 7;
  const before = weeksLeft > 0 ? p.gain * Math.min(1, weeksTo / weeksLeft) : 0;
  const t = race.target;
  return {
    race,
    now: raceTime(p.fitnessToday, m) * BLOCK,
    onDay: raceTime(p.fitnessToday + before, m) * BLOCK,
    onTrack: raceTime(p.needVdot - 1 - (p.gain - before), m) * BLOCK,
    goal: raceTime(p.needVdot - 1, m),
    targetMarathon: t ? [raceTime(vdotFrom(m, t.timeLo)), raceTime(vdotFrom(m, t.timeHi))] : null,
  };
}

const mmss = (s: number) => { const r = Math.round(s); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")}`; };

/** Pure: race-week tips for a short tune-up race (10 km and under-half distances). */
export function raceWeekTips(race: Race): { title: string; text: string }[] {
  const t = race.target;
  const settle = t ? (t.paceLo === t.paceHi ? `${mmss(t.paceLo)}/km` : `${mmss(t.paceLo)}-${mmss(t.paceHi)}/km`) : "your target pace";
  const tips = [
    { title: "Pacing", text: `First kilometre no faster than ${t ? `${mmss(t.paceHi)}/km` : "target pace"}: the start is crowded and adrenaline lies. Settle at ${settle} from 2 km, hold it to 8 km, then race the last 2.` },
    { title: "Warm-up", text: "15 min easy jogging plus 4 short strides, done 10-15 min before the start. Keep moving in the pen so you don't cool down." },
    { title: "Race week", text: "Keep Runna's runs but run them easy: no extra pace work. The day before, an easy short run or rest, and normal carb-rich meals. No carb-load needed for 10 km." },
    { title: "Race day", text: "A carb meal 3 h before (toast, rice, banana), water to thirst. No gels needed for 40 minutes; a caffeine gel 20 min before is optional if you've tried it in training." },
    { title: "After", text: "The next day is easy only, then back to the plan. The marathon block is the priority: a good 10 km is a bonus, not a reason to skip the long run that follows." },
  ];
  const md = race.date.slice(5);
  if (md >= "12-24" && md <= "12-27") {
    tips.splice(3, 0, { title: "Christmas", text: "Christmas lands right before it: enjoy the meals, keep alcohol light on the 24th and 25th, and protect your sleep. Big, late dinners the night before cost seconds." });
  }
  return tips;
}
