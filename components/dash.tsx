import { raceTime } from "@/lib/predict";
/** Dashboard building blocks: stat tiles, coach notes, progress bar and small SVG charts (server-rendered, no library). */
import { aiEnabled } from "@/lib/ai/flag";
import Link from "next/link";
import type { Insight } from "@/lib/insights";
import { repliesFor } from "@/lib/replies";
import { NoteItem, type ReplyView } from "./notes";
import { Fold } from "./fold";

export type Tone = "good" | "warn" | "bad" | undefined;
const toneClass = (t: Tone) => (t === "good" ? "text-good" : t === "warn" ? "text-warn" : t === "bad" ? "text-bad" : "");

export function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: Tone }) {
  return (
    <div className="card !p-3 min-w-0">
      <div className="muted text-xs">{label}</div>
      <div className={`text-xl font-semibold tabular-nums ${toneClass(tone)}`}>{value}</div>
      {sub && <div className="muted text-xs">{sub}</div>}
    </div>
  );
}

export function Stats({ children }: { children: React.ReactNode }) {
  return <section className="grid grid-cols-2 gap-2">{children}</section>;
}

/** The section's live comments. Rule-based today; GT can reply to any of them and the coach reconsiders. */
const GROUPS = [
  { key: "last", label: "Last session" },
  { key: "plan", label: "How the plan is going" },
  { key: "next", label: "Coming up" },
] as const;

export async function CoachNotes({ items, tab, updated, date, replies, title = "Coach notes", askLink = true, fold }: {
  items: Insight[]; tab: string; updated?: string | null; date: string;
  replies?: Record<string, ReplyView[]>; title?: string; askLink?: boolean; fold?: string;
}) {
  const r: Record<string, ReplyView[]> = replies ?? await repliesFor([date]);
  const body = (
    <>
      {items.length && items.some((i) => i.group) ? (
        <div className="space-y-4">
          {GROUPS.filter((g) => items.some((i) => i.group === g.key)).map((g) => (
            <div key={g.key} className="space-y-2">
              <div className="eyebrow">{g.label}</div>
              <ul className="space-y-3">
                {items.filter((i) => i.group === g.key).map((i) => <NoteItem key={i.code} note={i} date={date} replies={r[`${date}|${i.code}`] ?? []} />)}
              </ul>
            </div>
          ))}
        </div>
      ) : items.length ? (
        <ul className="space-y-3">
          {items.map((i) => <NoteItem key={i.code} note={i} date={date} replies={r[`${date}|${i.code}`] ?? []} />)}
        </ul>
      ) : <p className="muted text-sm">Nothing to flag yet. Notes appear here as data comes in.</p>}
      {askLink && aiEnabled() && <Link href={`/coach?tab=${tab}`} className="text-accent text-sm font-medium">Ask about this →</Link>}
    </>
  );
  if (fold !== undefined) return <Fold title={title} right={updated ? `updated ${updated}` : undefined} preview={fold}>{body}</Fold>;
  return (
    <section className="card space-y-2">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">{title}</h2>
        {updated && <span className="muted text-xs">updated {updated}</span>}
      </div>
      {body}
    </section>
  );
}

export function Progress({ label, value, max, right, sub }: { label: string; value: number; max: number; right?: string; sub?: string }) {
  const pct = Math.max(0, Math.min(100, max ? (value / max) * 100 : 0));
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm"><span>{label}</span><span className="muted tabular-nums">{right}</span></div>
      <div className="h-2 rounded-full bg-[var(--line)]" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-2 rounded-full bg-accent" style={{ width: `${pct}%` }} />
      </div>
      {sub && <p className="muted text-xs">{sub}</p>}
    </div>
  );
}

