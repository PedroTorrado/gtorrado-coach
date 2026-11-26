import { BarChart, ChartCard, CoachNotes, LineChart, PredictionCard, Progress, Stat, Stats } from "@/components/dash";
import { PLAN_START } from "@/lib/dates";
import { GOAL_PACE, getRunning, PLAN_WEEKS } from "@/lib/dash/running";
import { lastSyncLabel } from "@/lib/dash/updated";
import { BadgeCase, StreakChip } from "@/components/game";
import { getGame } from "@/lib/game";
import { weekdayShort } from "@/lib/weeks";

export const dynamic = "force-dynamic";

export default async function Running() {
  const [d, updated, game] = await Promise.all([getRunning(), lastSyncLabel(), getGame().catch(() => null)]);
  const adherence = d.adherence.due ? Math.round((d.adherence.done / d.adherence.due) * 100) : null;
  const vo2 = d.vo2.map((v) => v.value).filter((v): v is number => v !== null);
  return (
    <div className="space-y-3 pb-6">
      <header>
        <h1 className="large-title">Running</h1>
        <p className="muted text-sm">London 2027, sub-2:45 · goal pace {GOAL_PACE}/km</p>
      </header>
      {game && <StreakChip s={game.streaks.find((x) => x.key === "runs")!} />}
      {d.prediction && <PredictionCard p={d.prediction} />}

      <section className="card space-y-3">
        <Progress label="Runna plan" value={Math.min(d.planWeek, PLAN_WEEKS)} max={PLAN_WEEKS} right={`week ${d.planWeek} of ${PLAN_WEEKS}`} sub={`Started ${PLAN_START.slice(8)}/${PLAN_START.slice(5, 7)}`} />
        <div className="flex gap-2">
          {d.races.map((r) => (
            <div key={r.name} className="flex-1 rounded-xl bg-[var(--bg)] px-3 py-2 text-sm">
              <span className="font-semibold tabular-nums">{r.daysToGo}</span> <span className="muted">days to {r.name}</span>
            </div>
          ))}
        </div>
      </section>

      <CoachNotes date={d.today} items={d.notes} tab="running" updated={updated} />

      <Stats>
        <Stat label="This week" value={`${d.thisWeek.km} km`} sub={`of ${d.thisWeek.plannedKm} km planned · ${d.thisWeek.done}/${d.thisWeek.planned} runs`}
          tone={d.thisWeek.missed.length ? "warn" : undefined} />
        <Stat label="Plan runs done" value={adherence !== null ? `${adherence}%` : "–"} sub={`${d.adherence.done} of ${d.adherence.due} so far`}
          tone={adherence === null ? undefined : adherence >= 90 ? "good" : "warn"} />
        <Stat label="Longest run" value={`${d.longest4w} km`} sub="last 4 weeks" />
        <Stat label="VO2 max" value={vo2.length ? `${vo2[vo2.length - 1].toFixed(0)}` : "–"}
          sub={vo2.length > 1 ? `${vo2[vo2.length - 1] - vo2[0] >= 0 ? "+" : ""}${(vo2[vo2.length - 1] - vo2[0]).toFixed(1)} in 12 weeks` : "Garmin estimate"} />
      </Stats>

      <ChartCard title="Weekly distance" sub="Last 12 weeks, km" legend={[{ label: "Done", kind: "fill" }, { label: "Runna plan", kind: "ghost" }]}>
        <BarChart unit="km" data={d.weeks.map((w) => ({ label: w.label, value: w.km, plan: w.plannedKm }))} />
      </ChartCard>

      <ChartCard title="Long run" sub="Longest run each week, km">
        <LineChart unit="km" decimals={0} data={d.weeks.map((w) => ({ label: w.label, value: w.longestKm || null }))} />
      </ChartCard>

      <ChartCard title="Easy-run pace" sub="Average per week, min/km (higher on the chart is faster)">
        <LineChart unit="/km" invert data={d.weeks.map((w) => ({ label: w.label, value: w.easyPaceSec }))} />
        <p className="muted text-xs">Average HR on easy runs this week: {d.weeks[d.weeks.length - 1].easyHr ? Math.round(d.weeks[d.weeks.length - 1].easyHr!) : "–"}</p>
      </ChartCard>

      {d.thisWeek.missed.length > 0 && (
        <p className="muted text-xs">Missed this week: {d.thisWeek.missed.map((m) => `${weekdayShort(m.date)} ${m.title}`).join(", ")}</p>
      )}
      {game && <BadgeCase badges={game.badges.filter((b) => ["half", "thirty", "fast10", "perfect", "big-week", "twenty"].includes(b.key))} />}
    </div>
  );
}
