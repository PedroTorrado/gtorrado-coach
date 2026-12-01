"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { DayMode } from "@/lib/strength-plan";

const NEXT: Record<DayMode, DayMode> = { off: "gym", gym: "home", home: "off" };
const LABEL: Record<DayMode, string> = { gym: "Gym", home: "Home", off: "–" };

export type CalendarState = "on" | "connect" | "error" | "create";

const CalIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" />
  </svg>
);

/** Tap a day to cycle Off → Gym → Home. Saves straight away, re-plans the week and updates Google Calendar. */
export function WeekPicker({ weeks, today, calendar = "connect" }: { weeks: { start: string; label: string; modes: Record<string, DayMode> }[]; today: string; calendar?: CalendarState }) {
  const router = useRouter();
  const [state, setState] = useState(weeks);
  const [busy, setBusy] = useState(false);
  async function tap(wi: number, date: string) {
    const w = state[wi];
    const modes = { ...w.modes, [date]: NEXT[w.modes[date] ?? "off"] };
    setState(state.map((x, i) => (i === wi ? { ...x, modes } : x)));
    setBusy(true);
    await fetch("/api/strength-week", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ week: w.start, modes }) }).catch(() => null);
    setBusy(false);
    router.refresh();
  }
  return (
    <section className="card space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">My week</h2>
        <Link href="/strength/calendar" className="text-accent text-sm font-medium">All weeks to London ›</Link>
      </div>
      <p className="muted -mt-1 text-xs">{busy ? "Re-planning…" : "Tap a day: Gym, Home or off"}</p>
      {state.map((w, wi) => (
        <div key={w.start} className="space-y-1.5">
          <div className="muted text-xs">{w.label} · {Object.values(w.modes).filter((m) => m === "gym").length} gym, {Object.values(w.modes).filter((m) => m === "home").length} home</div>
          <div className="grid grid-cols-7 gap-1.5">
            {Object.keys(w.modes).sort().map((d) => {
              const m = w.modes[d], past = d < today;
              return (
                <button key={d} type="button" disabled={past} onClick={() => tap(wi, d)} aria-label={`${d}: ${m}`}
                  className={`flex flex-col items-center rounded-2xl border py-1.5 text-xs disabled:opacity-40 ${m === "gym" ? "border-accent bg-accent text-white" : m === "home" ? "border-accent text-accent" : "line muted"}`}>
                  <span className="text-[10px] opacity-80">{new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "narrow", timeZone: "UTC" })}{d === today ? "•" : ""}</span>
                  <span className="font-semibold tabular-nums">{Number(d.slice(8))}</span>
                  <span className="text-[10px]">{LABEL[m]}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {calendar === "create" ? (
        <div className="line flex items-start gap-2 border-t pt-2.5 text-xs">
          <span className="text-accent mt-px"><CalIcon /></span>
          <span className="muted">One step left: in Google Calendar on a computer, create a calendar called <span className="font-medium text-[var(--ink)]">Strength Training</span>. Your sessions move there on their own.</span>
        </div>
      ) : calendar === "on" ? (
        <div className="line flex items-start gap-2 border-t pt-2.5 text-xs">
          <span className="text-accent mt-px"><CalIcon /></span>
          <span className="muted">On your &quot;Strength Training&quot; Google calendar: planned days as all-day events, moved to the time you trained once it&apos;s logged.</span>
        </div>
      ) : (
        <a href="/api/auth/login" className="line flex items-center gap-2 border-t pt-2.5 text-xs">
          <span className="text-accent"><CalIcon /></span>
          <span className="text-accent font-medium">{calendar === "error" ? "Reconnect Google Calendar" : "Add my week to Google Calendar"}</span>
          <span className="muted ml-auto">›</span>
        </a>
      )}
    </section>
  );
}