export function ChartCard({ title, sub, children, legend }: { title: string; sub?: string; children: React.ReactNode; legend?: { label: string; kind: "fill" | "ghost" | "line" | "band" }[] }) {
  return (
    <section className="card space-y-2">
      <div>
        <h2 className="font-semibold">{title}</h2>
        {sub && <p className="muted text-xs">{sub}</p>}
      </div>
      {legend && (
        <div className="muted flex flex-wrap gap-3 text-xs">
          {legend.map((l) => (
            <span key={l.label} className="flex items-center gap-1">
              <span className={
                l.kind === "fill" ? "h-2.5 w-2.5 rounded-sm bg-accent"
                : l.kind === "ghost" ? "h-2.5 w-2.5 rounded-sm border border-dashed border-[var(--muted)]"
                : l.kind === "band" ? "h-2.5 w-3 rounded-sm bg-good/20"
                : "h-0.5 w-3 bg-[var(--muted)]"} aria-hidden />
              {l.label}
            </span>
          ))}
        </div>
      )}
      {children}
    </section>
  );
}

const W = 340;
const H = 140;
const PAD = { l: 30, r: 6, t: 8, b: 20 };

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}

/**
 * Bars (done) with an optional dashed outline behind each (planned), plus an optional horizontal target line.
 * Labels show every few bars so they never collide.
 */
export function BarChart({ data, unit, target, targetLabel, highlightLast = true }: {
  data: { label: string; value: number | null; plan?: number | null; tip?: string }[];
  unit: string; target?: number; targetLabel?: string; highlightLast?: boolean;
}) {
  const max = niceMax(Math.max(1, target ?? 0, ...data.map((d) => Math.max(d.value ?? 0, d.plan ?? 0))));
  const iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b;
  const slot = iw / Math.max(1, data.length);
  const bw = Math.max(4, Math.min(22, slot - 4));
  const y = (v: number) => PAD.t + ih - (v / max) * ih;
  const every = Math.ceil(data.length / 6);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Bar chart in ${unit}`}>
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(max * f)} y2={y(max * f)} stroke="var(--line)" strokeWidth={1} />
          <text x={PAD.l - 4} y={y(max * f) + 3} textAnchor="end" fontSize={9} fill="var(--muted)">{Math.round(max * f)}</text>
        </g>
      ))}
      {data.map((d, i) => {
        const x = PAD.l + i * slot + (slot - bw) / 2;
        const last = highlightLast && i === data.length - 1;
        return (
          <g key={i}>
            <title>{d.tip ?? `${d.label}: ${d.value ?? "–"} ${unit}${d.plan != null ? ` of ${d.plan} planned` : ""}`}</title>
            <rect x={PAD.l + i * slot} y={PAD.t} width={slot} height={ih} fill="transparent" />
            {d.plan != null && d.plan > 0 && (
              <rect x={x} y={y(d.plan)} width={bw} height={Math.max(0, y(0) - y(d.plan))} rx={3} fill="none" stroke="var(--muted)" strokeDasharray="3 2" strokeWidth={1} />
            )}
            {d.value != null && d.value > 0 && (
              <rect x={x + 1.5} y={y(d.value)} width={bw - 3} height={Math.max(0, y(0) - y(d.value))} rx={3}
                fill="var(--color-accent)" opacity={last ? 1 : 0.75} />
            )}
            {i % every === (data.length - 1) % every && (
              <text x={x + bw / 2} y={H - 6} textAnchor="middle" fontSize={9} fill="var(--muted)">{d.label}</text>
            )}
          </g>
        );
      })}
      {target != null && (
        <g>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(target)} y2={y(target)} stroke="var(--color-good)" strokeDasharray="4 3" strokeWidth={1.5} />
          {targetLabel && <text x={W - PAD.r} y={y(target) - 3} textAnchor="end" fontSize={9} fill="var(--muted)">{targetLabel}</text>}
        </g>
      )}
    </svg>
  );
}

/** One series as a 2px line with dots, optional shaded band (e.g. HRV baseline), optional dashed reference line. */
export function LineChart({ data, unit, band, refLine, refLabel, invert = false, decimals = 0 }: {
  data: { label: string; value: number | null }[];
  unit: string; band?: [number, number]; refLine?: number; refLabel?: string; invert?: boolean; decimals?: number;
}) {
  const vals = data.map((d) => d.value).filter((v): v is number => v !== null);
  if (vals.length < 2) return <p className="muted text-sm">Not enough data yet.</p>;
  const extra = [...(band ?? []), ...(refLine != null ? [refLine] : [])];
  let lo = Math.min(...vals, ...extra), hi = Math.max(...vals, ...extra);
  const pad = (hi - lo) * 0.12 || 1;
  lo -= pad; hi += pad;
  const iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b;
  const x = (i: number) => PAD.l + (data.length === 1 ? iw / 2 : (i / (data.length - 1)) * iw);
  // invert: lower is better (pace in seconds, resting HR) and is drawn higher up.
  const y = (v: number) => (invert ? PAD.t + ((v - lo) / (hi - lo)) * ih : PAD.t + ih - ((v - lo) / (hi - lo)) * ih);
  const pts = data.map((d, i) => (d.value === null ? null : [x(i), y(d.value)] as const));
  const path = pts.reduce((acc, p, i) => (p ? `${acc}${acc && pts[i - 1] ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}` : acc), "");
  const every = Math.ceil(data.length / 6);
  const fmt = (v: number) => (unit === "/km" ? secToPace(v) : v.toFixed(decimals));
  const ticks = [lo + pad, (lo + hi) / 2, hi - pad];
  const lastI = pts.map((p, i) => (p ? i : -1)).filter((i) => i >= 0).pop()!;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Line chart in ${unit}`}>
      {band && <rect x={PAD.l} width={iw} y={Math.min(y(band[0]), y(band[1]))} height={Math.abs(y(band[1]) - y(band[0]))} fill="var(--color-good)" opacity={0.12} />}
      {ticks.map((v, i) => (
        <g key={i}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={1} />
          <text x={PAD.l - 4} y={y(v) + 3} textAnchor="end" fontSize={9} fill="var(--muted)">{fmt(v)}</text>
        </g>
      ))}
      {refLine != null && (
        <g>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(refLine)} y2={y(refLine)} stroke="var(--color-good)" strokeDasharray="4 3" strokeWidth={1.5} />
          {refLabel && <text x={W - PAD.r} y={y(refLine) - 3} textAnchor="end" fontSize={9} fill="var(--muted)">{refLabel}</text>}
        </g>
      )}
      <path d={path} fill="none" stroke="var(--color-accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {pts.map((p, i) => p && (
        <g key={i}>
          <title>{`${data[i].label}: ${fmt(data[i].value!)}${unit === "/km" ? "/km" : ` ${unit}`}`}</title>
          <circle cx={p[0]} cy={p[1]} r={8} fill="transparent" />
          <circle cx={p[0]} cy={p[1]} r={i === lastI ? 4 : 2.5} fill="var(--color-accent)" stroke="var(--card)" strokeWidth={i === lastI ? 2 : 1} />
        </g>
      ))}
      {data.map((d, i) => i % every === (data.length - 1) % every && (
        <text key={i} x={x(i)} y={H - 6} textAnchor={i === data.length - 1 ? "end" : i === 0 ? "start" : "middle"} fontSize={9} fill="var(--muted)">{d.label}</text>
      ))}
    </svg>
  );
}

