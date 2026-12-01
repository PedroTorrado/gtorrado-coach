/** Today, v2 (U0/U4): next action, Recovery row (Life folded in), Tomorrow strip, trips. Every figure comes from metrics. */
import Link from "next/link";
import type { Metrics } from "@/lib/metrics";
import type { NextAction } from "@/lib/today/next-action";
import type { TodayData } from "@/lib/today";
import { range } from "@/lib/nutrition";
import { shortDate, weekdayShort } from "@/lib/weeks";

type Tone = "good" | "warn" | "bad" | "plain";
const TONE: Record<Tone, string> = { good: "text-good", warn: "text-warn", bad: "text-bad", plain: "" };
const ARROW = { up: "↑", down: "↓", flat: "→" } as const;

export function NextActionCard({ a }: { a: NextAction }) {
  return (
    <section className="card space-y-2">
      <div className="eyebrow !text-[11px]">{a.eyebrow}</div>
      <h2 className="text-[21px] leading-snug" style={{ fontFamily: "var(--serif)" }}>{a.title}</h2>
      <ul className="space-y-1.5 text-sm">{a.lines.map((l) => <li key={l}>{l}</li>)}</ul>
      {a.link && <Link href={a.link.href} className="text-accent inline-block pt-1 text-sm font-medium">{a.link.label} ›</Link>}
    </section>
  );
}

type Cell = { label: string; value: string; sub: string; tone: Tone; arrow: keyof typeof ARROW | null };

/** U0: sleep (7-night average vs target), HRV and resting HR vs the 60-day baseline, steps. Numbers, arrows, colour; no graphs. */
export function recoveryCells(m: Metrics): Cell[] {
  const cells: Cell[] = [];
  const s = m.sleep;
  if (s.avg7H != null) {
    const gap = s.avg7H - s.targetH;
    cells.push({ label: "Sleep", value: `${s.avg7H.toFixed(1)} h`, sub: `7-night avg · target ${s.targetH} h`, arrow: gap >= 0 ? "up" : "down",
      tone: gap >= -0.2 ? "good" : gap >= -1 ? "warn" : "bad" });
  }
  const base = (label: string, b: Metrics["hrv"], unit: string, higherIsBetter: boolean): Cell | null => {
    if (b.avg7 == null) return null;
    const delta = b.delta ?? 0, swc = b.swc ?? 0;
    const worse = higherIsBetter ? delta < -swc : delta > swc;
    const better = higherIsBetter ? delta > swc : delta < -swc;
    return { label, value: `${Math.round(b.avg7)}${unit}`, sub: b.baseline != null ? `7-day avg · normal ${Math.round(b.baseline)}` : "7-day avg",
      arrow: b.trend, tone: worse ? (b.daysOff >= 3 ? "bad" : "warn") : better || !worse ? "good" : "plain" };
  };
  const hrv = base("HRV", m.hrv, " ms", true), rhr = base("Resting HR", m.rhr, "", false);
  if (hrv) cells.push(hrv);
  if (rhr) cells.push(rhr);
  if (m.steps.avg7 != null) cells.push({ label: "Steps", value: `${(m.steps.avg7 / 1000).toFixed(1)}k`, sub: "a day, last 7 days", arrow: m.steps.trend, tone: "plain" });
  return cells;
}

export function RecoveryRow({ m, briefing }: { m: Metrics; briefing: string }) {
  const cells = recoveryCells(m);
  return (
    <details className="card group !py-3">
      <summary className="cursor-pointer list-none">
        <div className="flex items-center justify-between">
          <span className="eyebrow !text-[11px]">Recovery</span>
          <span className="muted text-lg leading-none transition-transform group-open:rotate-90" aria-hidden>›</span>
        </div>
        {cells.length ? (
          <div className="mt-2 grid grid-cols-4 gap-2">
            {cells.map((c) => (
              <div key={c.label} className="min-w-0">
                <div className="muted truncate text-[11px]">{c.label}</div>
                <div className={`text-[17px] font-semibold tabular-nums ${TONE[c.tone]}`}>{c.value}{c.arrow && <span className="ml-0.5 text-xs" aria-label={c.arrow}>{ARROW[c.arrow]}</span>}</div>
              </div>
            ))}
          </div>
        ) : <p className="mt-1 text-sm">No recovery data yet.</p>}
      </summary>
      <ul className="muted mt-3 space-y-1 text-xs">{cells.map((c) => <li key={c.label}><span className="font-medium">{c.label}:</span> {c.sub}</li>)}</ul>
      <p className="mt-3 whitespace-pre-line text-sm leading-relaxed">{briefing}</p>
      <p className="muted mt-2 text-xs">Green: at or better than your normal. Amber: a little off. Red: off for 3+ days, so go easier.</p>
    </details>
  );
}

export function TomorrowStrip({ t }: { t: TodayData["tomorrow"] }) {
  const run = t.runs.map((r) => `${r.title}${r.distanceKm && !r.title.includes("km") ? ` · ${r.distanceKm} km` : ""}`).join(" + ") || "Rest from running";
  return (
    <section className="card !py-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="eyebrow !text-[11px]">Tomorrow · {weekdayShort(t.date)}</span>
        <span className="muted text-xs tabular-nums">{t.dayLabel} · {range(t.carbs)} g carbs</span>
      </div>
      <p className="mt-1 text-sm font-medium">{run}{t.gym ? <span className="muted font-normal"> · gym: {t.gym}</span> : null}</p>
    </section>
  );
}

export function TripCards({ trips, today }: { trips: TodayData["trips"]; today: string }) {
  if (!trips.length) return null;
  return (
    <>
      {trips.map((x) => {
        const days = Math.round((Date.parse(x.startDate) - Date.parse(today)) / 864e5);
        return (
          <section key={x.startDate + x.title} className="card !py-3 text-sm">
            <div className="eyebrow !text-[11px]">Travel · {days <= 0 ? "now" : days === 1 ? "tomorrow" : `in ${days} days`}</div>
            <p className="mt-1 font-medium">{x.title}</p>
            <p className="muted text-xs">{weekdayShort(x.startDate)} {shortDate(x.startDate)}{x.endDate !== x.startDate ? ` to ${shortDate(x.endDate)}` : ""}. Pack run kit and keep bedtime regular around the journey.</p>
          </section>
        );
      })}
    </>
  );
}

/** A collapsed section (week, last session): depth one tap away. */
export function Fold({ title, sub, children, open }: { title: string; sub?: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details className="card group !py-3" open={open}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
        <span className="font-semibold">{title}{sub && <span className="muted ml-2 text-xs font-normal">{sub}</span>}</span>
        <span className="muted text-lg leading-none transition-transform group-open:rotate-90" aria-hidden>›</span>
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}
