import { BarChart, ChartCard, CoachNotes, LineChart, Stat, Stats } from "@/components/dash";
import { getLife, SLEEP_TARGET_H } from "@/lib/dash/life";
import { lastSyncLabel } from "@/lib/dash/updated";
import { BadgeCase, StreakChip } from "@/components/game";
import { getGame } from "@/lib/game";
import { shortDate } from "@/lib/weeks";

export const dynamic = "force-dynamic";

const fmt = (v: number | null, d = 0) => (v === null ? "–" : v.toFixed(d));

export default async function Life() {
  const [d, updated, game] = await Promise.all([getLife(), lastSyncLabel(), getGame().catch(() => null)]);
  return (
    <div className="space-y-3 pb-6">
      <header>
        <h1 className="text-2xl font-semibold">Life</h1>
        <p className="muted text-sm">Sleep, recovery and everything around training</p>
      </header>
      {game && <StreakChip s={game.streaks.find((x) => x.key === "sleep")!} />}

      <CoachNotes date={d.today} items={d.notes} tab="lifestyle" updated={updated} />

      <Stats>
        <Stat label="Sleep" value={`${fmt(d.s7.sleep, 1)} h`} sub={`7-day avg · 4 wk ${fmt(d.s28.sleep, 1)}`}
          tone={d.s7.sleep === null ? undefined : d.s7.sleep >= 7 ? "good" : "warn"} />
        <Stat label="HRV" value={`${fmt(d.s7.hrv)} ms`} sub={`7-day avg · 4 wk ${fmt(d.s28.hrv)}`}
          tone={d.s7.hrv !== null && d.hrvBand && d.s7.hrv < d.hrvBand[0] ? "warn" : undefined} />
        <Stat label="Resting HR" value={fmt(d.s7.rhr)} sub={`7-day avg · 4 wk ${fmt(d.s28.rhr)}`}
          tone={d.s7.rhr !== null && d.s28.rhr !== null && d.s7.rhr - d.s28.rhr >= 2 ? "warn" : undefined} />
        <Stat label="Steps" value={d.s7.steps !== null ? Math.round(d.s7.steps).toLocaleString("en-GB") : "–"} sub="a day, last 7 days" />
      </Stats>

      <ChartCard title="Sleep" sub="Hours per night, last 4 weeks" legend={[{ label: "Sleep", kind: "fill" }, { label: `${SLEEP_TARGET_H} h target`, kind: "line" }]}>
        <BarChart unit="h" target={SLEEP_TARGET_H} data={d.sleep.map((p) => ({ label: p.label, value: p.value, tip: `${p.label}: ${fmt(p.value, 1)} h` }))} />
      </ChartCard>

      <ChartCard title="HRV" sub="Overnight average, ms" legend={d.hrvBand ? [{ label: "HRV", kind: "fill" }, { label: `Normal range ${d.hrvBand[0]}-${d.hrvBand[1]}`, kind: "band" }] : undefined}>
        <LineChart unit="ms" band={d.hrvBand ?? undefined} data={d.hrv} />
      </ChartCard>

      <ChartCard title="Resting heart rate" sub="bpm (higher on the chart is lower, which is better)">
        <LineChart unit="bpm" invert data={d.rhr} />
      </ChartCard>

      {d.trips.length > 0 && (
        <section className="card space-y-1">
          <h2 className="font-semibold">Coming up</h2>
          {d.trips.map((t) => <p key={t.startDate + t.title} className="text-sm">{t.title} <span className="muted">· {shortDate(t.startDate)}{t.endDate !== t.startDate ? `-${shortDate(t.endDate)}` : ""}</span></p>)}
        </section>
      )}
      {game && <BadgeCase badges={game.badges.filter((b) => ["sleeper", "stacked"].includes(b.key))} />}
    </div>
  );
}
