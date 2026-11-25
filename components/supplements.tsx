"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SUPPLEMENTS } from "@/lib/supplements-list";

/** Tick boxes for the day's supplements. Saves on each tap; works for today and yesterday. */
export function SupplementChecklist({ date, taken }: { date: string; taken: string[] }) {
  const router = useRouter();
  const [on, setOn] = useState(new Set(taken));
  const [err, setErr] = useState("");

  async function toggle(key: string) {
    const next = new Set(on);
    const value = !next.has(key);
    if (value) next.add(key); else next.delete(key);
    setOn(next); setErr("");
    const r = await fetch("/api/supplements", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ date, item: key, taken: value }) }).catch(() => null);
    if (!r?.ok) { setOn(new Set(on)); setErr("Couldn't save. Check your connection and tap again."); return; }
    router.refresh();
  }

  const done = on.size === SUPPLEMENTS.length;
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2">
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
      {done && <p className="text-good text-xs">All three taken. +15 XP</p>}
      {err && <p className="text-bad text-xs">{err}</p>}
    </div>
  );
}
