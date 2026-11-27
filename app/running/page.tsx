import { CoachNotes, PredictionCard, Progress, Stat, Stats } from "@/components/dash";
import { CascaisCard, FitnessCard, LeversCard, PacesCard } from "@/components/running-deep";
import { PLAN_START } from "@/lib/dates";
import { GOAL_PACE, getRunning, PLAN_WEEKS } from "@/lib/dash/running";
import { lastSyncLabel } from "@/lib/dash/updated";
import { syncCalendars } from "@/lib/calendar-sync";
import { getSetting } from "@/lib/settings";

/** True when the latest run (London local time) started after the last calendar sync, and that sync is over 10 minutes old. */
async function calendarBehind(runStartLocal: string | null): Promise<boolean> {
  if (!runStartLocal) return false;
  const at = await getSetting("calendar_synced_at").catch(() => null);
  if (!at) return true;
  const synced = new Date(at).getTime();
  const local = new Date(synced).toLocaleString("sv-SE", { timeZone: "Europe/London" }).replace(" ", "T");
  return runStartLocal.replace(" ", "T") > local && Date.now() - synced > 10 * 60 * 1000;
}
import { weekdayShort } from "@/lib/weeks";

export const dynamic = "force-dynamic";

export default async function Running() {
  let [d, updated] = await Promise.all([getRunning(), lastSyncLabel()]);
  // A run newer than the last Runna calendar sync: pull the calendar now (laps, completed flags) so the levers reflect it.
  if (await calendarBehind(d.lastRun?.start_local ?? null)) {
    const synced = await Promise.race([syncCalendars().then(() => true).catch(() => false), new Promise<boolean>((r) => setTimeout(() => r(false), 8000))]);
    if (synced) d = await getRunning();
  }
  const lastRunLabel = d.lastRun ? `${weekdayShort((d.lastRun.start_local ?? "").slice(0, 10))} ${(d.lastRun.name ?? "run").split(" - ").pop()}` : null;
  const adherence = d.adherence.due ? Math.round((d.adherence.done / d.adherence.due) * 100) : null;
  const vo2 = d.vo2.map((v) => v.value).filter((v): v is number => v !== null);
  return (
    <div className="space-y-3 pb-6">
      <header>
        <h1 className="large-title">Running</h1>
        <p className="muted text-sm">London 2027, sub-2:50 · goal pace {GOAL_PACE}/km</p>
      </header>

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

      {d.prediction && (
        <>
          <PredictionCard p={d.prediction} deep><FitnessCard p={d.prediction} inline /></PredictionCard>
          <LeversCard p={d.prediction} updated={lastRunLabel} />
          <CascaisCard p={d.prediction} daysToGo={d.races.find((r) => r.name.includes("Cascais"))?.daysToGo ?? null} />
          <PacesCard p={d.prediction} />
        </>
      )}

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

      {d.thisWeek.missed.length > 0 && (
        <p className="muted text-xs">Missed this week: {d.thisWeek.missed.map((m) => `${weekdayShort(m.date)} ${m.title}`).join(", ")}</p>
      )}
    </div>
  );
}
