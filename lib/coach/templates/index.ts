/**
 * The coach's message library. Each template pulls its numbers from the metrics service (slots) and has several
 * wordings, rotated by day. Written at build time; no LLM at runtime. Keep every variant under 40 words.
 */
import { define, f, type AnyTemplate } from "../engine";

const goalTier = (m: Parameters<AnyTemplate["slots"]>[0]) => m.fitness?.tiers.find((t) => t.key === "goal") ?? null;

// ---------- Today's headline (one sentence, one colour) ----------

export const headlineKey = define({
  id: "headline.key",
  slots: (_m, c) => (c.run && !c.run.done ? { run: c.run.title } : null),
  variants: [
    (s) => `${s.run} today. Hit the paces, don't beat them.`,
    (s) => `Key session: ${s.run}. Controlled and on pace beats fast.`,
    (s) => `${s.run} is today's work. Run the targets, not faster.`,
  ],
});

export const headlineLong = define({
  id: "headline.long",
  slots: (_m, c) => (c.run && !c.run.done ? { km: c.run.km } : null),
  variants: [
    (s) => `Long run day${s.km ? `: ${f.km(s.km)}` : ""}. Fuel before, gel on schedule, keep it conversational.`,
    (s) => `${s.km ? f.km(s.km) : "Long run"} today. Easy effort and practise your race fuelling.`,
  ],
});

export const headlineEasy = define({
  id: "headline.easy",
  slots: (_m, c) => (c.run && !c.run.done ? { km: c.run.km, cap: c.run.easyPaceLimit } : null),
  variants: [
    (s) => `Easy day${s.km ? `: ${f.km(s.km)}` : ""}${s.cap ? `, no faster than ${s.cap}/km` : ""}. Easy today makes the next session land.`,
    (s) => `Keep it truly easy${s.cap ? ` (${s.cap}/km or slower)` : ""}. With the backpack, judge it by breathing, not heart rate.`,
  ],
});

export const headlineRest = define({
  id: "headline.rest",
  slots: () => ({}),
  variants: [
    () => "Rest day from running. Let the legs absorb the week.",
    () => "No run today. Sleep and food are the training.",
  ],
});

export const headlineDone = define({
  id: "headline.done",
  slots: (m) => ({ bedtime: m.wake.bedtimeMin }),
  variants: [
    (s) => `Today's work is done. Eat well${s.bedtime !== null ? ` and be in bed by ${f.clock(s.bedtime)}` : " and get to bed early"}.`,
    (s) => `All done for today. Recovery now: a proper dinner${s.bedtime !== null ? `, lights out by ${f.clock(s.bedtime)}` : ""}.`,
  ],
});

export const headlineGentle = define({
  id: "headline.gentle",
  slots: () => ({}),
  variants: [
    () => "Go gently today: recovery is down, so keep everything controlled.",
    () => "Recovery is lagging. Today is about absorbing training, not adding to it.",
  ],
});

export const headlineRecover = define({
  id: "headline.recover",
  slots: () => ({}),
  variants: [
    () => "Recovery first today. Your body is asking for a lighter day.",
    () => "Back off today. The numbers say you need the rest more than the session.",
  ],
});

export const headlineRecoveryWeek = define({
  id: "headline.recovery-week",
  slots: () => ({}),
  variants: [
    () => "Recovery week. No targets: sleep, eat well and let HRV and resting HR settle.",
    () => "Holiday week, no training targets. Move for fun and bank the sleep.",
  ],
});

// ---------- Recovery findings (C9 back-off rules from the strength and recovery plan) ----------

export const hrvLow = define({
  id: "recovery.hrv-low",
  slots: (m, c) => (m.hrv.baseline !== null && m.hrv.avg7 !== null && m.hrv.swc !== null
    ? { days: m.hrv.daysOff, avg: m.hrv.avg7, base: m.hrv.baseline, run: c.run && !c.run.done ? c.run.title : null } : null),
  variants: [
    (s) => `HRV below baseline ${f.days(s.days)} running (${f.ms(s.avg)} vs ${f.ms(s.base)}). ${s.run ? `Run ${s.run} easy, and` : "Keep runs easy and"} drop the next Full body to upper + leg curl.`,
    (s) => `${f.days(s.days)} of HRV under your ${f.ms(s.base)} baseline. Back off: easy running only, next Full body becomes upper + leg curl.`,
  ],
});

