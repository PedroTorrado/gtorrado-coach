import { CoachNotes, Stat, Stats } from "@/components/dash";
import { getStrength } from "@/lib/dash/strength";
import { lastSyncLabel } from "@/lib/dash/updated";
import { StreakChip } from "@/components/game";
import { getGame } from "@/lib/game";
import { shortDate } from "@/lib/weeks";
import { getStrengthPlan } from "@/lib/strength-plan";
import { WeekPicker } from "@/components/strength-week";
import { StrengthPlanner } from "@/components/strength-sheet";
import { getStrengthCoach } from "@/lib/strength-coach";
import { StrengthCoachCards } from "@/components/strength-coach";
import { getLoggedSessions } from "@/lib/strength-log-load";
import { carryForward } from "@/lib/strength-log";

export const dynamic = "force-dynamic";

export default async function Strength() {
  const [d, updated, game, plan, coach, logged] = await Promise.all([getStrength(), lastSyncLabel(), getGame().catch(() => null), getStrengthPlan().catch((e) => { console.error(e); return null; }), getStrengthCoach().catch(() => null), getLoggedSessions().catch((e) => { console.error(e); return []; })]);
  // What GT told the coach after the last session carries into the next workouts.
  const lastSaid = logged.find((l) => l.saved);
  const carry = lastSaid ? carryForward(lastSaid.session.date, lastSaid.checkIn) : null;
  if (plan && carry) for (const w of Object.values(plan.workouts)) if (w.day.date > lastSaid!.session.date) w.why.unshift(carry);
  const lift = (k: string) => d.lifts.find((l) => l.key === k)!;
  const top = (k: string) => { const p = lift(k).points; return p.length ? p[p.length - 1] : null; };
  return (
    <div className="space-y-3 pb-6">
      <header>
        <h1 className="large-title">Strength</h1>
        <p className="muted text-sm">2027 London Strength Plan, logged in Hevy</p>
      </header>
      {game && <StreakChip s={game.streaks.find((x) => x.key === "gym")!} />}

      {plan && <StrengthPlanner plan={plan} logged={logged} weekPicker={<WeekPicker today={plan.today} weeks={plan.weeks.map((w, i) => ({ start: w.start, label: i === 0 ? "This week" : "Next week", modes: Object.fromEntries(w.days.map((x) => [x.date, x.mode])) }))} />} />}

      {coach && <StrengthCoachCards c={coach} />}

      <CoachNotes fold="Consistency and what's coming up" date={d.today} items={d.notes} tab="strength" updated={updated} />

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

    </div>
  );
}
