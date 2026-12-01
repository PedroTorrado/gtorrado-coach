import { after } from "next/server";
import Link from "next/link";
import { syncStrengthCalendarIfDue } from "@/lib/strength-calendar";
import { getGame } from "@/lib/game";
import { getDayReviews } from "@/lib/review";
import { getToday } from "@/lib/today";
import { todayCall } from "@/lib/today-call";
import { plainBriefing } from "@/lib/briefing-plain";
import { nextAction } from "@/lib/today/next-action";
import { clock } from "@/lib/metrics/defs";
import { range } from "@/lib/nutrition";
import { hm } from "@/lib/targets";
import { LastSessionCard, TodayCallCard, WeekCard } from "@/components/today-slim";
import { Fold, NextActionCard, RecoveryRow, TomorrowStrip, TripCards } from "@/components/today-v2";
import { SupplementChecklist } from "@/components/supplements";
import { UpdatedAt } from "@/components/service-worker";

export const dynamic = "force-dynamic";
// Room for the Google Calendar sync that runs after the page is sent.
export const maxDuration = 120;

const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
const greeting = (h: number) => (h < 5 ? "Good evening" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening");

/** Today (U0/U4): headline call → next action → Recovery → Tomorrow → folded week and last session. */
export default async function Today() {
  const [t, game, days] = await Promise.all([getToday(), getGame().catch(() => null), getDayReviews().catch(() => null)]);
  after(() => syncStrengthCalendarIfDue());
  const hour = t.context.hour;
  const run = t.runs[0] ?? null;
  const gymDone = t.todaysActivities.some((a) => (a.type ?? "").includes("strength"));
  const verdict = days?.today.workouts.find((w) => w.review && /running/i.test(w.type))?.review?.headline ?? null;
  const a = nextAction({
    hour, recoveryWeek: t.context.recoveryWeek,
    run: run ? { title: run.title, kind: run.kind, summary: run.summary, km: run.distanceKm, done: run.completed } : null,
    gym: t.strength[0] ? { title: t.strength[0].title, done: gymDone } : null,
    tomorrowRun: t.tomorrow.runs[0] ?? null, tomorrowGym: t.tomorrow.gym,
    dayLabel: t.nutrition.label, carbs: range(t.nutrition.carbsG),
    bedtime: t.metrics.wake.bedtimeMin != null ? clock(t.metrics.wake.bedtimeMin) : null, runVerdict: verdict,
  });
  const f = t.metrics.forecast;
  const goal = t.metrics.fitness?.tiers.find((x) => x.key === "goal");
  return (
    <div className="space-y-3 pb-6">
      <header className="flex items-start justify-between">
        <div>
          <p className="eyebrow">{fmtDate(t.date)} · Week {t.planWeek} of 26</p>
          <div className="muted mt-2 flex items-center gap-2 text-[15px] font-semibold"><img className="brand-mark" src="/icons/claudio-192.png" alt="" aria-hidden />Claudio PT</div>
          <h1 className="greeting mt-1">{greeting(hour)}, GT</h1>
        </div>
        <Link href="/settings" aria-label="Settings" className="mb-1 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--card)] muted">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
          </svg>
        </Link>
      </header>

      <TodayCallCard c={todayCall(t)} />
      <NextActionCard a={a} />
      <RecoveryRow m={t.metrics} briefing={t.briefing?.text ?? plainBriefing(t)} />
      <TomorrowStrip t={t.tomorrow} />
      <TripCards trips={t.trips} today={t.date} />

      <section className="card !py-3">
        <SupplementChecklist date={t.date} taken={days?.today.supplements ?? []} />
      </section>

      {f && (
        <Link href="/running#forecast" className="card !py-3 flex items-center justify-between gap-2 text-sm">
          <span><span className="muted">London forecast </span><span className="font-semibold tabular-nums">{hm(f.mid)}</span>{goal ? <span className="muted"> · goal {hm(goal.secs)}</span> : null}</span>
          <span className="muted" aria-hidden>›</span>
        </Link>
      )}

      {game && <Fold title="This week" sub={`${t.metrics.km.thisWeek} km`}><WeekCard g={game} races={t.races} bare /></Fold>}
      {days && <Fold title="Last session"><LastSessionCard days={days} bare /></Fold>}

      <UpdatedAt at={new Date().toISOString()}
        extra={`Garmin synced ${t.garminSyncedAt ? new Date(t.garminSyncedAt).toLocaleString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }) : "never"}`} />
    </div>
  );
}