export const rhrHigh = define({
  id: "recovery.rhr-high",
  slots: (m) => (m.rhr.baseline !== null && m.rhr.today !== null ? { days: m.rhr.daysOff, now: m.rhr.today, base: m.rhr.baseline } : null),
  variants: [
    (s) => `Resting HR ${f.bpm(s.now)}, ${Math.round(s.now - s.base)} above your ${f.bpm(s.base)} baseline for ${f.days(s.days)}. Easy running only until it settles.`,
    (s) => `Resting HR has run ${Math.round(s.now - s.base)}+ bpm high for ${f.days(s.days)}. Hold the quality and lift lighter until it's back near ${f.bpm(s.base)}.`,
  ],
});

export const shortSleep = define({
  id: "recovery.short-sleep",
  slots: (m) => (m.sleep.lastNightH !== null && m.sleep.shortRun >= 2 ? { n: m.sleep.shortRun, last: m.sleep.lastNightH, bedtime: m.wake.bedtimeMin } : null),
  variants: [
    (s) => `Under 6 h sleep ${f.nights(s.n)} running (${f.h(s.last)} last night). Keep today easy${s.bedtime !== null ? ` and be in bed by ${f.clock(s.bedtime)}` : ""}.`,
    (s) => `${f.nights(s.n)} short of 6 h. Today's session goes lighter${s.bedtime !== null ? `; lights out by ${f.clock(s.bedtime)} tonight` : ""}.`,
  ],
});

export const sleepBelow = define({
  id: "recovery.sleep-below-target",
  slots: (m) => (m.sleep.avg7H !== null ? { avg: m.sleep.avg7H, target: m.sleep.targetH, at: m.sleep.nightsAtTarget, n: m.sleep.nights, bedtime: m.wake.bedtimeMin } : null),
  variants: [
    (s) => `Sleep is the weak link: ${f.h(s.avg)} a night over the last 7 nights vs your ${f.h(s.target)} target${s.bedtime !== null ? `. Bed by ${f.clock(s.bedtime)} tonight` : ""}.`,
    (s) => `${s.at} of the last ${f.nights(s.n)} reached ${f.h(s.target)}. ${s.bedtime !== null ? `Lights out by ${f.clock(s.bedtime)} tonight` : "An earlier night tonight"} is the cheapest speed you'll find.`,
  ],
});

export const recoveryGood = define({
  id: "recovery.good",
  slots: (m) => (m.hrv.avg7 !== null && m.hrv.baseline !== null && m.sleep.avg7H !== null ? { hrv: m.hrv.avg7, base: m.hrv.baseline, sleep: m.sleep.avg7H } : null),
  variants: [
    (s) => `Recovery is on track: HRV ${f.ms(s.hrv)} against a ${f.ms(s.base)} baseline, ${f.h(s.sleep)} sleep a night this week. Train as planned.`,
    (s) => `Green light. HRV ${f.ms(s.hrv)} (baseline ${f.ms(s.base)}) and ${f.h(s.sleep)} average sleep: the plan stands.`,
  ],
});

export const readinessScoreOnly = define({
  id: "recovery.readiness-score-only",
  slots: (m) => (m.hrv.avg7 !== null && m.hrv.baseline !== null ? { hrv: m.hrv.avg7, base: m.hrv.baseline } : null),
  variants: [
    (s) => `Garmin's readiness is low mostly from recovery time. HRV is ${f.ms(s.hrv)} vs ${f.ms(s.base)} baseline, so the session stays.`,
  ],
});

export const rhrUp = define({
  id: "recovery.rhr-up",
  slots: (m, c) => (m.rhr.baseline !== null && m.rhr.today !== null ? { now: m.rhr.today, base: m.rhr.baseline, run: c.run && !c.run.done ? c.run.title : null } : null),
  variants: [
    (s) => `Resting HR ${f.bpm(s.now)} this morning, ${Math.round(s.now - s.base)} over your ${f.bpm(s.base)} normal. ${s.run ? `Swap ${s.run} for easy running` : "Keep today easy"} and check again tomorrow.`,
    (s) => `Resting HR is ${Math.round(s.now - s.base)} bpm up on normal (${f.bpm(s.now)}). One easy day now saves a week later${s.run ? `: run ${s.run} easy` : ""}.`,
  ],
});

