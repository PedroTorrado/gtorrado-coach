import { desc } from "drizzle-orm";
import { db, schema } from "@/db";
import { ActionButton, PushToggle } from "@/components/actions";
import { lastSync } from "@/lib/garmin";
import { hasRefreshToken } from "@/lib/google";
import { aiEnabled } from "@/lib/ai/flag";
import { monthCost } from "@/lib/ai/llm";
import { getSetting } from "@/lib/settings";
import { calendarStatus } from "@/lib/strength-calendar";

export const dynamic = "force-dynamic";

const when = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "never";

export default async function Settings() {
  const [cost, google, calSynced, garmin, jobs, strengthCal] = await Promise.all([
    monthCost(),
    hasRefreshToken(),
    getSetting("calendar_synced_at"),
    lastSync().catch(() => ({ lastSyncUtc: null, lastError: "Garmin tables not found in the database" })),
    db().select().from(schema.jobRuns).orderBy(desc(schema.jobRuns.createdAt)).limit(5),
    calendarStatus(),
  ]);
  return (
    <div className="space-y-3 pb-6">
      <h1 className="large-title">Settings</h1>

      <section className="card space-y-2">
        <h2 className="font-semibold">Morning briefing</h2>
        <PushToggle />
        <ActionButton url="/api/briefing" label="Send today's briefing now" done="Sent" />
      </section>

      <section className="card space-y-1">
        <h2 className="font-semibold">Claude cost this month</h2>
        {!aiEnabled() && <p className="muted text-sm">Claude is off, so this costs nothing. The briefing is written from your numbers by fixed rules.</p>}
        <p className="text-2xl font-semibold">${cost.total.toFixed(2)} <span className="muted text-sm font-normal">on track for ${cost.projected.toFixed(2)}</span></p>
        {cost.byPurpose.map((p) => <p key={p.purpose} className="muted text-sm">{p.purpose}: ${p.usd.toFixed(3)} · {p.calls} calls</p>)}
        <p className="muted text-xs">Sonnet 5.5 for chat ($2 / $10 per million tokens in / out), Haiku 5.5 for background jobs ($0.10 / $0.50).</p>
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">Data</h2>
        <p className="text-sm">Garmin: last sync {when(garmin.lastSyncUtc)}{garmin.lastError ? <span className="text-bad"> · {garmin.lastError}</span> : null}</p>
        <p className="text-sm">Google Calendar: {google ? `connected, synced ${when(calSynced)}` : <a className="text-accent" href="/api/auth/login">not connected: sign in again</a>}</p>
        <ActionButton url="/api/calendar/sync" label="Sync calendars now" done="Synced" />
        <p className="text-sm">Strength sessions on Google Calendar: {!strengthCal.allowed
          ? <a className="text-accent" href="/api/auth/login">not allowed yet: sign in again and tick &quot;see, edit, create and delete events&quot;</a>
          : strengthCal.last ? (strengthCal.last.ok ? `last updated ${when(strengthCal.last.at)}` : <span className="text-bad">failed {when(strengthCal.last.at)}: {strengthCal.last.message}</span>) : "not run yet"}</p>
        {strengthCal.allowed && <ActionButton url="/api/strength-calendar/sync" label="Put my strength plan on Google Calendar now" done="Done" />}
        <ActionButton url="/api/knowledge/reload" label="Reload knowledge docs" done="Loaded" />
      </section>

      {jobs.length > 0 && (
        <section className="card space-y-1">
          <h2 className="font-semibold">Recent jobs</h2>
          {jobs.map((j) => <p key={j.id} className="muted text-xs">{when(j.createdAt.toISOString())} · {j.job} · {j.ok ? "ok" : `failed: ${j.detail}`}</p>)}
        </section>
      )}

      <form action="/api/auth/logout" method="post">
        <button className="muted text-sm">Sign out</button>
      </form>
    </div>
  );
}
