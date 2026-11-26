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
};
export type Prediction = { now: [number, number]; end: [number, number]; nowMid: number; endMid: number; vdot: number; basis: string[]; goal: number; needVdot: number; vo2max: number | null };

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

  // After the plan: fitness gains with time and consistency, and the long runs remove most of the endurance cost.
  const adh = Math.min(1, Math.max(0.5, x.adherence));
  const weeks = Math.min(1, x.weeksLeft / 21);
  const gain = 1.75 * weeks * adh;
  // Race-week fitness reflects the plan's peak weeks (allowing for a few missed runs), not today's volume.
  const eEnd = enduranceCost(Math.max(x.peakLongKm ?? 32, x.longestKm), Math.max(x.weeklyKm * 1.15, (x.peakWeekKm ?? 0) * 0.85 * Math.max(adh, 0.8))) + 0.01;
  const endMid = raceTime(vdot + gain) * (1 + eEnd);
  const end: [number, number] = [endMid - 240, endMid + 240];
  const top = vdot;

  const basis = [
    x.vo2max !== null ? `Garmin VO2 max ${x.vo2max.toFixed(1)}` : null,
    x.race ? `${x.race.name} (${x.race.seconds < 3600 ? `${Math.floor(x.race.seconds / 60)}:${String(Math.round(x.race.seconds % 60)).padStart(2, "0")}` : hms(x.race.seconds)}) on ${x.race.date}` : null,
    `longest run in 6 weeks ${Math.round(x.longestKm)} km, ${Math.round(x.weeklyKm)} km a week`,
    `${Math.round(x.adherence * 100)}% of plan runs done, ${Math.round(x.weeksLeft)} weeks to go${x.peakLongKm ? `, long runs building to ${Math.round(x.peakLongKm)} km` : ""}${x.peakWeekKm ? ` and weeks up to ${Math.round(x.peakWeekKm)} km` : ""}`,
  ].filter((s): s is string => Boolean(s));
  const goal = 3 * 3600; // sub-3:00
  let lo = 40, hi = 80; // VDOT that, with the end-of-plan endurance, gives the goal time
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; (raceTime(m) * (1 + eEnd) > goal ? (lo = m) : (hi = m)); }
  return { now, end, nowMid, endMid, vdot: top, basis, goal, needVdot: hi + 1, vo2max: x.vo2max };
}
