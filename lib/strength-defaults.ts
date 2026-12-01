/**
 * The season's default strength week, from the Runna plan (GT's rules, 1 Dec 2026):
 * - legs on the hard run days (tempo, intervals): hard days hard, easy days easy;
 * - one upper-body session on an easy day;
 * - no two upper-body sessions on consecutive days (Upper then Full body, say);
 * - easy running weeks are easy on strength too, with a recovery suggestion (sauna, ice bath, mobility);
 * - London race week: a short upper session early on; after the race: rest, then one light session.
 */
import { addDays, RACES } from "./dates";
import { isQuality } from "./runna";
import type { DayMode, SessionKind } from "./strength-plan";

export type Run = { title: string; kind: string; km?: number | null };
export type WeekDefault = { modes: Record<string, DayMode>; kinds: Record<string, SessionKind>; reasons: Record<string, string> };
export type Easy = { easy: boolean; reason: string | null };

export const LONDON = RACES.find((r) => /london/i.test(r.name))!.date;
const days7 = (start: string) => Array.from({ length: 7 }, (_, i) => addDays(start, i));

export function weekKm(start: string, runs: Record<string, Run>): number {
  return Math.round(days7(start).reduce((t, d) => t + (runs[d]?.km ?? 0), 0));
}

/** Easy week: a race in it, after London, or Runna's volume at least 15% under the last 3 weeks' peak. */
export function easyWeek(start: string, runs: Record<string, Run>): Easy {
  const end = addDays(start, 6);
  const race = RACES.find((r) => r.date >= start && r.date <= end);
  if (race) return { easy: true, reason: `${race.name} week` };
  if (start > LONDON) return { easy: true, reason: "Recovery after London" };
  const km = weekKm(start, runs);
  const before = [1, 2, 3].map((i) => weekKm(addDays(start, -7 * i), runs)).filter((x) => x > 0);
  const peak = Math.max(0, ...before);
  if (km > 0 && peak > 0 && km <= peak * 0.85) return { easy: true, reason: `Easy running week (${km} km after ${peak} km)` };
  return { easy: false, reason: null };
}

const title = (r: Run | undefined) => (r ? r.title : "a rest day");

export function defaultWeek(start: string, runs: Record<string, Run>, opts: { easy: boolean; gymDays?: number }): WeekDefault {
  const dates = days7(start);
  const modes: Record<string, DayMode> = Object.fromEntries(dates.map((d) => [d, "off"]));
  const kinds: Record<string, SessionKind> = {};
  const reasons: Record<string, string> = {};
  const put = (d: string, k: SessionKind, why: string) => { modes[d] = k.startsWith("home") ? "home" : "gym"; kinds[d] = k; reasons[d] = why; };
  const end = addDays(start, 6);

  if (LONDON >= start && LONDON <= end) {
    const d = dates.find((x) => x < addDays(LONDON, -3) && !(runs[x] && isQuality(runs[x].kind)));
    if (d && (opts.gymDays ?? 1) > 0) put(d, "upper", "Race week: one short upper-body session early on. Legs rest completely for London.");
    return { modes, kinds, reasons };
  }
  if (start > LONDON) {
    const weeksAfter = Math.floor((Date.parse(start) - Date.parse(LONDON)) / (7 * 86_400_000));
    if (weeksAfter >= 1 && (opts.gymDays ?? 1) > 0) put(dates[2], "full", "Back to the gym after London: one light full-body session to get moving again.");
    return { modes, kinds, reasons };
  }

  const n = Math.max(0, Math.min(4, opts.gymDays ?? (opts.easy ? 2 : 3)));
  if (!n) return { modes, kinds, reasons };
  const r = (d: string) => runs[d];
  // How bad a day is for legs: the day before the long run or a hard run is worst, the hard day itself is best.
  const legCost = (d: string) => {
    const t = r(addDays(d, 1)), today = r(d);
    return (t?.kind === "long" ? 10 : t && isQuality(t.kind) ? 6 : 0) + (today?.kind === "long" ? 4 : 0) - (today && isQuality(today.kind) && today.kind !== "race" ? 4 : 0);
  };
  const byLegs = [...dates].filter((d) => r(d)?.kind !== "race").sort((a, b) => legCost(a) - legCost(b) || a.localeCompare(b));
  const legsN = n === 1 ? 1 : n - 1;
  const legDays: string[] = [];
  for (const d of byLegs) {
    if (legDays.length >= legsN) break;
    // Not on consecutive days: the legs need 48 hours.
    if (legDays.some((x) => Math.abs(Date.parse(x) - Date.parse(d)) <= 86_400_000)) continue;
    legDays.push(d);
  }
  legDays.sort();
  if (n === 1) {
    put(legDays[0], "one", `Your only gym day this week, on ${title(r(legDays[0]))} day: one session covers legs and upper body.`);
    return { modes, kinds, reasons };
  }
  const legKinds: SessionKind[] = opts.easy ? ["lower"] : ["lower", "full", "lower"];
  legDays.forEach((d, i) => {
    const k = legKinds[Math.min(i, legKinds.length - 1)];
    const run = r(d);
    const hard = run && isQuality(run.kind);
    put(d, k, k === "lower"
      ? (hard ? `Legs on your ${run!.title} day: hard days hard, so your easy days stay easy. Run first, gym later.` : `Legs here, the day furthest from a hard run.`)
      : (hard ? `Your other hard day (${run!.title}): full body, legs included.` : `Full body on the day that's kindest to your runs.`));
  });
  // Upper body: an easy day, not next to another upper-body session, ideally not next to a leg day either.
  const upperN = n - legDays.length;
  for (let i = 0; i < upperN; i++) {
    const free = dates.filter((d) => modes[d] === "off" && r(d)?.kind !== "race");
    const score = (d: string) => {
      const run = r(d), near = [addDays(d, -1), addDays(d, 1)];
      return (near.some((x) => kinds[x] && ["upper", "full", "one"].includes(kinds[x])) ? 10 : 0)
        + (run && isQuality(run.kind) ? 5 : 0) + (run?.kind === "long" ? 4 : 0) + (near.some((x) => modes[x] !== "off") ? 1 : 0);
    };
    const d = free.sort((a, b) => score(a) - score(b) || a.localeCompare(b))[0];
    if (!d) break;
    put(d, "upper", `Upper body on an easy day (${r(d) ? r(d)!.title : "no run"}): it doesn't tire your legs${opts.easy ? ", and the week stays light" : ""}.`);
  }
  return { modes, kinds, reasons };
}
