import { PredictionCard } from "@/components/dash";
import { after } from "next/server";
import { syncStrengthCalendarIfDue } from "@/lib/strength-calendar";
import { getRunning } from "@/lib/dash/running";
import Link from "next/link";
import { getGame } from "@/lib/game";
import { getDayReviews } from "@/lib/review";
import { getToday } from "@/lib/today";
import { todayCall } from "@/lib/today-call";
import { plainBriefing } from "@/lib/briefing-plain";
import { BriefingRow, LastSessionCard, PlanCard, TodayCallCard, WeekCard } from "@/components/today-slim";

export const dynamic = "force-dynamic";
// Room for the Google Calendar sync that runs after the page is sent.
export const maxDuration = 120;

const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
const greeting = () => {
  const h = Number(new Date().toLocaleString("en-GB", { hour: "numeric", hour12: false, timeZone: "Europe/London" }));
  return h < 5 ? "Good evening" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
};

export default async function Today() {
  const [t, game, days, running] = await Promise.all([getToday(), getGame().catch(() => null), getDayReviews().catch(() => null), getRunning().catch(() => null)]);
  after(() => syncStrengthCalendarIfDue());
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

      <TodayCallCard c={todayCall(t)} />
      <BriefingRow t={t} text={t.briefing?.text ?? plainBriefing(t)} />
      <PlanCard t={t} supplements={days?.today.supplements ?? []} />
      {days && <LastSessionCard days={days} />}
      {running?.prediction && <PredictionCard p={running.prediction} compact />}
      {game && <WeekCard g={game} races={t.races} />}

      <p className="muted text-center text-xs">
        Garmin synced {t.garminSyncedAt ? new Date(t.garminSyncedAt).toLocaleString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }) : "never"}
      </p>
    </div>
  );
}
