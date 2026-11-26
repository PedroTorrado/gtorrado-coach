import { PredictionCard } from "@/components/dash";
import { getRunning } from "@/lib/dash/running";
import Link from "next/link";
import { BadgeCase, LevelCard, Streaks } from "@/components/game";
import { getGame } from "@/lib/game";
import { getDayPlan, type DayPlan } from "@/lib/day-plan";
import { DayCard } from "@/components/day";
import { Hero, QuickActions } from "@/components/hero";
import { repliesFor } from "@/lib/replies";
import { getDayReviews } from "@/lib/review";
import { getToday, type Baseline, type TodayData } from "@/lib/today";
import type { RunnaSegment } from "@/db/schema";

export const dynamic = "force-dynamic";

const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
const greeting = () => {
  const h = Number(new Date().toLocaleString("en-GB", { hour: "numeric", hour12: false, timeZone: "Europe/London" }));
  return h < 5 ? "Good evening" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
};
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "good" | "warn" | "bad" }) {
  const color = tone === "good" ? "text-good" : tone === "warn" ? "text-warn" : tone === "bad" ? "text-bad" : "";
  return (
    <div className="card !p-3">
      <div className="muted text-xs">{label}</div>
      <div className={`text-xl font-semibold ${color}`}>{value}</div>
      {sub && <div className="muted text-xs">{sub}</div>}
    </div>
  );
}

function vs(b: Baseline, higherIsBetter: boolean): "good" | "warn" | undefined {
  if (b.now === null || b.avg28 === null) return undefined;
  const better = higherIsBetter ? b.now >= b.avg28 : b.now <= b.avg28;
  return better ? "good" : Math.abs(b.now - b.avg28) / b.avg28 > 0.08 ? "warn" : undefined;
}

