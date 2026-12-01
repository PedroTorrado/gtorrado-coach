// Marathon prediction: "if you raced it now" and "after the plan", as ranges with the reasons shown.
// Fitness comes from Garmin's VO2 max (and any recent race), via Jack Daniels' VDOT formulas;
// endurance (long runs, weekly volume) decides how much of that fitness holds over 42.2 km.

const MARATHON_M = 42195;

/** Daniels: oxygen cost of running at v metres/min, and the share of VO2 max sustainable for t minutes. */
const cost = (v: number) => -4.6 + 0.182258 * v + 0.000104 * v * v;
const share = (t: number) => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);

/** Race time in seconds for a distance at a given VDOT (bisection on minutes). */
export function raceTime(vdot: number, metres = MARATHON_M): number {
  let lo = 5, hi = 600;
  for (let i = 0; i < 60; i++) {
    const t = (lo + hi) / 2;
    (cost(metres / t) / share(t) > vdot ? (lo = t) : (hi = t));
  }
  return ((lo + hi) / 2) * 60;
}

/** VDOT from a race result. */
export function vdotFrom(metres: number, seconds: number): number {
  const t = seconds / 60;
  return cost(metres / t) / share(t);
}

/** How much slower than the VDOT time a marathon runs, given long runs and weekly volume. */
export function enduranceCost(longestKm: number, weeklyKm: number): number {
  const l = longestKm >= 32 ? 0.01 : longestKm >= 28 ? 0.03 : longestKm >= 24 ? 0.05 : longestKm >= 20 ? 0.07 : 0.1;
  const w = weeklyKm >= 90 ? 0 : weeklyKm >= 70 ? 0.01 : weeklyKm >= 50 ? 0.02 : 0.04;
  return l + w;
}

export const hms = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return `${h}:${String(m).padStart(2, "0")}`;
};

export type PredictInput = {
  vo2max: number | null;
  race: { name: string; metres: number; seconds: number; date: string } | null; // best recent race, if any
  longestKm: number;     // longest run, last 6 weeks
  weeklyKm: number;      // average, last 4 weeks
  adherence: number;     // share of plan runs done so far, 0-1
  weeksLeft: number;     // to race day
  peakLongKm: number | null; // longest run still in the plan
  peakWeekKm?: number | null; // biggest planned week still to come
  // Extra evidence for the after-the-plan estimate (all optional):
  vo2Peak?: number | null;        // best Garmin VO2 max in the last 8 weeks (commutes with a backpack pull the latest one down)
  workouts?: Workout[];           // quality sessions in the last 6 weeks: the hard reps and how they were run
  recentAdherence?: number | null; // share of plan runs done in the last 4 weeks, 0-1
  sleepH?: number | null;         // average sleep, last 2 weeks
  checkpoint?: { name: string; date: string; weeksToRace: number; resultSeconds?: number | null } | null; // Cascais
};
export type Workout = { title: string; date: string; repKm: number; reps: number; pace: number; strained: boolean };
export type Evidence = { label: string; vdot: number; weight?: number };
export type Prediction = {
  now: [number, number]; end: [number, number]; nowMid: number; endMid: number; vdot: number; basis: string[]; goal: number; /** Fitness (VDOT) sub-2:50 needs on race day. */ needVdot: number; vo2max: number | null;
  evidence: Evidence[]; fitnessToday: number; gain: number; gainWhy: string; endBasis: string[];
  checkpoint: { name: string; date: string; target: number; result: number | null; now: number; onDay: [number, number]; onDayMid: number } | null;
  /** What drives the after-the-plan estimate, and how many seconds each would take off at its best. */
  levers: { key: "consistency" | "long" | "quality" | "sleep"; label: string; kind: "gain" | "risk" | "ok"; value: string; secs: number; how: string }[];
  /** Training paces (s/km) for today's fitness, Daniels-style. */
  paces: { key: "E" | "M" | "T" | "I"; label: string; range: [number, number] }[];
  /** Race-day endurance cost (share slower than the VDOT time) the after-the-plan forecast uses. */
  endEndurance: number;
};