export function secToPace(s: number): string {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.round(s - m * 60)).padStart(2, "0")}`;
}

export const clock = (s: number) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;
export const perKm = (s: number, km = 42.195) => { const p = Math.floor(s / km); return `${Math.floor(p / 60)}:${String(p % 60).padStart(2, "0")}/km`; };
export const hmsClock = (s: number) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(Math.round(s % 60)).padStart(2, "0")}`;
/** Marathon estimate: now and after the plan as ranges on one time scale, with the goal marked. */
export function PredictionCard({ p, compact = false, deep = false, endurance, children }: { p: import("@/lib/predict").Prediction; compact?: boolean; deep?: boolean; endurance?: { longestKm: number; weeklyKm: number }; children?: React.ReactNode }) {
  if (compact) {
    const Col = ({ label, t, accent }: { label: string; t: number; accent?: boolean }) => (
      <div className="rounded-2xl bg-[var(--fill)] px-2 py-2.5 text-center">
        <div className="muted text-[11px]">{label}</div>
        <div className={`mt-0.5 text-xl font-semibold tabular-nums ${accent ? "text-accent" : ""}`}>{clock(t)}</div>
        <div className="muted text-[11px] tabular-nums">{perKm(t)}</div>
      </div>
    );
    const min = Math.min(p.end[0], p.goal) - 600, max = Math.max(p.now[1], p.end[1]) + 300;
    const x = (s: number) => `${((s - min) / (max - min)) * 100}%`;
    const band = (r: [number, number], cls: string) => <div className={`absolute top-0 h-full rounded-full ${cls}`} style={{ left: x(r[0]), width: `calc(${x(r[1])} - ${x(r[0])})` }} />;
    return (
      <details className="card group">
        <summary className="block cursor-pointer list-none space-y-3">
          <div className="flex items-baseline justify-between">
            <h2>Marathon estimate</h2>
            <span className="muted text-lg leading-none transition-transform group-open:rotate-90" aria-hidden>›</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Col label="Now" t={p.nowMid} />
            <Col label="After the plan" t={p.endMid} accent />
            <Col label="Goal" t={p.goal} />
          </div>
          <p className="muted text-xs">
            {p.endMid <= p.goal ? `On track for sub-${clock(p.goal)}.` : p.end[0] <= p.goal ? `Sub-${clock(p.goal)} is within reach.` : `Sub-${clock(p.goal)} is a stretch on current form.`}
            {p.checkpoint && !p.checkpoint.result ? ` Cascais checkpoint: ${hmsClock(p.checkpoint.target)}.` : ""}
          </p>
        </summary>
        <div className="mt-4 space-y-3">
          <div className="space-y-1.5">
            <div className="relative h-2.5 rounded-full bg-[var(--track)]">
              {band(p.now, "bg-[var(--muted)] opacity-50")}
              {band(p.end, "bg-accent")}
              <div className="absolute -top-1 h-4.5 w-0.5 rounded bg-[var(--ink)]" style={{ left: x(p.goal) }} />
            </div>
            <div className="muted relative h-4 text-[11px] tabular-nums">
              <span className="absolute left-0">{clock(min)}</span>
              <span className="absolute -translate-x-1/2 font-medium text-[var(--ink)]" style={{ left: x(p.goal) }}>{clock(p.goal)}</span>
              <span className="absolute right-0">{clock(max)}</span>
            </div>
          </div>
          <p className="text-sm leading-relaxed">
            Now: {clock(p.now[0])}-{clock(p.now[1])}. After the plan: {clock(p.end[0])}-{clock(p.end[1])}.{" "}
            {p.endMid <= p.goal ? "Keep doing the plan and the goal is there." : "Consistency and the long runs are what pull the range under the goal."}
          </p>
          {p.checkpoint && !p.checkpoint.result && (
            <p className="text-sm leading-relaxed">Cascais on 7 Feb: <b className="tabular-nums">{hmsClock(p.checkpoint.target)}</b> ({perKm(p.checkpoint.target, 21.0975)}) or faster keeps sub-{clock(p.goal)} on track.</p>
          )}
          <Link href="/running" className="text-accent inline-block text-sm font-medium">Full breakdown in Running →</Link>
        </div>
      </details>
    );
  }
  const min = Math.min(p.end[0], p.goal) - 600, max = Math.max(p.now[1], p.end[1]) + 300;
  const x = (s: number) => `${((s - min) / (max - min)) * 100}%`;
  const band = (r: [number, number], cls: string) => <div className={`absolute top-0 h-full rounded-full ${cls}`} style={{ left: x(r[0]), width: `calc(${x(r[1])} - ${x(r[0])})` }} />;
  return (
    <section className="card space-y-4">
      <div className="flex items-baseline justify-between">
        <h2>{deep ? "London forecast" : "Marathon estimate"}</h2>
        <span className="muted text-xs">goal {clock(p.goal)} · {perKm(p.goal)}</span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {deep ? (
          <div className="rounded-2xl bg-[var(--fill)] p-3">
            <div className="muted text-xs">Fitness-equivalent (VDOT)</div>
            <div className="mt-0.5 text-3xl font-semibold tabular-nums">≈ {clock(raceTime(p.fitnessToday))}</div>
            <div className="muted text-xs tabular-nums">endurance still building: {clock(p.nowMid)}</div>
          </div>
        ) : (
          <div className="rounded-2xl bg-[var(--fill)] p-3">
            <div className="muted text-xs">If you raced it now</div>
            <div className="mt-0.5 text-3xl font-semibold tabular-nums">{clock(p.nowMid)}</div>
            <div className="muted text-xs tabular-nums">{perKm(p.nowMid)} · {clock(p.now[0])}-{clock(p.now[1])}</div>
          </div>
        )}
        <div className="rounded-2xl bg-[var(--fill)] p-3">
          <div className="muted text-xs">London, after the plan</div>
          <div className="text-accent mt-0.5 text-3xl font-semibold tabular-nums">{clock(p.endMid)}</div>
          <div className="muted text-xs tabular-nums">{perKm(p.endMid)} · {clock(p.end[0])}-{clock(p.end[1])}</div>
        </div>
      </div>
      <div className="space-y-1.5">
        <div className="relative h-2.5 rounded-full bg-[var(--track)]">
          {band(p.now, "bg-[var(--muted)] opacity-50")}
          {band(p.end, "bg-accent")}
          <div className="absolute -top-1 h-4.5 w-0.5 rounded bg-[var(--ink)]" style={{ left: x(p.goal) }} title="goal" />
        </div>
        <div className="muted relative h-4 text-[11px] tabular-nums">
          <span className="absolute left-0">{clock(min)}</span>
          <span className="absolute -translate-x-1/2 font-medium text-[var(--ink)]" style={{ left: x(p.goal) }}>{clock(p.goal)}</span>
          <span className="absolute right-0">{clock(max)}</span>
        </div>
      </div>
      {deep && (() => {
        const gap = Math.round((p.nowMid - raceTime(p.fitnessToday)) / 60);
        return gap > 0 ? <p className="text-sm leading-relaxed">The {gap}-minute gap is endurance{endurance ? `: longest run ${endurance.longestKm} km in 6 weeks, about ${endurance.weeklyKm} km a week` : ""}. It closes as the long runs pass 30 km and the weeks get bigger.</p> : null;
      })()}
      <p className="text-sm leading-relaxed">
        {p.endMid <= p.goal
          ? `Sub-${clock(p.goal)} is on track if you keep doing the plan.`
          : p.end[0] <= p.goal
            ? `Sub-${clock(p.goal)} is within reach but not banked yet. Completing the big weeks, and sleeping enough to absorb them, is what tips it.`
            : `Sub-${clock(p.goal)} is a stretch on current form. Consistency is the biggest lever: every completed week moves the range down.`}
      </p>
      {p.checkpoint && !deep && (
        <div className="rounded-2xl bg-[var(--fill)] p-3 text-sm leading-relaxed">
          <div className="muted text-xs">Checkpoint · {p.checkpoint.name}, {new Date(`${p.checkpoint.date}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</div>
          {p.checkpoint.result
            ? <div className="mt-0.5">You ran <b className="tabular-nums">{hmsClock(p.checkpoint.result)}</b> ({perKm(p.checkpoint.result, 21.0975)}) against a target of {hmsClock(p.checkpoint.target)}: {p.checkpoint.result <= p.checkpoint.target ? `on track for sub-${clock(p.goal)}. Start London at goal pace.` : `behind it. Start London a little slower and decide on the day.`}</div>
            : <div className="mt-0.5"><b className="tabular-nums">{hmsClock(p.checkpoint.target)}</b> ({perKm(p.checkpoint.target, 21.0975)}) or faster means sub-{clock(p.goal)} is on track. That's the race that decides your London pace.</div>}
        </div>
      )}
      {!deep && <details className="group">
        <summary className="muted cursor-pointer list-none text-xs">How this is worked out <span className="inline-block transition-transform group-open:rotate-90">›</span></summary>
        <div className="muted mt-2 space-y-2 text-xs leading-relaxed">
          <div><b>Now</b>: {p.basis.slice(0, 3).join("; ")}. Short long runs and lower weekly volume add time over 42 km.</div>
          <div><b>After the plan</b>:</div>
          <ul className="list-disc space-y-1 pl-4">{p.endBasis.map((b) => <li key={b}>{b}.</li>)}</ul>
          <div>Fitness is in Jack Daniels' VDOT units and turns into race times with his formulas. Reps count as race pace for a distance about 6 times the rep.</div>
        </div>
      </details>}
      {children}
    </section>
  );
}
