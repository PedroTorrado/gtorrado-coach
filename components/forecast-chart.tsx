/**
 * C8: the one chart in the app. Predicted London time by plan week, with the three targets as reference lines
 * and the two checkpoint races. Server component: plain SVG, colours from the design tokens.
 */
import { planWeek } from "@/lib/dates";
import { CHECKPOINTS, type ForecastPoint } from "@/lib/forecast-series";
import { hm } from "@/lib/targets";

export function ForecastChart({ points, tiers, nowWeek }: { points: ForecastPoint[]; tiers: { key: string; label: string; secs: number }[]; nowWeek: number }) {
  const W = 340, H = 170, L = 34, R = 8, T = 10, B = 22;
  const ys = [...points.map((p) => p.mid), ...tiers.map((t) => t.secs)];
  const lo = Math.min(...ys) - 180, hi = Math.max(...ys) + 180;
  const x = (w: number) => L + ((w - 1) / 25) * (W - L - R);
  // Faster (smaller) times at the top.
  const y = (s: number) => T + ((s - lo) / (hi - lo)) * (H - T - B);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(p.week).toFixed(1)},${y(p.mid).toFixed(1)}`).join(" ");
  const last = points[points.length - 1];
  const label = last ? `London forecast ${hm(last.mid)} in week ${last.week}${points.length > 1 ? `, from ${hm(points[0].mid)} in week ${points[0].week}` : ""}. Targets: ${tiers.map((t) => `${t.label.toLowerCase()} ${hm(t.secs)}`).join(", ")}.` : "No forecast yet.";
  return (
    <figure className="space-y-1">
      <h2 className="font-semibold">London forecast by week</h2>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={label}>
        {tiers.map((t) => (
          <g key={t.key}>
            <line x1={L} x2={W - R} y1={y(t.secs)} y2={y(t.secs)} stroke={t.key === "goal" ? "var(--color-accent)" : "var(--muted)"} strokeWidth={t.key === "goal" ? 1.2 : 0.8} strokeDasharray="3 3" opacity={t.key === "goal" ? 0.9 : 0.6} />
            <text x={L - 4} y={y(t.secs) + 3} textAnchor="end" fontSize="9" fill="var(--muted)" className="tabular-nums">{hm(t.secs)}</text>
          </g>
        ))}
        {CHECKPOINTS.map((c) => {
          const w = planWeek(c.date);
          return (
            <g key={c.name}>
              <line x1={x(w)} x2={x(w)} y1={T} y2={H - B} stroke="var(--line)" strokeWidth={1} />
              <text x={x(w) + 3} y={T + 8} fontSize="9" fill="var(--muted)">{c.name}</text>
            </g>
          );
        })}
        <line x1={x(nowWeek)} x2={x(nowWeek)} y1={H - B} y2={H - B + 4} stroke="var(--ink)" />
        {points.length > 1 && <path d={path} fill="none" stroke="var(--ink)" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" />}
        {points.map((p) => <circle key={p.week} cx={x(p.week)} cy={y(p.mid)} r={p === last ? 3.5 : 2.2} fill={p === last ? "var(--color-accent)" : "var(--ink)"} />)}
        {[1, 6, 10, 15, 20, 26].map((w) => <text key={w} x={x(w)} y={H - 6} fontSize="9" textAnchor={w === 26 ? "end" : "middle"} fill="var(--muted)" className="tabular-nums">{w === 26 ? "London" : `wk ${w}`}</text>)}
      </svg>
      <figcaption className="muted text-xs">Forecast after the plan, by week. Dashed lines: 3:00 minimum, 2:50 goal, 2:45 stretch.</figcaption>
    </figure>
  );
}

/** C10: easy / moderate / hard by time this week, as one segmented bar against the 75-85% easy band. */
export function IntensityBar({ easy, moderate, hard, band }: { easy: number; moderate: number; hard: number; band: [number, number] }) {
  const tot = easy + moderate + hard;
  if (!tot) return null;
  const pct = (v: number) => Math.round((v / tot) * 100);
  const e = pct(easy);
  const ok = e >= band[0] * 100 && e <= band[1] * 100;
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">Intensity this week</span>
        <span className={`tabular-nums text-xs ${ok ? "text-good" : "text-warn"}`}>{e}% easy · target {band[0] * 100}-{band[1] * 100}%</span>
      </div>
      <div className="relative flex h-3 overflow-hidden rounded-full bg-[var(--track)]" role="img" aria-label={`${e}% easy, ${pct(moderate)}% moderate, ${pct(hard)}% hard by time`}>
        <div className="bg-good h-full" style={{ width: `${e}%` }} />
        <div className="bg-warn h-full" style={{ width: `${pct(moderate)}%` }} />
        <div className="bg-bad h-full" style={{ width: `${pct(hard)}%` }} />
        <div className="absolute top-0 h-full border-x-2 border-[var(--ink)] opacity-40" style={{ left: `${band[0] * 100}%`, width: `${(band[1] - band[0]) * 100}%` }} aria-hidden />
      </div>
      <div className="muted flex gap-3 text-[11px] tabular-nums">
        <span>Easy {Math.round(easy)} min</span><span>Moderate {Math.round(moderate)} min</span><span>Hard {Math.round(hard)} min</span>
      </div>
      <p className="muted text-[11px]">Garmin zones for runs without a backpack; backpack commutes count by your check-in effort.</p>
    </div>
  );
}