function Segments({ segments }: { segments: RunnaSegment[] }) {
  return (
    <ul className="mt-2 space-y-1 text-sm">
      {segments.map((s, i) => (
        <li key={i} className="flex justify-between gap-3">
          <span>{s.reps ? `${s.reps} × ` : ""}{s.km !== undefined ? (s.km < 1 ? `${Math.round(s.km * 1000)} m` : `${s.km} km`) : s.minutes ? `${s.minutes} min` : s.label}</span>
          <span className={s.pace ? "font-medium" : "muted"}>
            {s.pace ? `${s.pace}/km${s.paceMin ? ` (${s.paceMin}–${s.paceMax})` : ""}` : "easy"}
            {s.rest ? <span className="muted"> · {s.rest.replace(" walking rest", " walk")}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Meals({ plan }: { plan: DayPlan | null }) {
  if (!plan) return <p className="muted mt-2 text-sm">Meal ideas aren't available right now. Open the Food tab to plan your day.</p>;
  return (
    <ul className="mt-3 space-y-2.5 text-sm">
      {plan.rows.map((r) => {
        const eaten = r.logged.length > 0;
        const pick = r.options[0];
        return (
          <li key={r.key}>
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="muted">{r.label} · {r.when}</span>
              <span className="muted shrink-0 tabular-nums">{r.carbsG} g C · {r.proteinG} g P</span>
            </div>
            <div className={`font-medium ${eaten ? "muted" : ""}`}>{eaten ? `✓ ${r.logged.map((m) => m.title).join(", ")}` : pick ? pick.title : "Something from your usual meals"}</div>
          </li>
        );
      })}
      {plan.duringRun && <li className="muted text-xs">During the run: {plan.duringRun}</li>}
    </ul>
  );
}

export default async function Today() {
  const [t, game, days, plan, running] = await Promise.all([getToday(), getGame().catch(() => null), getDayReviews().catch(() => null), getDayPlan().catch(() => null), getRunning().catch(() => null)]);
  const replies = days ? await repliesFor([days.today.date, days.yesterday.date]) : {};
  const r = t.readiness;
  return (
    <div className="space-y-3 pb-6">
      <header className="flex items-start justify-between">
        <div>
          <p className="eyebrow">{fmtDate(t.date)} · Week {t.planWeek} of 26</p>
          <div className="muted mt-2 flex items-center gap-2 text-[15px] font-semibold"><img className="brand-mark" src="/icons/claudio-192.png" alt="" aria-hidden />Claudio PT</div>
          <h1 className="greeting mt-1">{greeting()}, GT</h1>
        </div>
        <Link href="/settings" aria-label="Settings" className="mb-1 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--card)] muted">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
          </svg>
        </Link>
      </header>

      <nav className="chips" aria-label="Quick questions">
        <Link className="chip" href="/nutrition">What should I eat now?</Link>
        <Link className="chip" href="/running">How did my last run go?</Link>
        <Link className="chip" href="/strength">What's my gym session?</Link>
        <Link className="chip" href="/lifestyle">How's my recovery?</Link>
      </nav>

      {running?.prediction && <PredictionCard p={running.prediction} />}

      {game && (() => { const run = game.rings.find((x) => x.key === "run")!; return <Hero km={run.value} plannedKm={run.max} races={t.races} />; })()}
      <QuickActions />

      {game && (
        <>
          <LevelCard g={game} />
          <Streaks streaks={game.streaks} />
        </>
      )}

      {t.briefing && <div className="card border-l-4 !border-l-accent whitespace-pre-line text-[15px]">{t.briefing.text}</div>}

      {t.flags.some((f) => f.code !== "short-sleep") && (
        <div className="card space-y-2">
          {t.flags.filter((f) => f.code !== "short-sleep").map((f) => (
            <p key={f.code} className={`text-sm ${f.level === "warn" ? "text-warn" : f.level === "stop" ? "text-bad" : "muted"}`}>
              {f.level === "info" ? "ℹ︎" : "⚠︎"} {f.text}
            </p>
          ))}
          {t.flags.some((f) => f.level !== "info") && (
            <Link href={`/coach?tab=today&q=${encodeURIComponent("My recovery is flagged today. What should I change?")}`} className="text-accent text-sm font-medium">Talk it through →</Link>
          )}
        </div>
      )}

      {days && <DayCard title="Today" review={days.today} replies={replies} emptyText="Nothing recorded yet today. Commentary appears here once your watch syncs a workout." />}
      {days && <DayCard title="Yesterday" review={days.yesterday} replies={replies} emptyText="No workouts yesterday: a rest day." />}

      {r ? (
        <section className="grid grid-cols-2 gap-2">
          <Tile label="Sleep" value={r.sleepH !== null ? `${r.sleepH.toFixed(1)} h` : "–"} sub={r.sleepScore !== null ? `score ${r.sleepScore}` : undefined}
            tone={r.sleepH !== null && r.sleepH < 6 ? "warn" : undefined} />
          <Tile label="HRV" value={r.hrv.now !== null ? `${r.hrv.now} ms` : "–"} sub={`baseline ${r.hrvBaselineLow ?? "?"}–${r.hrvBaselineHigh ?? "?"} · 7d ${r.hrv.avg7 ?? "–"}`} tone={vs(r.hrv, true)} />
          <Tile label="Resting HR" value={r.rhr.now !== null ? `${r.rhr.now}` : "–"} sub={`28-day avg ${r.rhr.avg28 ?? "–"}`} tone={vs(r.rhr, false)} />
          <Tile label="Body Battery" value={r.bodyBatteryWake !== null ? `${r.bodyBatteryWake}` : "–"} sub="at wake" />
          <p className="muted col-span-2 text-xs">
            Readiness {r.readinessScore ?? "–"}{r.recoveryTimeH !== null ? ` · recovery ${Math.round(r.recoveryTimeH)} h` : ""}
            {r.acwr !== null ? ` · load ratio ${r.acwr}` : ""}{r.vo2max !== null ? ` · VO2 max ${r.vo2max}` : ""}
          </p>
        </section>
      ) : (
        <div className="card muted text-sm">No Garmin data for today yet. It syncs hourly once your watch has synced.</div>
      )}

      <section className="card">
        <div className="muted text-xs uppercase tracking-wide">Run</div>
        {t.runs.length ? t.runs.map((run) => (
          <div key={run.title} className="mt-1">
            <div className="flex items-baseline justify-between">
              <h2 className="text-lg font-semibold">{run.title}</h2>
              {run.completed && <span className="text-good text-sm">Done</span>}
            </div>
            {run.completed && run.actual ? (
              <p className="text-sm">{(run.actual as { distanceKm?: number }).distanceKm} km in {(run.actual as { time?: string }).time} at {(run.actual as { avgPace?: string }).avgPace}/km</p>
            ) : null}
            <Segments segments={run.segments as RunnaSegment[]} />
            {run.easyPaceLimit && <p className="muted mt-2 text-xs">Easy means no faster than {run.easyPaceLimit}/km.</p>}
          </div>
        )) : <p className="mt-1">Rest from running today.</p>}
      </section>

      <section className="card">
        <div className="muted text-xs uppercase tracking-wide">Gym</div>
        {t.strength.length ? t.strength.map((s) => (
          <div key={s.title} className="mt-1">
            <h2 className="text-lg font-semibold">{s.title}</h2>
            {s.description && <p className="muted mt-1 line-clamp-6 whitespace-pre-line text-sm">{s.description.split("📋 Plan:").pop()!.trim()}</p>}
          </div>
        )) : <p className="mt-1">No gym session planned.</p>}
      </section>

      <section className="card">
        <div className="flex items-baseline justify-between">
          <div className="muted text-xs uppercase tracking-wide">Food · {t.nutrition.label}</div>
        </div>
        <p className="mt-1 text-lg font-semibold">{t.nutrition.carbsG[0]}{t.nutrition.carbsG[1] !== t.nutrition.carbsG[0] ? `–${t.nutrition.carbsG[1]}` : ""} g carbs · {t.nutrition.proteinG.join("–")} g protein</p>
        <Meals plan={plan} />
        <Link href="/nutrition" className="text-accent mt-3 inline-block text-sm font-medium">More options and log a meal →</Link>
      </section>

      {(t.otherEvents.length > 0 || r?.steps !== null) && (
        <section className="card text-sm space-y-1">
          {t.otherEvents.map((e) => (
            <p key={e.title}><span className="muted">{e.calendar === "travel" ? "Travel" : e.start ? fmtTime(e.start) : "Today"}</span> · {e.title}</p>
          ))}
          {r?.steps != null && <p className="muted">{r.steps.toLocaleString("en-GB")} steps so far{r.steps < 10000 ? ": a walk at lunch helps recovery" : ""}.</p>}
        </section>
      )}

      {game && <BadgeCase badges={game.badges} />}

      <p className="muted text-center text-xs">
        Garmin synced {t.garminSyncedAt ? new Date(t.garminSyncedAt).toLocaleString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }) : "never"}
      </p>
    </div>
  );
}
