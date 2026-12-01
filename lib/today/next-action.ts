/**
 * U4: what GT should do now, from the time of day and the plan. Pure, so the order of the day is tested.
 *  - before the run: the session, pre-run fuel and kit;
 *  - after the run: the recovery meal and the run's verdict;
 *  - before the gym: the session and the pre-gym snack;
 *  - evening: dinner, tonight's bedtime target and what to prepare for tomorrow.
 * Fuel lines follow the nutrition plan (knowledge/nutrition-plan.md). Never nuts.
 */
export type NextActionInput = {
  hour: number;
  run: { title: string; kind: string; summary: string; km: number | null; done: boolean } | null;
  gym: { title: string; done: boolean } | null;
  tomorrowRun: { title: string; kind: string } | null;
  tomorrowGym: string | null;
  dayLabel: string;
  carbs: string;
  bedtime: string | null;
  /** The finished run's one-line verdict, when there is one. */
  runVerdict: string | null;
  recoveryWeek: boolean;
  /** Past the wind-down time (45 min before bed). */
  windDownNow?: boolean;
  /** Why bedtime moved (an early departure tomorrow). */
  timingNote?: string | null;
  /** N6: the gel plan for today's (or, in the evening, tomorrow's) long run. */
  fuelLine?: string | null;
  /** N8: the pre-session caffeine line for a quality run. */
  caffeineLine?: string | null;
  /** N9: nitrate (beetroot) timing around a race. */
  nitrateLine?: string | null;
  /** N10: a rest or easy day before a quality day: most of the carbs at dinner. */
  dinnerCarbs?: boolean;
};

export type NextAction = {
  key: "pre-run" | "post-run" | "pre-gym" | "evening" | "rest-day" | "recovery-week";
  eyebrow: string;
  title: string;
  lines: string[];
  link: { href: string; label: string } | null;
};

const QUALITY = ["tempo", "intervals", "threshold", "race"];

export function preRunFuel(kind: string, km: number | null): string {
  if (QUALITY.includes(kind)) return "Fuel: bagel or 2 slices of white toast with honey, about 30 min before. Sip a Lucozade in the warm-up.";
  if (kind === "long") return "Fuel: 2 slices of toast with honey, a banana and dates (about 100 g carbs), 45-60 min before. Gels for the run.";
  if ((km ?? 0) >= 13) return "Fuel: a banana or a slice of toast with honey before you go.";
  return "Fuel: fasted or coffee only is fine for this one.";
}

const kit = (kind: string) => (kind === "long" ? "Kit: gels, electrolyte tab and the shoes you'll race in." : QUALITY.includes(kind) ? "Kit: your faster shoes and a watch set to the session." : null);

export function nextAction(x: NextActionInput): NextAction {
  if (x.recoveryWeek) {
    return { key: "recovery-week", eyebrow: "Recovery week", title: "Rest is the training this week",
      lines: ["No prescribed strength. Optional 15-20 min of mobility or bodyweight core.", x.bedtime ? `Bed by ${x.bedtime}: sleep, HRV and resting HR back to normal is the goal.` : "Sleep, HRV and resting HR back to normal is the goal."],
      link: null };
  }
  const run = x.run, gym = x.gym;
  // Morning, run still to do.
  if (run && !run.done && x.hour < 14) {
    return {
      key: "pre-run", eyebrow: "Next · the run", title: run.title,
      lines: [run.summary, preRunFuel(run.kind, run.km), run.kind === "long" ? x.fuelLine ?? null : null, QUALITY.includes(run.kind) ? x.caffeineLine ?? null : null, kit(run.kind), x.nitrateLine ?? null].filter((l): l is string => Boolean(l)),
      link: { href: "/running?open=session#session", label: "Paces and why" },
    };
  }
  // Run done, still morning: refuel and read the verdict.
  if (run?.done && x.hour < 11) {
    const hard = QUALITY.includes(run.kind) || run.kind === "long";
    return {
      key: "post-run", eyebrow: "Next · recovery meal", title: hard ? "Carbs and 30 g protein within the hour" : "Breakfast with about 30 g protein",
      lines: [hard ? "Protein porridge with skyr, plus 2 slices of toast with honey." : "Kefir protein pot with blueberries, honey and a banana.", x.runVerdict ? `${run.title}: ${x.runVerdict}` : null]
        .filter((l): l is string => Boolean(l)),
      link: { href: "/running", label: "Run review" },
    };
  }
  // Gym still to do, before the evening.
  if (gym && !gym.done && x.hour < 19) {
    return {
      key: "pre-gym", eyebrow: "Next · the gym", title: gym.title,
      lines: ["Snack at 4-5 pm: skyr or biltong with a banana, plus rice cakes and honey on a hard day.", "About 45 minutes. Tap for the session, loads and what to cut if you're short of time."],
      link: { href: "/strength", label: "Open the session" },
    };
  }
  // Evening: dinner, bed, tomorrow.
  if (x.hour >= 17) {
    const tm = x.tomorrowRun;
    const prep = tm ? (tm.kind === "long" ? `Tomorrow is ${tm.title}: big low-fibre dinner tonight, gels and kit out.${x.fuelLine ? ` ${x.fuelLine}` : ""}` : QUALITY.includes(tm.kind) ? `Tomorrow is ${tm.title}: bagel and honey ready for the morning.` : `Tomorrow: ${tm.title}.`) : x.tomorrowGym ? `Tomorrow: ${x.tomorrowGym} at the gym.` : "Tomorrow: rest from running.";
    return {
      key: "evening", eyebrow: x.windDownNow ? "Wind down now" : "Tonight", title: x.bedtime ? `Bed by ${x.bedtime}${tm && (tm.kind === "long" || QUALITY.includes(tm.kind)) ? ` for ${tm.title}` : ""}` : "Dinner and an early night",
      lines: [x.windDownNow ? "Screens off and lights down: the next 45 minutes set up tonight's sleep."
        : x.dinnerCarbs && tm ? `Most of today's carbs at dinner (${x.carbs} g today): a big plate of rice, pasta or potatoes before ${tm.title}. No snack at bedtime.`
          : `Dinner: protein plus starch (${x.dayLabel.toLowerCase()}, ${x.carbs} g carbs today). No snack at bedtime.`, prep, x.nitrateLine ?? null, x.timingNote ?? null]
        .filter((l): l is string => Boolean(l)),
      link: { href: "/nutrition", label: "Plan the food" },
    };
  }
  return {
    key: "rest-day", eyebrow: "Next", title: run?.done ? "Today's run is done" : "Rest from running today",
    lines: [`${x.dayLabel}: ${x.carbs} g carbs and 4 protein servings across the day.`, gym?.done ? `${gym.title}: done.` : ""].filter(Boolean),
    link: { href: "/nutrition", label: "What should I eat?" },
  };
}
