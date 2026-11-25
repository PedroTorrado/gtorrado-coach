import { BarChart, ChartCard, CoachNotes, LineChart, Stat, Stats } from "@/components/dash";
import { getStrength } from "@/lib/dash/strength";
import { lastSyncLabel } from "@/lib/dash/updated";
import { BadgeCase, StreakChip } from "@/components/game";
import { getGame } from "@/lib/game";
import { shortDate, weekdayShort } from "@/lib/weeks";

export const dynamic = "force-dynamic";

export default async function Strength() {
  const [d, updated, game] = await Promise.all([getStrength(), lastSyncLabel(), getGame().catch(() => null)]);
  const lift = (k: string) => d.lifts.find((l) => l.key === k)!;
  const top = (k: string) => { const p = lift(k).points; return p.length ? p[p.length - 1] : null; };
  return (
    <div className="space-y-3 pb-6">
      <header>
        <h1 className="text-2xl font-semibold">Strength</h1>
        <p className="muted text-sm">2027 London Strength Plan, logged in Hevy</p>
      </header>
      {game && <StreakChip s={game.streaks.find((x) => x.key === "gym")!} />}

      <CoachNotes date={d.today} items={d.notes} tab="strength" updated={updated} />

      <Stats>
        <Stat label="This week" value={`${d.thisWeek.done} of ${d.thisWeek.planned}`} sub="sessions done"
          tone={d.thisWeek.planned && d.thisWeek.done >= d.thisWeek.planned ? "good" : undefined} />
        <Stat label="Last 4 weeks" value={`${d.last4.done} of ${d.last4.planned}`} sub="sessions done"
          tone={d.last4.planned ? (d.last4.done / d.last4.planned >= 0.85 ? "good" : "warn") : undefined} />
        {["squat", "bench"].map((k) => {
          const t = top(k);
          return <Stat key={k} label={`${lift(k).label} top set`} value={t ? `${t.topKg} kg` : "–"} sub={t ? `× ${t.reps} · ${shortDate(t.date)}` : "no Hevy data yet"} />;
        })}
      </Stats>

      <ChartCard title="Sessions per week" sub="Last 12 weeks" legend={[{ label: "Done", kind: "fill" }, { label: "Planned", kind: "ghost" }]}>
        <BarChart unit="sessions" data={d.weeks.map((w) => ({ label: w.label, value: w.done, plan: w.planned || null }))} />
      </ChartCard>

      {d.lifts.map((l) => (
        <ChartCard key={l.key} title={l.label} sub="Heaviest set per session, kg">
          <LineChart unit="kg" data={l.points.map((p) => ({ label: shortDate(p.date), value: p.topKg }))} />
        </ChartCard>
      ))}

      {d.thisWeek.next && <p className="muted text-xs">Next: {d.thisWeek.next.title}, {weekdayShort(d.thisWeek.next.date)} {shortDate(d.thisWeek.next.date)}</p>}
      {game && <BadgeCase badges={game.badges.filter((b) => ["iron"].includes(b.key))} />}
    </div>
  );
}
