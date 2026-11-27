"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

/** Counts up to a number on first view, Revolut-style. Shows the final value straight away with Reduce Motion. */
export function CountUp({ to, decimals = 0, ms = 900 }: { to: number; decimals?: number; ms?: number }) {
  const [v, setV] = useState(to);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return; started.current = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0; const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setV(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    setV(0); raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return <>{v.toLocaleString("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</>;
}

export function Hero({ km, plannedKm, races }: { km: number; plannedKm: number; races: { name: string; short?: string; daysToGo: number }[] }) {
  const pct = plannedKm > 0 ? Math.min(100, Math.round((km / plannedKm) * 100)) : 0;
  return (
    <section className="hero">
      <div className="text-sm font-medium hero-sub">This week</div>
      <div className="mt-1 flex items-baseline gap-1.5">
        <span className="text-[52px] font-semibold leading-none tracking-tight tabular-nums"><CountUp to={km} decimals={1} /></span>
        <span className="text-xl font-medium hero-sub">km</span>
      </div>
      <div className="mt-1 text-sm hero-sub">of {plannedKm} km planned · {pct}%</div>
      <div className="hero-track mt-3 h-1.5 overflow-hidden rounded-full"><div className="hero-bar h-full rounded-full" style={{ width: `${pct}%` }} /></div>
      <div className="mt-4 flex flex-wrap gap-2">
        {races.map((r) => (
          <span key={r.name} className="hero-pill rounded-full px-3 py-1 text-xs font-medium backdrop-blur">
            <span className="tabular-nums font-semibold"><CountUp to={r.daysToGo} /></span> days to {r.short ?? r.name}
          </span>
        ))}
      </div>
    </section>
  );
}

const ACTIONS = [
  { href: "/nutrition", label: "Log meal", color: "#ff9500", icon: "M7 3v8a2 2 0 0 0 2 2v8M11 3v6M3 3v6a4 4 0 0 0 4 4m10 8V3c-2 0-4 3-4 7h4" },
  { href: "/strength", label: "Gym week", color: "#af52de", icon: "M6 7v10M3 9v6m15-8v10m3-8v6M6 12h12" },
  { href: "/running", label: "Next run", color: "#d97757", icon: "M13 4a2 2 0 1 0 0-.01M7 21l3-6 3 2v4m-6-9 3-3 4 1 3 3 3 1" },
  { href: "/lifestyle", label: "Recovery", color: "#34c759", icon: "M20 12a8 8 0 1 1-8-8 6 6 0 0 0 8 8Z" },
];

/** Round, colour-coded shortcuts under the hero, like Revolut's action row. */
export function QuickActions() {
  return (
    <nav className="grid grid-cols-4 gap-2" aria-label="Quick actions">
      {ACTIONS.map((a) => (
        <Link key={a.label} href={a.href} className="flex flex-col items-center gap-1.5 text-xs font-medium">
          <span className="quick-icon" style={{ ["--c" as string]: a.color }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={a.icon} /></svg>
          </span>
          {a.label}
        </Link>
      ))}
    </nav>
  );
}
