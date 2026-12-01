/** "Today's call": one line from the coach for the day, plus what it means for the run, the gym and food. */
import type { TodayData } from "./today";
import { range } from "./nutrition";

export type TodayCall = { tone: "go" | "easy" | "rest"; headline: string; run: string; gym: string; fuel: string };

export function todayCall(t: Pick<TodayData, "runs" | "strength" | "flags" | "nutrition" | "todaysActivities"> & Partial<Pick<TodayData, "call">>): TodayCall {
  const stop = t.flags.some((f) => f.level === "stop");
  const warn = t.flags.some((f) => f.level === "warn");
  const run = t.runs[0];
  const gymDone = t.todaysActivities.some((a) => (a.type ?? "").includes("strength"));
  const quality = run && ["tempo", "intervals", "race"].includes(run.kind);
  const km = run?.distanceKm ? `${run.distanceKm} km` : "";

  const runLine = !run ? "Rest from running."
    : run.completed ? `Done: ${run.title}.`
    : stop ? `Swap ${run.title} for an easy ${km || "run"} or rest.`
    : warn && quality ? `${run.title}, or swap it for easy if your legs feel heavy.`
    : quality ? `${run.title}: hit the paces, don't beat them.`
    : run.kind === "long" ? `${km} long run at a conversational pace.`
    : `${km} easy${run.easyPaceLimit ? `, no faster than ${run.easyPaceLimit}/km` : ""}.`;
  const gym = t.strength[0];
  const backOff = t.flags.some((f) => f.code === "back-off-strength");
  const gymLine = !gym ? "No gym today." : gymDone ? `Done: ${gym.title}.` : backOff ? `${gym.title}, lighter: upper body and leg curl only.` : `${gym.title}${run && !run.completed ? ", after the run" : ""}.`;
  const fuel = `${t.nutrition.label}: ${range(t.nutrition.carbsG)} g carbs, ${range(t.nutrition.proteinG)} g protein.`;

  const allDone = (!run || run.completed) && (!gym || gymDone) && (run || gym);
  const headline = stop ? "Recovery first today. Your body is asking for a lighter day."
    : warn ? "Go gently today: recovery is down, so keep everything controlled."
    : allDone ? "Today's work is done. Eat well and get to bed early."
    : quality ? "Key session today. Nail the paces and the rest takes care of itself."
    : run?.kind === "long" ? "Long run day. Fuel well beforehand and keep it conversational."
    : run ? "Easy day. Keep it truly easy so the next key session lands."
    : "Rest day from running. Let the legs absorb the week.";
  // The coach engine's headline wins when there is one (lib/coach/rules headline()).
  if (t.call) return { tone: t.call.tone, headline: t.call.text, run: runLine, gym: gymLine, fuel };
  return { tone: stop ? "rest" : warn ? "easy" : "go", headline, run: runLine, gym: gymLine, fuel };
}
