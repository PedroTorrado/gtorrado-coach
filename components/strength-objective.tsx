"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MuscleStatus, Phase } from "@/lib/muscles";
import type { Objective } from "@/lib/strength-objective";

const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });

/** The top of Strength: GT's objective in their words, the block they're in, and how the coach will get there. */
export function ObjectiveCard({ objective, phase }: { objective: Objective; phase: Phase }) {
  const router = useRouter();
  const [edit, setEdit] = useState(false);
  const [goal, setGoal] = useState(objective.goal);
  const [details, setDetails] = useState(objective.details);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const r = await fetch("/api/strength-objective", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ goal, details }) }).catch(() => null);
    setBusy(false);
    if (r?.ok) { setEdit(false); router.refresh(); }
  }
  return (
    <section className="card space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <div className="eyebrow">Your objective</div>
        {!edit && <button type="button" onClick={() => setEdit(true)} className="text-accent text-xs font-medium">Edit</button>}
      </div>
      {edit ? (
        <div className="space-y-2">
          <label className="sr-only" htmlFor="obj-goal">Main goal</label>
          <textarea id="obj-goal" value={goal} onChange={(e) => setGoal(e.target.value)} rows={2} className="w-full rounded-xl border line p-2.5 text-sm" />
          <label className="sr-only" htmlFor="obj-details">Also, and rules</label>
          <textarea id="obj-details" value={details} onChange={(e) => setDetails(e.target.value)} rows={4} className="w-full rounded-xl border line p-2.5 text-sm" />
          <div className="flex gap-2">
            <button type="button" onClick={save} disabled={busy || goal.trim().length < 3} className="bg-accent rounded-full px-4 py-1.5 text-sm font-medium text-white disabled:opacity-40">{busy ? "Saving…" : "Save"}</button>
            <button type="button" onClick={() => { setEdit(false); setGoal(objective.goal); setDetails(objective.details); }} className="muted px-2 text-sm">Cancel</button>
          </div>
        </div>
      ) : (
        <>
          <p className="text-[19px] leading-snug" style={{ fontFamily: "var(--serif)" }}>{objective.goal}</p>
          {objective.details && (
            <details className="group">
              <summary className="muted flex cursor-pointer list-none items-center gap-1 text-xs">Details: upper body, bench, rules <span className="transition-transform group-open:rotate-90" aria-hidden>›</span></summary>
              <div className="mt-1.5 space-y-0.5">{objective.details.split("\n").filter(Boolean).map((l) => <p key={l} className="muted text-sm">{l}</p>)}</div>
            </details>
          )}
        </>
      )}
      <div className="space-y-1.5 rounded-2xl bg-[var(--fill)] p-3">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="font-medium">To London Marathon · 25 Apr</span>
          <span className="muted shrink-0 text-xs tabular-nums">week {phase.season.week} of {phase.season.weeks}</span>
        </div>
        <div className="flex h-1.5 gap-1">
          {/* Three blocks: base to Cascais, race-specific, taper. The fill shows how far through the season. */}
          {[[1, 15], [2, 7], [3, 4]].map(([b, w]) => {
            const from = b === 1 ? 0 : b === 2 ? 15 : 22, done = Math.min(w, Math.max(0, phase.season.week - from));
            return <div key={b} className="h-full overflow-hidden rounded-full bg-[var(--line)]" style={{ flex: w }}><div className="bg-accent h-full rounded-full" style={{ width: `${(done / w) * 100}%` }} /></div>;
          })}
        </div>
        <div className="muted flex justify-between text-[11px]"><span>Base</span><span>Cascais ↑ race-specific</span><span>Taper</span></div>
        <p className="pt-1 text-sm"><span className="font-medium">Block {phase.season.block} of 3: {phase.name}</span><span className="muted">, week {phase.week} of {phase.weeks}, to {phase.untilLabel}.</span></p>
        <p className="text-sm leading-relaxed">{phase.focus}</p>
      </div>
      {phase.principles.length > 0 && (
        <details className="group">
          <summary className="text-accent flex cursor-pointer list-none items-center gap-1 text-sm font-medium">How I'm coaching this block <span className="transition-transform group-open:rotate-90" aria-hidden>›</span></summary>
          <ul className="mt-2 space-y-2.5">
            {phase.principles.map((p) => (
              <li key={p.title} className="text-sm leading-relaxed"><span className="font-medium">{p.title}. </span><span className="muted">{p.text}</span></li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

const STATE = {
  recovering: { label: "Recovering", cls: "text-warn" },
  low: { label: "Needs work", cls: "text-accent" },
  ok: { label: "On target", cls: "text-good" },
  high: { label: "Plenty", cls: "text-[#4a7fd9]" },
} as const;

/** Each muscle group's last 7 days against the week's target, and when it was last trained. Tap one to learn why it matters. */
export function MuscleMap({ muscles }: { muscles: MuscleStatus[] }) {
  const legs = muscles.filter((m) => m.legs), upper = muscles.filter((m) => !m.legs);
  const low = muscles.filter((m) => m.state === "low").length;
  const Row = ({ m }: { m: MuscleStatus }) => {
    const max = Math.max(m.target[1], m.sets, 1);
    return (
      <li>
        <details className="group">
          <summary className="flex cursor-pointer list-none flex-col gap-1 py-2">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium">{m.label}</span>
              <span className={`shrink-0 text-xs font-medium ${STATE[m.state].cls}`}>{STATE[m.state].label}</span>
            </div>
            <div className="relative h-1.5 rounded-full bg-[var(--fill)]">
              <div className="absolute inset-y-0 rounded-full bg-[var(--line)]" style={{ left: `${(m.target[0] / max) * 100}%`, width: `${((m.target[1] - m.target[0]) / max) * 100}%` }} />
              <div className={`absolute inset-y-0 left-0 rounded-full ${m.state === "ok" ? "bg-good" : m.state === "recovering" ? "bg-warn" : m.state === "high" ? "bg-[#4a7fd9]" : "bg-accent"}`} style={{ width: `${Math.min(100, (m.sets / max) * 100)}%`, opacity: 0.85 }} />
            </div>
            <div className="muted flex justify-between gap-3 text-[11px] tabular-nums">
              <span>{m.sets} sets · target {m.target[0]}-{m.target[1]}</span>
              <span>{m.last ? `last ${short(m.last)}` : "not yet"}</span>
            </div>
          </summary>
          <div className="mb-2 space-y-1 rounded-xl bg-[var(--fill)] p-2.5 text-xs leading-relaxed">
            <p>{m.note}</p>
            <p className="muted"><span className="font-medium">Why it matters: </span>{m.why}</p>
          </div>
        </details>
      </li>
    );
  };
  return (
    <section className="card space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">Muscles, last 7 days</h2>
        <span className="muted text-xs">{low ? `${low} need work` : "All on track"}</span>
      </div>
      <p className="muted text-xs leading-relaxed">I plan each session from this: what you've trained, how much, and what's still recovering. A set counts fully for the main muscle and half for helpers. Tap a muscle to learn why it matters.</p>
      <div className="eyebrow pt-1">Running muscles</div>
      <ul className="divide-y divide-[var(--line)]">{legs.map((m) => <Row key={m.key} m={m} />)}</ul>
      <div className="eyebrow pt-2">Upper body and core</div>
      <ul className="divide-y divide-[var(--line)]">{upper.map((m) => <Row key={m.key} m={m} />)}</ul>
    </section>
  );
}
