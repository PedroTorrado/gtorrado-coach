"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { DayMode } from "@/lib/strength-plan";

const NEXT: Record<DayMode, DayMode> = { off: "gym", gym: "home", home: "off" };
const LABEL: Record<DayMode, string> = { gym: "Gym", home: "Home", off: "–" };

/** Tap a day to cycle Off → Gym → Home. Saves straight away and re-plans the week. */
export function WeekPicker({ weeks, today }: { weeks: { start: string; label: string; modes: Record<string, DayMode> }[]; today: string }) {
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
        <span className="muted text-xs">{busy ? "Re-planning…" : "Tap a day: Gym, Home or off"}</span>
      </div>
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
    </section>
  );
}
