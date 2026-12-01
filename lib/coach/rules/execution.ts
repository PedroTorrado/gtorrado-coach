/**
 * C7: one execution lesson per run review, about the run itself and by run type. Sleep and the forecast live elsewhere.
 * Intervals: rep consistency (first vs last rep, spread). Long and steady runs: HR drift (flag over 5%) and fuelling.
 * Easy runs: pace-cap compliance, or pace and RPE on backpack commutes. Each line ≤ 20 words.
 */
export type ExecutionInput = {
  kind: string;
  /** Hard reps, each block's paces in s/km in order, with its target. */
  reps?: { paces: number[]; target: number }[];
  decoupling?: number | null;
  avgPace?: number | null;
  /** Runna's easy limit, s/km ("no faster than"). */
  easyCap?: number | null;
  avgHr?: number | null;
  easyCeil: number;
  backpack?: boolean | null;
  rpe?: number | null;
  minutes?: number | null;
  fuelG?: number | null;
  gut?: number | null;
  /** Gut-training target for the week, g/h. */
  gutTarget?: number | null;
};

const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, "0")}`;
const QUALITY = ["intervals", "tempo", "threshold"];

export function executionLesson(x: ExecutionInput): string[] {
  if (QUALITY.includes(x.kind)) {
    const r = (x.reps ?? []).find((b) => b.paces.length > 1);
    if (!r) return x.reps?.length ? [] : ["No rep splits on this one. Lap each rep (or follow the Runna workout) so I can check consistency."];
    const first = r.paces[0], last = r.paces[r.paces.length - 1];
    const spread = Math.round(Math.max(...r.paces) - Math.min(...r.paces));
    const fade = Math.round(last - first);
    if (spread <= 5) return [`Reps within ${spread} s/km of each other: that's the skill. Start the next session the same way.`];
    if (fade > 3) return [`Last rep ${fade} s/km slower than the first (spread ${spread} s). Start rep one at ${fmt(r.target)}, not quicker.`];
    if (fade < -3) return [`Last rep ${-fade} s/km quicker than the first (spread ${spread} s). Even beats a fast finish: hold ${fmt(r.target)} throughout.`];
    return [`Splits spread ${spread} s/km. Lock onto ${fmt(r.target)} from rep one and aim for under 5 s of spread.`];
  }
  if (x.kind === "long" || x.kind === "steady") {
    const out: string[] = [];
    if (x.decoupling != null) {
      const d = Math.round(x.decoupling * 10) / 10;
      out.push(d > 5 ? `HR drifted ${d}% (over 5%). Start the first half slower, and check heat, sleep and fuel.`
        : `HR drift ${d}%, under 5%: the aerobic base held. Same opening pace next time.`);
    }
    if (x.kind === "long" && x.minutes && x.minutes >= 75) {
      const gph = x.fuelG != null ? Math.round(x.fuelG / (x.minutes / 60)) : null;
      if (gph === null) out.push(`Log fuel and gut score in the check-in: this week's target is ${x.gutTarget ?? 60} g an hour.`);
      else if (x.gutTarget && gph < x.gutTarget - 10) out.push(`Fuel was about ${gph} g/h against ${x.gutTarget}. Add a gel next time, from 20-25 minutes.`);
      else out.push(`Fuel about ${gph} g/h${x.gut != null ? `, gut ${x.gut}/10` : ""}.${x.gut != null && x.gut < 7 ? " Try smaller, more frequent doses." : " Keep building."}`);
    }
    return out.slice(0, 2);
  }
  if (x.kind === "easy" || x.kind === "recovery") {
    if (x.backpack) {
      if (x.rpe == null) return ["Backpack run: rate the effort in the check-in. Pace and RPE judge commutes, not heart rate."];
      return [x.rpe <= 4 ? `Backpack commute at RPE ${x.rpe}: easy by effort, which is what counts with the bag.`
        : `RPE ${x.rpe} with the bag is too hard for easy. Slow down until it feels 3-4 out of 10.`];
    }
    if (x.avgPace != null && x.easyCap != null) {
      const gap = Math.round(x.easyCap - x.avgPace);
      if (gap > 0) return [`Averaged ${fmt(x.avgPace)}/km, ${gap} s quicker than the ${fmt(x.easyCap)} limit. Hold back: easy builds the base.`];
      if (x.avgHr != null && x.avgHr > x.easyCeil) return [`Pace inside the limit but HR averaged ${Math.round(x.avgHr)}, over ${x.easyCeil}. Slow a touch on hills.`];
      return [`Averaged ${fmt(x.avgPace)}/km, inside the ${fmt(x.easyCap)} limit. Exactly right: keep easy days easy.`];
    }
    if (x.avgHr != null) return [x.avgHr > x.easyCeil ? `HR averaged ${Math.round(x.avgHr)}, over your ${x.easyCeil} easy ceiling. Ease off next time.` : `HR averaged ${Math.round(x.avgHr)}, under your ${x.easyCeil} ceiling. Right effort.`];
  }
  return [];
}