export const heavyLegs = define({
  id: "recovery.heavy-legs",
  slots: (_m, c) => (c.lastRun && c.lastRun.legs === "heavy" ? { last: c.lastRun.title, run: c.run && !c.run.done ? c.run.title : null } : null),
  variants: [
    (s) => `Heavy legs on an easy run (${s.last}) is a fatigue sign. ${s.run ? `Run ${s.run} easy today;` : "Keep today easy;"} the quality comes back when the legs do.`,
    (s) => `You said heavy legs on ${s.last}. ${s.run ? `${s.run} becomes an easy run today.` : "Easy running only today."} Sleep and carbs tonight.`,
  ],
});

export const gaitPain = define({
  id: "pain.gait",
  slots: (_m, c) => (c.lastRun && c.lastRun.changesGait ? { where: c.lastRun.where || "the sore spot" } : null),
  variants: [
    (s) => `Pain in ${s.where} that changes how you run: stop running and book a physio via Bupa. Cross-train only if it's pain-free.`,
    (s) => `Running with pain in ${s.where} that alters your stride risks a bigger injury. No running until a Bupa physio has looked at it.`,
  ],
});

// ---------- Forecast and fitness (one figure, written one way) ----------

export const forecastLine = define({
  id: "forecast.line",
  slots: (m) => {
    const g = goalTier(m);
    return m.forecast && g ? { mid: m.forecast.mid, lo: m.forecast.range[0], hi: m.forecast.range[1], goal: g.secs, mins: g.minutesToFind } : null;
  },
  variants: [
    (s) => `London forecast ${f.hm(s.mid)} (${f.hm(s.lo)}–${f.hm(s.hi)}). ${s.mins ? `Sub-${f.hm(s.goal)} needs ${s.mins} more minutes.` : `On course for sub-${f.hm(s.goal)}.`}`,
  ],
});

export const fitnessGap = define({
  id: "fitness.gap",
  slots: (m) => {
    const g = goalTier(m);
    return m.fitness && g ? { today: m.fitness.today, need: g.required, gap: g.gapToday, gain: m.fitness.gain, goal: g.secs } : null;
  },
  variants: [
    (s) => s.gap <= 0
      ? `Fitness ${f.pts(s.today)} today: already enough for sub-${f.hm(s.goal)} (${f.pts(s.need)} needed). Now build the endurance to hold it.`
      : `Fitness ${f.pts(s.today)} today, ${f.pts(s.need)} needed for sub-${f.hm(s.goal)}: ${f.pts(s.gap)} to find. The plan should add about ${f.pts(s.gain)}.`,
  ],
});

export const vo2Line = define({
  id: "fitness.vo2",
  slots: (m) => (m.vo2.value !== null ? { v: m.vo2.value, ch: m.vo2.change28 } : null),
  variants: [
    (s) => `Garmin VO2 max ${s.v.toFixed(1)}${s.ch !== null ? ` (${f.signed(s.ch)} in 4 weeks)` : ""}. Backpack commutes pull it down; read the 4-week trend, not the day.`,
  ],
});

// ---------- Body ----------

export const weightStale = define({
  id: "body.weight-stale",
  slots: (m) => ({ days: m.weight.daysSince, kg: m.weight.latest?.kg ?? null, source: m.weight.latest?.source ?? null }),
  variants: [
    (s) => s.days === null ? "No weight on record. Weigh at the gym before lunch so food targets use today's number."
      : `Last weighed ${f.days(s.days)} ago (${f.kg(s.kg!)}). Step on the gym scale this week so food targets stay right.`,
  ],
});

// ---------- Evening ----------

export const bedtime = define({
  id: "evening.bedtime",
  slots: (m, c) => (m.wake.bedtimeMin !== null ? { at: m.wake.bedtimeMin, target: m.sleep.targetH, tomorrow: c.tomorrowRun?.title ?? null } : null),
  variants: [
    (s) => `Bed by ${f.clock(s.at)}${s.tomorrow ? ` for tomorrow's ${s.tomorrow}` : ""}: that's ${f.h(s.target)} asleep before your usual wake-up.`,
    (s) => `Lights out ${f.clock(s.at)}${s.tomorrow ? `, ${s.tomorrow} tomorrow` : ""}. ${f.h(s.target)} asleep is the target.`,
  ],
});

export const TEMPLATES: AnyTemplate[] = [
  headlineKey, headlineLong, headlineEasy, headlineRest, headlineDone, headlineGentle, headlineRecover, headlineRecoveryWeek,
  hrvLow, rhrHigh, rhrUp, heavyLegs, gaitPain, shortSleep, sleepBelow, recoveryGood, readinessScoreOnly,
  forecastLine, fitnessGap, vo2Line, weightStale, bedtime,
];

export const byId = (id: string) => TEMPLATES.find((t) => t.id === id);
