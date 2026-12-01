import { notFound } from "next/navigation";
import { StrengthPlanner } from "@/components/strength-sheet";
import { NoteComposer } from "@/components/note-composer";
import { DayPlanCard } from "@/components/meals";
import { HevyNames } from "@/components/hevy-names";
import { NextActionCard, RecoveryRow, TomorrowStrip } from "@/components/today-v2";
import { demoDayPlan, demoLoggedView, demoRecoveryMetrics, demoStrengthPlan, demoSwapNote } from "@/lib/demo/strength";
import { nextAction } from "@/lib/today/next-action";

export const dynamic = "force-dynamic";

/** Fixture data for previews and screenshots. Off unless DEMO_MODE=1, so production never shows it. */
export default function Demo() {
  if (process.env.DEMO_MODE !== "1") notFound();
  const plan = demoStrengthPlan();
  const logged = demoLoggedView();
  const base = {
    run: { title: "Over and Unders 2km", kind: "tempo", summary: "2 km warm-up, 4 × 2 km over/unders around 3:55/km, 2 km cool-down", km: 12, done: false },
    gym: { title: "Full Body", done: false }, tomorrowRun: { title: "12km Easy Run", kind: "easy" }, tomorrowGym: null,
    dayLabel: "Quality day", carbs: "480-560", bedtime: "22:40", runVerdict: "Even splits, the last over the fastest.", recoveryWeek: false,
  };
  return (
    <div className="space-y-3 pb-6">
      <header>
        <h1 className="large-title">Demo</h1>
        <p className="muted text-sm">Fixture data: GT&apos;s logs to 30 Nov, Wed 2 Dec</p>
      </header>
      <div id="today" className="space-y-3">
        <NextActionCard a={nextAction({ ...base, hour: 6 })} />
        <RecoveryRow m={demoRecoveryMetrics()} briefing={"Sleep is a little under target this week and HRV is below normal for 2 days.\nKeep today's tempo controlled and be in bed by 22:40."} />
        <TomorrowStrip t={{ date: "2026-12-03", runs: [{ title: "12km Easy Run", kind: "easy", distanceKm: 12 }], gym: null, dayLabel: "Easy day", carbs: [380, 440] }} />
      </div>
      <div id="today-evening"><NextActionCard a={nextAction({ ...base, hour: 20, run: { ...base.run, done: true }, gym: { title: "Full Body", done: true } })} /></div>
      <StrengthPlanner plan={plan} weekPicker={null} logged={[logged]} />
      <section className="card space-y-2" id="notes">
        <div className="eyebrow">Mon 30 Nov · Lower · notes</div>
        <NoteComposer date="2026-11-30" sessionRef="strength:2026-11-30" planned={["Back squat", "Step-ups", "Seated calf raise", "Copenhagen plank"]}
          done={["Single Leg Press (Machine)", "Step Up (Dumbbell)", "Seated Calf Raise"]} suggestedSwap={{ planned: "Back squat", done: "Single Leg Press (Machine)" }} initial={[demoSwapNote()]} />
      </section>
      <section className="card space-y-2" id="hevy-names">
        <h2 className="font-semibold">Hevy names for your plan</h2>
        <HevyNames rows={Object.entries(plan.hevy).filter(([k]) => !/warm-?up/i.test(k)).slice(0, 8).map(([plan, hevy]) => ({ plan, hevy }))} templates={[]} />
      </section>
      <div id="food"><DayPlanCard /></div>
      <script id="demo-day-plan" type="application/json" dangerouslySetInnerHTML={{ __html: JSON.stringify(demoDayPlan()) }} />
    </div>
  );
}
