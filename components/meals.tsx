"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { EatNow } from "@/lib/eat-now";
import { MEAL_SLOTS, slotLabel, type Meal, type MealSlot } from "@/lib/meals-list";

const MODE_ICON: Record<EatNow["mode"], string> = { recovery: "🔋", "pre-run": "🏃", meal: "🍽️", late: "🌙" };

/** The big button. Asks the server at tap time, because the answer depends on the clock and what's logged. */
export function EatNowButton({ onPick }: { onPick?: (slot: MealSlot, idea: string) => void }) {
  const [s, setS] = useState<EatNow | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function ask() {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/eat-now", { cache: "no-store" });
      if (!r.ok) throw new Error();
      setS(await r.json());
    } catch { setErr("Couldn't get a suggestion. Check your connection and try again."); }
    finally { setBusy(false); }
  }

  return (
    <section className="card space-y-3">
      <button type="button" onClick={ask} disabled={busy}
        className="w-full rounded-xl bg-accent px-4 py-3 text-base font-semibold text-white disabled:opacity-60">
        {busy ? "Thinking…" : s ? "Ask again" : "What should I eat now?"}
      </button>
      {err && <p className="text-bad text-sm">{err}</p>}
      {s && (
        <div className="space-y-2" aria-live="polite">
          <p className="font-semibold"><span aria-hidden>{MODE_ICON[s.mode]} </span>{s.headline}</p>
          {s.why.length > 0 && <ul className="muted space-y-1 text-sm">{s.why.map((w) => <li key={w}>{w}</li>)}</ul>}
          <ul className="space-y-1.5">
            {s.ideas.map((i) => (
              <li key={i} className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg)] px-3 py-2 text-sm">
                <span className="min-w-0 flex-1">{i}</span>
                {onPick && <button type="button" onClick={() => onPick(s.slot, i)} className="shrink-0 text-accent text-xs font-medium">Log this</button>}
              </li>
            ))}
          </ul>
          <p className="muted text-xs">All nut-free. Still check labels on bars, gels and anything new.</p>
        </div>
      )}
    </section>
  );
}

/** Log a meal: pick the meal, say what it was, add details and rough grams if you know them. */
type MealLogProps = { date: string; meals: Meal[]; carbsTarget: [number, number]; proteinTarget: [number, number] };

