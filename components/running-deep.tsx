/** Running deep dive: what the London forecast is built on, what moves it, the Cascais half, and training paces. */
import type { Prediction } from "@/lib/predict";
import { clock, hmsClock, perKm } from "./dash";

const pace = (s: number) => { const p = Math.round(s); return `${Math.floor(p / 60)}:${String(p % 60).padStart(2, "0")}`; };
const mins = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}` : `${Math.round(s)} s`);
const shortDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function FitnessCard({ p, inline = false }: { p: Prediction; inline?: boolean }) {
  const need = p.needVdot - 1, day = p.fitnessToday + p.gain;
  const lo = Math.floor(Math.min(p.fitnessToday, need) - 1), hi = Math.ceil(Math.max(day, need) + 1);
  const x = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;
  const gap = need - day;
  return (
    <details className={inline ? "group border-t border-[var(--line)] pt-3" : "card group"}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
        <span>
          <span className={`block ${inline ? "text-sm font-medium" : "font-semibold"}`}>What it&apos;s built on</span>
          <span className="muted block text-xs tabular-nums">Fitness {p.fitnessToday.toFixed(1)} today, {(p.fitnessToday + p.gain).toFixed(1)} on race day, {(p.needVdot - 1).toFixed(1)} needed</span>
        </span>
        <span className="muted text-lg leading-none transition-transform group-open:rotate-90" aria-hidden>›</span>
      </summary>
      <div className="mt-4 space-y-4">
      <p className="muted text-xs">Fitness in VDOT, the race-fitness score from Jack Daniels&apos; running formulas.</p>
      <ul className="space-y-2.5">
        {p.evidence.map((e) => (
          <li key={e.label} className="space-y-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0">{e.label.replace(/: fitness.*$/, "")}</span>
              <span className="shrink-0 font-semibold tabular-nums">{e.vdot.toFixed(1)}</span>
            </div>
            <div className="h-1.5 rounded-full bg-[var(--track)]"><div className="h-full rounded-full bg-[var(--muted)] opacity-60" style={{ width: `${Math.round((e.weight ?? 0) * 100)}%` }} /></div>
            <div className="muted text-[11px]">counts {Math.round((e.weight ?? 0) * 100)}%</div>
          </li>
        ))}
      </ul>
      <div className="space-y-2 rounded-2xl bg-[var(--fill)] p-3">
        <div className="relative h-2.5 rounded-full bg-[var(--track)]">
          <div className="bg-accent absolute top-0 h-full rounded-full" style={{ left: x(p.fitnessToday), width: `calc(${x(day)} - ${x(p.fitnessToday)})` }} />
          <div className="absolute -top-1 h-4.5 w-0.5 rounded bg-[var(--ink)]" style={{ left: x(need) }} />
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div><div className="muted text-[11px]">Today</div><div className="font-semibold tabular-nums">{p.fitnessToday.toFixed(1)}</div></div>
          <div><div className="muted text-[11px]">Race day</div><div className="text-accent font-semibold tabular-nums">{day.toFixed(1)}</div></div>
          <div><div className="muted text-[11px]">Sub-{clock(p.goal)} needs</div><div className="font-semibold tabular-nums">{need.toFixed(1)}</div></div>
        </div>
        <p className="muted text-xs leading-relaxed">
          The plan should add about {p.gain.toFixed(1)} by April. {gap <= 0 ? `That's ${(-gap).toFixed(1)} more than sub-${clock(p.goal)} needs.` : `That leaves ${gap.toFixed(1)} to find.`} Long runs to 32 km+ decide how much of it holds over 42 km.
        </p>
      </div>
      </div>
    </details>
  );
}

