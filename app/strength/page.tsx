import { BarChart, ChartCard, CoachNotes, LineChart, Stat, Stats } from "@/components/dash";
import { getStrength } from "@/lib/dash/strength";
import { lastSyncLabel } from "@/lib/dash/updated";
import { BadgeCase, StreakChip } from "@/components/game";
import { getGame } from "@/lib/game";
import { shortDate, weekdayShort } from "@/lib/weeks";
import { getStrengthPlan, type PlanDay, type StrengthPlan } from "@/lib/strength-plan";
import { WeekPicker } from "@/components/strength-week";

const dayName = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });

function TodayCard({ p }: { p: StrengthPlan }) {
  const w = p.workout, t = p.weeks.flatMap((x) => x.days).find((d) => d.date === p.today)!;
  if (!w) {
    return (
      <section className="card">
        <div className="eyebrow">Today</div>
        <h2 className="mt-1 text-xl font-semibold">{t.done ? `${t.done}: done ✓` : "No strength today"}</h2>
        <p className="muted mt-1 text-sm">{t.done ? "Nice work. Rest the legs and refuel." : p.next ? `Next: ${p.next.title}, ${dayName(p.next.date)}.` : "Nothing planned this week. Set your days below."}</p>
      </section>
    );
  }
  return (
    <section className="card space-y-3">
      <div>
        <div className="eyebrow">Today{w.minutes ? ` · about ${w.minutes} min` : ""}{w.day.light ? " · light" : ""}</div>
        <h2 className="mt-1 text-xl font-semibold">{w.day.title}</h2>
        {w.why.map((x) => <p key={x} className="muted text-sm">{x}</p>)}
      </div>
      <ul className="space-y-2.5">
        {w.exercises.map((e) => (
          <li key={e.name}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-medium">{e.name}</span>
              <span className={`shrink-0 text-right text-sm ${e.target === "Skip today" ? "muted" : "text-accent"}`}>{e.target}</span>
            </div>
            {(e.last || e.note) && <div className="muted text-xs">{e.last ? `Last time: ${e.last}` : ""}{e.last && e.note ? " · " : ""}{e.note ?? ""}</div>}
          </li>
        ))}
      </ul>
      {w.exercises.length === 0 && <p className="muted text-sm">No logged {w.day.title} in Hevy yet, so follow the plan in Hevy today.</p>}
    </section>
  );
}

function Preview({ days }: { days: PlanDay[] }) {
  return (
    <section className="card">
      <h2 className="font-semibold">Next 7 days</h2>
      <ul className="mt-2 divide-y line">
        {days.map((d) => (
          <li key={d.date} className="flex items-start gap-3 py-2 text-sm">
            <span className="muted w-10 shrink-0">{weekdayShort(d.date)}</span>
            <div className="min-w-0 flex-1">
              <div className={d.session ? "font-medium" : "muted"}>{d.done ? `${d.done} ✓` : d.title ?? "No strength"}{d.light && !d.done ? " (light)" : ""}</div>
              <div className="muted truncate text-xs">{d.run ? d.run.title : "No run"}</div>
              {!d.done && d.flags.map((f) => <div key={f} className="text-warn text-xs">{f}</div>)}
            </div>
            <span className="muted shrink-0 text-xs">{d.mode === "gym" ? "Gym" : d.mode === "home" ? "Home" : ""}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export const dynamic = "force-dynamic";

export default async function Strength() {
  const [d, updated, game, plan] = await Promise.all([getStrength(), lastSyncLabel(), getGame().catch(() => null), getStrengthPlan().catch((e) => { console.error(e); return null; })]);
  const lift = (k: string) => d.lifts.find((l) => l.key === k)!;
  const top = (k: string) => { const p = lift(k).points; return p.length ? p[p.length - 1] : null; };
  return (
    <div className="space-y-3 pb-6">
      <header>
        <h1 className="large-title">Strength</h1>
        <p className="muted text-sm">2027 London Strength Plan, logged in Hevy</p>
      </header>
      {game && <StreakChip s={game.streaks.find((x) => x.key === "gym")!} />}

      {plan && <TodayCard p={plan} />}
      {plan && <WeekPicker today={plan.today} weeks={plan.weeks.map((w, i) => ({ start: w.start, label: i === 0 ? "This week" : "Next week", modes: Object.fromEntries(w.days.map((x) => [x.date, x.mode])) }))} />}
      {plan && <Preview days={plan.preview} />}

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

      {game && <BadgeCase badges={game.badges.filter((b) => ["iron"].includes(b.key))} />}
    </div>
  );
}