export function MealLog({ date, meals, carbsTarget, proteinTarget, prefill }: MealLogProps & { prefill?: { slot: MealSlot; title: string } | null }) {
  const router = useRouter();
  const logged = new Set(meals.map((m) => m.slot));
  const [slot, setSlot] = useState<MealSlot>(prefill?.slot ?? MEAL_SLOTS.find((s) => !logged.has(s.key) && s.key !== "snack")?.key ?? "snack");
  const [title, setTitle] = useState(prefill?.title ?? "");
  const [details, setDetails] = useState("");
  const [carbs, setCarbs] = useState("");
  const [protein, setProtein] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const carbsSum = meals.reduce((s, m) => s + (m.carbsG ?? 0), 0);
  const proteinSum = meals.reduce((s, m) => s + (m.proteinG ?? 0), 0);
  const anyGrams = meals.some((m) => m.carbsG != null || m.proteinG != null);
  const grams = (v: string) => (v.trim() === "" ? null : Math.max(0, Math.round(Number(v))));

  async function save() {
    if (!title.trim()) { setErr("Add what you ate."); return; }
    setBusy(true); setErr("");
    const r = await fetch("/api/meals", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ date, slot, title, details: details || null, carbsG: grams(carbs), proteinG: grams(protein) }) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) { setErr("Couldn't save. Check your connection and try again."); return; }
    setTitle(""); setDetails(""); setCarbs(""); setProtein("");
    router.refresh();
  }

  async function remove(id: number) {
    const r = await fetch("/api/meals", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, date }) }).catch(() => null);
    if (r?.ok) router.refresh();
  }

  return (
    <section className="card space-y-3" id="log-meal">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">Meals today</h2>
        {anyGrams && <span className="muted text-xs tabular-nums">{carbsSum} / {carbsTarget[0]} g carbs · {proteinSum} / {proteinTarget[0]} g protein</span>}
      </div>

      {meals.length > 0 ? (
        <ul className="space-y-2">
          {meals.map((m) => (
            <li key={m.id} className="flex gap-3 text-sm">
              <span className="w-16 shrink-0 muted text-xs leading-5">{slotLabel(m.slot)}<br />{m.time}</span>
              <span className="min-w-0 flex-1">
                <span className="font-medium">{m.title}</span>
                {m.details && <span className="muted block text-xs">{m.details}</span>}
                {(m.carbsG != null || m.proteinG != null) && (
                  <span className="muted block text-xs tabular-nums">{[m.carbsG != null && `${m.carbsG} g carbs`, m.proteinG != null && `${m.proteinG} g protein`].filter(Boolean).join(" · ")}</span>
                )}
              </span>
              <button type="button" onClick={() => remove(m.id)} className="muted shrink-0 self-start text-xs" aria-label={`Delete ${m.title}`}>Delete</button>
            </li>
          ))}
        </ul>
      ) : <p className="muted text-sm">Nothing logged yet today.</p>}

      <div className="space-y-2 border-t line pt-3">
        <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Which meal">
          {MEAL_SLOTS.map((s) => (
            <button key={s.key} type="button" role="radio" aria-checked={slot === s.key} onClick={() => setSlot(s.key)}
              className={`rounded-lg border px-1 py-2 text-xs font-medium ${slot === s.key ? "border-accent bg-accent/10 text-accent" : "line"}`}>
              {s.label}{logged.has(s.key) && s.key !== "snack" ? " ✓" : ""}
            </button>
          ))}
        </div>
        <label className="sr-only" htmlFor="meal-title">What did you eat?</label>
        <input id="meal-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What did you eat? e.g. Chicken rice bowl"
          className="w-full rounded-lg border line bg-[var(--bg)] p-2 text-sm" />
        <label className="sr-only" htmlFor="meal-details">Details</label>
        <textarea id="meal-details" value={details} onChange={(e) => setDetails(e.target.value)} rows={2} placeholder="Details (optional): portion, where, how you felt…"
          className="w-full rounded-lg border line bg-[var(--bg)] p-2 text-sm" />
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs muted">Carbs, g (optional)
            <input inputMode="numeric" value={carbs} onChange={(e) => setCarbs(e.target.value.replace(/[^0-9]/g, ""))} className="mt-1 w-full rounded-lg border line bg-[var(--bg)] p-2 text-sm text-[var(--ink)]" />
          </label>
          <label className="text-xs muted">Protein, g (optional)
            <input inputMode="numeric" value={protein} onChange={(e) => setProtein(e.target.value.replace(/[^0-9]/g, ""))} className="mt-1 w-full rounded-lg border line bg-[var(--bg)] p-2 text-sm text-[var(--ink)]" />
          </label>
        </div>
        <button type="button" onClick={save} disabled={busy} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? "Saving…" : `Add ${slotLabel(slot).toLowerCase()}`}
        </button>
        {err && <p className="text-bad text-sm">{err}</p>}
      </div>
    </section>
  );
}

/** Button + log together, so "Log this" on a suggestion fills the form. */
export function FoodNow(props: MealLogProps) {
  const [key, setKey] = useState(0);
  const [prefill, setPrefill] = useState<{ slot: MealSlot; title: string } | null>(null);
  return (
    <>
      <EatNowButton onPick={(slot, idea) => {
        setPrefill({ slot, title: idea }); setKey((k) => k + 1);
        setTimeout(() => document.getElementById("meal-title")?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
      }} />
      <MealLog key={key} {...props} prefill={prefill} />
    </>
  );
}
