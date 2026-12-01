"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { supplementsFor } from "@/lib/food/season-food";

/** Tick boxes for the day's supplements. Saves on each tap; works for today and yesterday. */
export function SupplementChecklist({ date, taken }: { date: string; taken: string[] }) {
  const router = useRouter();
  const [on, setOn] = useState(new Set(taken));
  const [err, setErr] = useState("");
  // N9: vitamin D only October to March.
  const SUPPLEMENTS = supplementsFor(date);

  async function toggle(key: string) {
    const next = new Set(on);
    const value = !next.has(key);
    if (value) next.add(key); else next.delete(key);
    setOn(next); setErr("");
    const r = await fetch("/api/supplements", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ date, item: key, taken: value }) }).catch(() => null);
    if (!r?.ok) { setOn(new Set(on)); setErr("Couldn't save. Check your connection and tap again."); return; }
    router.refresh();
  }

  // U4: one tap for the morning habit.
  async function allTaken() {
    const missing = SUPPLEMENTS.filter((s) => !on.has(s.key));
    const before = new Set(on);
    setOn(new Set(SUPPLEMENTS.map((s) => s.key))); setErr("");
    const rs = await Promise.all(missing.map((s) => fetch("/api/supplements", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ date, item: s.key, taken: true }) }).catch(() => null)));
    if (rs.some((r) => !r?.ok)) { setOn(before); setErr("Couldn't save. Check your connection and tap again."); return; }
    router.refresh();
  }

  const done = SUPPLEMENTS.every((s) => on.has(s.key));
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="eyebrow !text-[11px]">Supplements</span>
        {!done && <button type="button" onClick={allTaken} className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-white">All taken</button>}
      </div>
      <div className={`grid gap-2 ${SUPPLEMENTS.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
        {SUPPLEMENTS.map((s) => {
          const checked = on.has(s.key);
          return (
            <button key={s.key} type="button" role="checkbox" aria-checked={checked} onClick={() => toggle(s.key)}
              className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-xs font-medium transition-colors ${checked ? "border-good bg-good/10" : "line"}`}>
              <span className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-sm ${checked ? "border-good bg-good text-white" : "border-[var(--muted)]"}`} aria-hidden>{checked ? "✓" : ""}</span>
              {s.label}
            </button>
          );
        })}
      </div>
      {done && <p className="text-good text-xs">All {SUPPLEMENTS.length === 3 ? "three" : "two"} taken.</p>}
      {err && <p className="text-bad text-xs">{err}</p>}
    </div>
  );
}
