import { notFound } from "next/navigation";
import { StrengthPlanner } from "@/components/strength-sheet";
import { NoteComposer } from "@/components/note-composer";
import { DayPlanCard } from "@/components/meals";
import { demoDayPlan, demoStrengthPlan, demoSwapNote } from "@/lib/demo/strength";

export const dynamic = "force-dynamic";

/** Fixture data for previews and screenshots. Off unless DEMO_MODE=1, so production never shows it. */
export default function Demo() {
  if (process.env.DEMO_MODE !== "1") notFound();
  const plan = demoStrengthPlan();
  return (
    <div className="space-y-3 pb-6">
      <header>
        <h1 className="large-title">Demo</h1>
        <p className="muted text-sm">Fixture data: GT&apos;s logs to 30 Nov, Wed 2 Dec</p>
      </header>
      <StrengthPlanner plan={plan} weekPicker={null} />
      <section className="card space-y-2" id="notes">
        <div className="eyebrow">Mon 30 Nov · Lower · notes</div>
        <NoteComposer date="2026-11-30" sessionRef="strength:2026-11-30" planned={["Back squat", "Step-ups", "Seated calf raise", "Copenhagen plank"]}
          done={["Single Leg Press (Machine)", "Step Up (Dumbbell)", "Seated Calf Raise"]} suggestedSwap={{ planned: "Back squat", done: "Single Leg Press (Machine)" }} initial={[demoSwapNote()]} />
      </section>
      <div id="food"><DayPlanCard /></div>
      <script id="demo-day-plan" type="application/json" dangerouslySetInnerHTML={{ __html: JSON.stringify(demoDayPlan()) }} />
    </div>
  );
}