/** Speed (m/min) at which running costs the given VO2 (inverse of cost). */
const speedAt = (vo2: number) => (-0.182258 + Math.sqrt(0.182258 ** 2 + 4 * 0.000104 * (vo2 + 4.6))) / (2 * 0.000104);
const paceAt = (vo2: number) => 60000 / speedAt(vo2);
export function trainingPaces(vdot: number): Prediction["paces"] {
  const m = raceTime(vdot) / 42.195;
  return [
    { key: "E", label: "Easy and long", range: [paceAt(vdot * 0.68), paceAt(vdot * 0.6)] },
    { key: "M", label: "Marathon", range: [m - 3, m + 3] },
    { key: "T", label: "Threshold", range: [paceAt(vdot * 0.9), paceAt(vdot * 0.86)] },
    { key: "I", label: "Intervals", range: [paceAt(vdot * 1.0), paceAt(vdot * 0.96)] },
  ];
}

/** Rep pace as race evidence: reps are run at roughly the race pace of a distance about 6x the rep (1.6 km reps ~ 10K pace),
 *  between 3 km and the half. A session run mostly in zone 5 was near the limit, so it counts for a point less. */
export function workoutVdot(w: Workout): number {
  const km = Math.min(21.0975, Math.max(3, w.repKm * 6));
  return vdotFrom(km * 1000, w.pace * km) - (w.strained ? 1 : 0);
}
const fmtTime = (s: number) => s < 3600 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}` : `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const paceStr = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const median = (a: number[]) => { const b = [...a].sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };

export function predictMarathon(input: PredictInput): Prediction | null {
  let x = input;
  let fromRace = x.race ? vdotFrom(x.race.metres, x.race.seconds) : null;
  if (x.vo2max === null && fromRace === null) return null;
  // One central fitness figure. Garmin's VO2 max reads about a point above race VDOT for most runners;
  // a recent race, when there is one, is the better evidence and gets most of the weight.
  const fromVo2 = x.vo2max !== null ? x.vo2max - 1 : null;
  // A "race" far below Garmin's fitness figure wasn't run all out (or was a training run): ignore it.
  if (fromRace !== null && fromVo2 !== null && fromRace < fromVo2 - 3) { fromRace = null; x = { ...x, race: null }; }
  const vdot = fromRace !== null && fromVo2 !== null ? 0.7 * fromRace + 0.3 * fromVo2 : (fromRace ?? fromVo2!);
  const e = enduranceCost(x.longestKm, x.weeklyKm) + 0.01;
  const nowMid = raceTime(vdot) * (1 + e);
  const now: [number, number] = [nowMid - 180, nowMid + 180];

  // After the plan, from all the evidence: Garmin (its best recent reading), the quality sessions and any race,
  // then the gain the plan should bring, scaled by consistency, the plan's volume and sleep.
  const evidence: Evidence[] = [];
  const vPeak = Math.max(x.vo2max ?? 0, x.vo2Peak ?? 0) || null;
  if (vPeak) evidence.push({ label: x.vo2Peak && x.vo2max !== null && x.vo2Peak > x.vo2max + 0.4 ? `Garmin VO2 max ${x.vo2max.toFixed(1)} today; the forecast uses the 8-week best, ${vPeak.toFixed(1)} (backpack commutes pull the latest down)` : `Garmin VO2 max ${vPeak.toFixed(1)}`, vdot: vPeak - 1 });
  const ws = (x.workouts ?? []).map((w) => ({ w, v: workoutVdot(w) }));
  if (ws.length) {
    const best = [...ws].sort((a, b) => b.v - a.v)[0].w;
    const eq = Math.min(21.0975, Math.max(3, best.repKm * 6));
    evidence.push({ label: `${ws.length} quality session${ws.length > 1 ? "s" : ""} in 6 weeks, e.g. ${best.title}: ${best.reps}x${best.repKm >= 1 ? `${best.repKm} km` : `${Math.round(best.repKm * 1000)} m`} at ${paceStr(best.pace)}/km (about ${eq >= 21 ? "half marathon" : `${Math.round(eq)} km`} race pace${best.strained ? ", but mostly in zone 5" : ""})`, vdot: median(ws.map((z) => z.v)) });
  }
  if (x.race && fromRace !== null) evidence.push({ label: `${x.race.name}: ${fmtTime(x.race.seconds)} on ${x.race.date}`, vdot: fromRace });
  const weights = evidence.map((e) => (e.label.startsWith("Garmin") ? 0.25 : e.label.includes("quality") ? 0.4 : 0.35));
  const fitnessToday = evidence.reduce((t, e, i) => t + e.vdot * weights[i], 0) / weights.reduce((t, w) => t + w, 0);
  evidence.forEach((e, i) => { e.weight = weights[i] / weights.reduce((t, w) => t + w, 0); });

  const adh = Math.min(1, Math.max(0.5, x.recentAdherence ?? x.adherence));
  const weeks = Math.min(1, x.weeksLeft / 21);
  const vol = x.peakWeekKm ? Math.min(1.15, Math.max(0.6, x.peakWeekKm / 100)) : 0.85;
  const sleepF = x.sleepH ? Math.min(1, Math.max(0.7, 0.7 + (x.sleepH - 5.5) * 0.2)) : 0.9;
  const gain = 3 * weeks * adh * vol * sleepF;
  const gainWhy = [`${Math.round(x.weeksLeft)} weeks to go`, `${Math.round(adh * 100)}% of recent plan runs done`,
    x.peakWeekKm ? `plan peaking at ${Math.round(x.peakWeekKm)} km a week` : null,
    x.sleepH ? `${x.sleepH.toFixed(1)} h average sleep${sleepF < 0.95 ? ", which trims the gain" : ""}` : null].filter(Boolean).join(", ");
  // Race-week endurance reflects the plan's peak weeks and long runs (allowing for a few missed runs), not today's volume.
  const eEnd = enduranceCost(Math.max(x.peakLongKm ?? 32, x.longestKm), Math.max(x.weeklyKm * 1.15, (x.peakWeekKm ?? 0) * 0.85 * Math.max(adh, 0.8))) + 0.01;
  const endMid = raceTime(fitnessToday + gain) * (1 + eEnd);
  const end: [number, number] = [endMid - 240, endMid + 240];
  const endWith = (g: number) => raceTime(fitnessToday + g) * (1 + eEnd);
  const saves = (best: number, now: number) => Math.max(0, Math.round(endMid - endWith(now > 0 ? gain * best / now : gain)));
  // The levers, each priced in seconds on the London estimate. "gain": time still on the table if it were at its best.
  // "risk": time the forecast already counts on, lost if it doesn't happen.
  const strained = ws.filter((z) => z.w.strained).length;
  const qualityGain = (() => {
    if (!strained) return 0;
    const qi = evidence.findIndex((e) => e.label.includes("quality"));
    const v2 = median(ws.map((z) => z.v + (z.w.strained ? 1 : 0)));
    const f2 = evidence.reduce((t, e, k) => t + (k === qi ? v2 : e.vdot) * weights[k], 0) / weights.reduce((t, w) => t + w, 0);
    return Math.max(0, Math.round(endMid - raceTime(f2 + gain) * (1 + eEnd)));
  })();
  const peakLong = Math.max(x.peakLongKm ?? 32, x.longestKm);
  const eShort = enduranceCost(x.longestKm, Math.max(x.weeklyKm * 1.15, (x.peakWeekKm ?? 0) * 0.85 * Math.max(adh, 0.8))) + 0.01;
  const longRisk = Math.max(0, Math.round(raceTime(fitnessToday + gain) * (1 + eShort) - endMid));
  const lastQ = [...ws].sort((a, b) => b.w.date.localeCompare(a.w.date))[0]?.w;
  const levers: Prediction["levers"] = [
    { key: "consistency", label: "Consistency", kind: "gain", value: `${Math.round(adh * 100)}% of plan runs done in the last 4 weeks`, secs: saves(1, adh),
      how: "The share of Runna runs you complete. Missing runs is the biggest thing that slows the estimate." },
    { key: "long", label: "Long runs", kind: "risk", value: `longest so far ${Math.round(x.longestKm)} km; the plan builds to ${Math.round(peakLong)} km`, secs: longRisk,
      how: `The estimate assumes you complete the long runs up to ${Math.round(peakLong)} km. If they stopped at today's ${Math.round(x.longestKm)} km, London would be this much slower.` },
    { key: "quality", label: "Quality sessions", kind: strained ? "gain" : "ok", value: ws.length ? `${ws.length} in 6 weeks${lastQ ? `, last: ${lastQ.title} at ${paceStr(lastQ.pace)}/km` : ""}${strained ? `; ${strained} run mostly in zone 5` : ""}` : "none with laps yet", secs: qualityGain,
      how: strained ? "Run the reps on pace and under control, not flat out: a session mostly in zone 5 counts for less." : "Reps on pace and under control. These count for 40% of your fitness score." },
    { key: "sleep", label: "Sleep", kind: sleepF < 1 ? "gain" : "ok", value: x.sleepH ? `${x.sleepH.toFixed(1)} h a night over 2 weeks` : "no data", secs: saves(1, sleepF),
      how: "Fitness gains land while you sleep. 7.5 h asleep a night gets the full benefit." },
  ];
  const endBasis = [
    ...evidence.map((e) => `${e.label}: fitness ${e.vdot.toFixed(1)}`),
    `Combined fitness today ${fitnessToday.toFixed(1)}, plus ${gain.toFixed(1)} by race day (${gainWhy})`,
    `Endurance on the day: long runs to ${Math.round(Math.max(x.peakLongKm ?? 32, x.longestKm))} km add about ${Math.round(eEnd * 100)}% over 42 km`,
  ];
  const top = vdot;

  const basis = [
    x.vo2max !== null ? `Garmin VO2 max ${x.vo2max.toFixed(1)}` : null,
    x.race ? `${x.race.name} (${x.race.seconds < 3600 ? `${Math.floor(x.race.seconds / 60)}:${String(Math.round(x.race.seconds % 60)).padStart(2, "0")}` : hms(x.race.seconds)}) on ${x.race.date}` : null,
    `longest run in 6 weeks ${Math.round(x.longestKm)} km, ${Math.round(x.weeklyKm)} km a week`,
    `${Math.round(x.adherence * 100)}% of plan runs done, ${Math.round(x.weeksLeft)} weeks to go${x.peakLongKm ? `, long runs building to ${Math.round(x.peakLongKm)} km` : ""}${x.peakWeekKm ? ` and weeks up to ${Math.round(x.peakWeekKm)} km` : ""}`,
  ].filter((s): s is string => Boolean(s));
  const goal = 2 * 3600 + 50 * 60; // sub-2:50
  let lo = 40, hi = 80; // VDOT that, with the end-of-plan endurance, gives the goal time
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; (raceTime(m) * (1 + eEnd) > goal ? (lo = m) : (hi = m)); }
  // Checkpoint: the half time at the checkpoint race that keeps the goal on track, allowing for the gain still to come after it.
  const cp = x.checkpoint && x.weeksLeft > 0 ? (() => {
    const after = gain * Math.min(1, x.checkpoint!.weeksToRace / x.weeksLeft);
    // Half forecast: today's fitness now, and with the share of the gain that lands before the checkpoint.
    const onDayMid = raceTime(fitnessToday + gain - after, 21097.5) * 1.01;
    return { name: x.checkpoint!.name, date: x.checkpoint!.date, target: raceTime(hi - after, 21097.5), result: x.checkpoint!.resultSeconds ?? null,
      now: raceTime(fitnessToday, 21097.5) * 1.01, onDayMid, onDay: [onDayMid - 90, onDayMid + 90] as [number, number] };
  })() : null;
  return { now, end, nowMid, endMid, vdot: top, basis, goal, needVdot: hi, vo2max: x.vo2max, evidence, fitnessToday, gain, gainWhy, endBasis, checkpoint: cp, levers, paces: trainingPaces(fitnessToday), endEndurance: eEnd };
}