export function LeversCard({ p, updated }: { p: Prediction; updated: string | null }) {
  const tag = (l: Prediction["levers"][number]) =>
    l.kind === "risk" && l.secs >= 20 ? { text: `${mins(l.secs)} at stake`, cls: "text-accent" }
    : l.kind === "gain" && l.secs >= 20 ? { text: `up to ${mins(l.secs)} off`, cls: "text-warn" }
    : { text: "on track", cls: "text-good" };
  return (
    <section className="card space-y-3">
      <div>
        <h2>What moves it</h2>
        <p className="muted mt-0.5 text-xs">{updated ? `Updated after your last run: ${updated}.` : "Updated after every run."}</p>
      </div>
      <ul className="space-y-3">
        {p.levers.map((l) => { const t = tag(l); return (
          <li key={l.key} className="space-y-0.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium">{l.label}</span>
              <span className={`shrink-0 text-xs font-medium tabular-nums ${t.cls}`}>{t.text}</span>
            </div>
            <div className="muted text-xs">{l.value}</div>
            <div className="text-xs leading-relaxed">{l.how}</div>
          </li>
        ); })}
      </ul>
      <p className="muted text-xs leading-relaxed">&quot;Up to&quot; is time still on the table if that lever were at its best. &quot;At stake&quot; is time the forecast already counts on.</p>
    </section>
  );
}

export function CascaisCard({ p, daysToGo }: { p: Prediction; daysToGo: number | null }) {
  const c = p.checkpoint;
  if (!c) return null;
  const half = 21.0975;
  const on = c.onDayMid <= c.target;
  return (
    <section className="card space-y-3">
      <div className="flex items-baseline justify-between">
        <h2>{c.name}</h2>
        <span className="muted text-xs">B race · {shortDay(c.date)}{daysToGo !== null ? ` · ${daysToGo} days` : ""}</span>
      </div>
      {c.result ? (
        <p className="text-sm">You ran <b className="tabular-nums">{hmsClock(c.result)}</b> ({perKm(c.result, half)}) against a target of {hmsClock(c.target)}.</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            {[["Now", c.now, false], ["On the day", c.onDayMid, true], ["Target", c.target, false]].map(([label, t, accent]) => (
              <div key={label as string} className="rounded-2xl bg-[var(--fill)] px-2 py-2.5 text-center">
                <div className="muted text-[11px]">{label as string}</div>
                <div className={`mt-0.5 text-lg font-semibold tabular-nums ${accent ? "text-accent" : ""}`}>{hmsClock(t as number)}</div>
                <div className="muted text-[11px] tabular-nums">{perKm(t as number, half)}</div>
              </div>
            ))}
          </div>
          <p className="text-sm leading-relaxed">
            {on ? `On course: the forecast for the day (${hmsClock(c.onDay[0])}-${hmsClock(c.onDay[1])}) is at or under the target.`
              : c.onDay[0] <= c.target ? `The forecast for the day is ${hmsClock(c.onDay[0])}-${hmsClock(c.onDay[1])}, so the target is within reach.`
              : `The forecast for the day is ${hmsClock(c.onDay[0])}-${hmsClock(c.onDay[1])}, about ${mins(c.onDayMid - c.target)} behind the target.`}{" "}
            Run {hmsClock(c.target)} or faster and sub-{clock(p.goal)} in London is on track. Treat it as a hard effort inside the plan, not a taper.
          </p>
        </>
      )}
    </section>
  );
}

export function PacesCard({ p }: { p: Prediction }) {
  return (
    <section className="card space-y-3">
      <div>
        <h2>Your paces today</h2>
        <p className="muted mt-0.5 text-xs">From today&apos;s fitness ({p.fitnessToday.toFixed(1)}). Runna&apos;s targets come first; use these as a sense check.</p>
      </div>
      <ul className="divide-y divide-[var(--line)]">
        {p.paces.map((z) => (
          <li key={z.key} className="flex items-baseline justify-between py-2 text-sm">
            <span>{z.label}</span>
            <span className="font-medium tabular-nums">{pace(z.range[0])}-{pace(z.range[1])}/km</span>
          </li>
        ))}
        <li className="flex items-baseline justify-between py-2 text-sm">
          <span>London goal pace</span>
          <span className="text-accent font-medium tabular-nums">{perKm(p.goal)}</span>
        </li>
      </ul>
    </section>
  );
}
