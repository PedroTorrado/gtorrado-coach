"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { DayPlan, PlanRow } from "@/lib/day-plan";
import type { EatNow } from "@/lib/eat-now";
import { MEAL_SLOTS, nutritionLine, slotLabel, type Meal, type MealSlot, type MenuItem } from "@/lib/meals-list";

const MODE_ICON: Record<EatNow["mode"], string> = { recovery: "🔋", "pre-run": "🏃", meal: "🍽️", late: "🌙" };

/** The big button. Asks the server at tap time, because the answer depends on the clock and what's logged. */
export function EatNowButton({ onPick }: { onPick?: (slot: MealSlot, idea: string, item?: MenuItem) => void }) {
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
      {!s && <p className="muted -mt-1 text-center text-xs">The answer depends on the time and your plan, and comes with the rest of today.</p>}
      {err && <p className="text-bad text-sm">{err}</p>}
      {s && (
        <div className="space-y-2" aria-live="polite">
          <p className="font-semibold"><span aria-hidden>{MODE_ICON[s.mode]} </span>{s.headline}</p>
          {s.why.length > 0 && <ul className="muted space-y-1 text-sm">{s.why.map((w) => <li key={w}>{w}</li>)}</ul>}
          {s.fromMenu.length > 0 && (
            <>
              <p className="muted text-xs font-semibold uppercase tracking-wide">From your menu</p>
              <ul className="space-y-1.5">
                {s.fromMenu.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 rounded-lg bg-accent/10 px-3 py-2 text-sm">
                    <span className="min-w-0 flex-1"><span className="font-medium">{m.title}</span>
                      {nutritionLine(m) && <span className="muted block text-xs tabular-nums">{nutritionLine(m)}</span>}</span>
                    {onPick && <button type="button" onClick={() => onPick(s.slot, m.title, m)} className="shrink-0 text-accent text-xs font-medium">Log this</button>}
                  </li>
                ))}
              </ul>
              <p className="muted text-xs font-semibold uppercase tracking-wide">Other ideas</p>
            </>
          )}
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
      {s && <div className="border-t line pt-3"><h3 className="mb-2 font-semibold">The rest of today</h3><DayPlanCard onPick={onPick} bare /></div>}
    </section>
  );
}

type MealLogProps = { date: string; meals: Meal[]; menu: MenuItem[]; carbsTarget: [number, number]; proteinTarget: [number, number] };
type Prefill = { slot: MealSlot; title: string; item?: MenuItem } | null;

const numIn = "mt-1 w-full rounded-lg border line bg-[var(--bg)] p-2 text-sm text-[var(--ink)]";
const str = (v: number | null | undefined) => (v == null ? "" : String(v));

/** Log a meal: pick the meal, tap a usual one from "My menu" or type it, add details and nutrition if you know them. */
export function MealLog({ date, meals, menu, carbsTarget, proteinTarget, prefill }: MealLogProps & { prefill?: Prefill }) {
  const router = useRouter();
  const logged = new Set(meals.map((m) => m.slot));
  const [slot, setSlot] = useState<MealSlot>(prefill?.slot ?? MEAL_SLOTS.find((s) => !logged.has(s.key) && ["breakfast", "lunch", "dinner"].includes(s.key))?.key ?? "snack");
  const [title, setTitle] = useState(prefill?.item?.title ?? prefill?.title ?? "");
  const [details, setDetails] = useState(prefill?.item?.details ?? "");
  const [carbs, setCarbs] = useState(str(prefill?.item?.carbsG));
  const [protein, setProtein] = useState(str(prefill?.item?.proteinG));
  const [fat, setFat] = useState(str(prefill?.item?.fatG));
  const [kcal, setKcal] = useState(str(prefill?.item?.kcal));
  const [picked, setPicked] = useState<number | null>(prefill?.item?.id ?? null);
  const [save2menu, setSave2menu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const sum = (k: "carbsG" | "proteinG" | "kcal") => meals.reduce((s, m) => s + (m[k] ?? 0), 0);
  const anyGrams = meals.some((m) => m.carbsG != null || m.proteinG != null || m.kcal != null);
  const grams = (v: string) => (v.trim() === "" ? null : Math.max(0, Math.round(Number(v))));
  // This meal's own items first, then the any-time ones (banana and the like).
  const options = [...menu.filter((m) => m.slot === slot), ...menu.filter((m) => m.slot === null)];

  function pick(m: MenuItem) {
    if (picked === m.id) { setPicked(null); setTitle(""); setDetails(""); setCarbs(""); setProtein(""); setFat(""); setKcal(""); return; }
    setPicked(m.id); setTitle(m.title); setDetails(m.details ?? "");
    setCarbs(str(m.carbsG)); setProtein(str(m.proteinG)); setFat(str(m.fatG)); setKcal(str(m.kcal));
  }

  async function save() {
    if (!title.trim()) { setErr("Add what you ate, or tap one from your menu."); return; }
    setBusy(true); setErr("");
    const r = await fetch("/api/meals", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ date, slot, title, details: details || null, carbsG: grams(carbs), proteinG: grams(protein), fatG: grams(fat), kcal: grams(kcal), menuItemId: picked, saveToMenu: !picked && save2menu }) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) { setErr("Couldn't save. Check your connection and try again."); return; }
    setTitle(""); setDetails(""); setCarbs(""); setProtein(""); setFat(""); setKcal(""); setPicked(null); setSave2menu(false);
    router.refresh();
  }

  async function remove(id: number) {
    const r = await fetch("/api/meals", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, date }) }).catch(() => null);
    if (r?.ok) router.refresh();
  }

  async function removeFromMenu(id: number) {
    const r = await fetch("/api/menu", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    if (r?.ok) { if (picked === id) setPicked(null); router.refresh(); }
  }

  return (
    <section className="card space-y-3" id="log-meal">
      <div className="space-y-0.5">
        <h2 className="font-semibold">Meals today</h2>
        {anyGrams && <p className="muted text-xs tabular-nums">{sum("carbsG")} / {carbsTarget[0]} g carbs · {sum("proteinG")} / {proteinTarget[0]} g protein{sum("kcal") ? ` · ${sum("kcal").toLocaleString("en-GB")} kcal` : ""}</p>}
      </div>

      {meals.length > 0 ? (
        <ul className="space-y-2">
          {meals.map((m) => (
            <li key={m.id} className="flex gap-3 text-sm">
              <span className="w-16 shrink-0 muted text-xs leading-5">{slotLabel(m.slot)}<br />{m.time}</span>
              <span className="min-w-0 flex-1">
                <span className="font-medium">{m.title}</span>
                {m.details && <span className="muted block text-xs">{m.details}</span>}
                {nutritionLine(m) && <span className="muted block text-xs tabular-nums">{nutritionLine(m)}</span>}
              </span>
              <button type="button" onClick={() => remove(m.id)} className="muted shrink-0 self-start text-xs" aria-label={`Delete ${m.title}`}>Delete</button>
            </li>
          ))}
        </ul>
      ) : <p className="muted text-sm">Nothing logged yet today.</p>}

      <div className="space-y-2 border-t line pt-3">
        <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Which meal">
          {MEAL_SLOTS.map((s) => (
            <button key={s.key} type="button" role="radio" aria-checked={slot === s.key} onClick={() => { setSlot(s.key); setPicked(null); }}
              className={`rounded-lg border px-1 py-2 text-xs font-medium ${slot === s.key ? "border-accent bg-accent/10 text-accent" : "line"}`}>
              {s.label}{logged.has(s.key) && ["breakfast", "lunch", "dinner"].includes(s.key) ? " ✓" : ""}
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between">
            <span className="muted text-xs font-semibold uppercase tracking-wide">My menu</span>
            {options.length > 0 && <button type="button" onClick={() => setEditing(!editing)} className="text-accent text-xs font-medium">{editing ? "Done" : "Edit"}</button>}
          </div>
          {options.length > 0 ? (
            <ul className="space-y-1.5">
              {options.map((m) => (
                <li key={m.id} className="flex items-stretch gap-1.5">
                  <button type="button" onClick={() => pick(m)} aria-pressed={picked === m.id}
                    className={`min-w-0 flex-1 rounded-lg border px-3 py-2 text-left text-sm ${picked === m.id ? "border-accent bg-accent/10" : "line"}`}>
                    <span className="font-medium">{m.title}</span>
                    {nutritionLine(m) && <span className="muted block text-xs tabular-nums">{nutritionLine(m)}</span>}
                  </button>
                  {editing && <button type="button" onClick={() => removeFromMenu(m.id)} className="text-bad shrink-0 px-2 text-xs" aria-label={`Remove ${m.title} from my menu`}>Remove</button>}
                </li>
              ))}
            </ul>
          ) : <p className="muted text-xs">Your usual {slotLabel(slot).toLowerCase()}s will show here. Tick &quot;Save to my menu&quot; when you add one.</p>}
        </div>

        <label className="sr-only" htmlFor="meal-title">What did you eat?</label>
        <input id="meal-title" value={title} onChange={(e) => { setTitle(e.target.value); setPicked(null); }} placeholder="Or type it, e.g. Chicken rice bowl"
          className="w-full rounded-lg border line bg-[var(--bg)] p-2 text-sm" />
        <label className="sr-only" htmlFor="meal-details">Details</label>
        <textarea id="meal-details" value={details} onChange={(e) => setDetails(e.target.value)} rows={2} placeholder="Details (optional): portion, where, how you felt…"
          className="w-full rounded-lg border line bg-[var(--bg)] p-2 text-sm" />
        <div className="grid grid-cols-4 gap-2">
          {([["Carbs g", carbs, setCarbs], ["Protein g", protein, setProtein], ["Fat g", fat, setFat], ["kcal", kcal, setKcal]] as const).map(([label, v, set]) => (
            <label key={label} className="text-xs muted">{label}
              <input inputMode="numeric" value={v} onChange={(e) => set(e.target.value.replace(/[^0-9]/g, ""))} className={numIn} />
            </label>
          ))}
        </div>
        {!picked && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={save2menu} onChange={(e) => setSave2menu(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" />
            Save to my menu
          </label>
        )}
        <button type="button" onClick={save} disabled={busy} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? "Saving…" : `Add ${slotLabel(slot).toLowerCase()}`}
        </button>
        {err && <p className="text-bad text-sm">{err}</p>}
      </div>
    </section>
  );
}

type OnPick = (slot: MealSlot, title: string, item?: MenuItem) => void;

/** "Plan my day": the whole day meal by meal, or one meal at a time. */
export function DayPlanCard({ onPick, bare = false }: { onPick?: OnPick; bare?: boolean }) {
  const [plan, setPlan] = useState<DayPlan | null>(null);
  const [only, setOnly] = useState<PlanRow["key"] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function load(focus: PlanRow["key"] | null) {
    setBusy(true); setErr(""); setOnly(focus);
    try {
      const r = await fetch("/api/day-plan", { cache: "no-store" });
      if (!r.ok) throw new Error();
      setPlan(await r.json());
    } catch { setErr("Couldn't build the plan. Check your connection and try again."); }
    finally { setBusy(false); }
  }

  const ASK: { key: PlanRow["key"]; label: string }[] = [
    { key: "breakfast", label: "Breakfast" }, { key: "lunch", label: "Lunch" }, { key: "snack", label: "Snack" },
    { key: "dinner", label: "Dinner" }, { key: "pre-run", label: "Before my run" },
  ];
  const rows = plan ? plan.rows.filter((r) => !only || r.key === only) : [];
  // Inside the "eat now" answer it loads straight away: one button for both questions (U4).
  useEffect(() => { if (bare) void load(null); }, [bare]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className={bare ? "space-y-3" : "card space-y-3"}>
      {!bare && <button type="button" onClick={() => load(null)} disabled={busy}
        className="w-full rounded-xl border-2 border-accent px-4 py-3 text-base font-semibold text-accent disabled:opacity-60">
        {busy && !only ? "Planning…" : "What should I eat today?"}
      </button>}
      {bare && busy && !plan && <p className="muted text-sm">Planning the rest of today…</p>}
      <div className="space-y-1">
        <p className="muted text-xs">Or ask about one meal:</p>
        <div className="flex flex-wrap gap-1.5">
          {ASK.map((a) => (
            <button key={a.key} type="button" onClick={() => load(a.key)} aria-pressed={only === a.key}
              className={`rounded-full border px-3 py-1 text-xs font-medium ${only === a.key ? "border-accent bg-accent/10 text-accent" : "line"}`}>
              {a.label}
            </button>
          ))}
        </div>
      </div>
      {err && <p className="text-bad text-sm">{err}</p>}
      {plan && (
        <div className="space-y-3" aria-live="polite">
          {!only && (
            <>
              <ul className="muted space-y-1 text-sm">{plan.notes.map((n) => <li key={n}>{n}</li>)}</ul>
              <p className="text-sm font-medium tabular-nums">Plan total: ~{plan.totals.carbsG} g carbs · ~{plan.totals.proteinG} g protein
                <span className={`block text-xs font-normal ${plan.fit.within ? "muted" : "text-bad"}`}>
                  Target {plan.fit.carbsTarget} g carbs and {plan.proteinG[0]}-{plan.proteinG[1]} g protein: {plan.fit.carbsOff === 0 ? "on target" : `${Math.abs(Math.round(plan.fit.carbsOff * 100))}% ${plan.fit.carbsOff > 0 ? "over" : "under"}`}{plan.fit.within ? ", within 5%" : ""}.
                </span>
              </p>
            </>
          )}
          {only && rows.length === 0 && <p className="muted text-sm">{only === "pre-run" ? "No run that needs fuelling before it today. Easy runs under 75 min are fine fasted." : "Nothing to plan for that meal."}</p>}
          <ol className="space-y-3">
            {rows.map((r) => <PlanRowView key={`${only ?? "all"}-${r.key}`} row={r} open={!!only} onPick={onPick} />)}
          </ol>
          {plan.duringRun && (!only || only === "pre-run") && <p className="rounded-lg bg-[var(--bg)] p-3 text-sm"><span aria-hidden>🏃 </span>{plan.duringRun}</p>}
          <p className="muted text-xs">Picked from your menu. All nut-free; check labels on anything new.</p>
        </div>
      )}
    </section>
  );
}

function PlanRowView({ row, open, onPick }: { row: PlanRow; open: boolean; onPick?: OnPick }) {
  const [more, setMore] = useState(open);
  const shown = more ? row.options : row.options.slice(0, 1);
  return (
    <li className="space-y-1.5 border-t line pt-3 first:border-0 first:pt-0">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-semibold">{row.label} <span className="muted text-xs font-normal">{row.when}</span></span>
        <span className="muted shrink-0 text-xs tabular-nums">{row.logged.length ? "logged" : `~${(row.options[0]?.carbsG ?? row.carbsG) + row.extras.reduce((a, e) => a + e.carbsG, 0)} g C · ${(row.options[0]?.proteinG ?? row.proteinG) + row.extras.reduce((a, e) => a + e.proteinG, 0)} g P`}</span>
      </div>
      {row.logged.length > 0 ? (
        <p className="text-good text-sm">✓ {row.logged.map((m) => m.title).join(", ")}</p>
      ) : (
        <>
          {row.why.map((w) => <p key={w} className="muted text-xs">{w}</p>)}
          <ul className="space-y-1.5">
            {shown.map((m, i) => (
              <li key={m.id} className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm ${i === 0 ? "bg-accent/10" : "bg-[var(--bg)]"}`}>
                <span className="min-w-0 flex-1"><span className="font-medium">{m.title}</span>
                  {nutritionLine(m) && <span className="muted block text-xs tabular-nums">{nutritionLine(m)}</span>}</span>
                {onPick && <button type="button" onClick={() => onPick(row.logSlot, m.title, m)} className="shrink-0 text-accent text-xs font-medium">Log this</button>}
              </li>
            ))}
          </ul>
          {row.extras.length > 0 && <p className="text-sm"><span className="text-accent font-medium">To hit the day: </span>{row.extras.map((e) => e.label.replace(/^\+\s*/, "")).join(", ")}</p>}
          {row.options.length > 1 && !more && <button type="button" onClick={() => setMore(true)} className="text-accent text-xs font-medium">{row.options.length - 1} more options</button>}
          {row.options.length === 0 && <p className="muted text-sm">Nothing in your menu fits yet. Add your usual {row.label.toLowerCase()} with &quot;Save to my menu&quot;.</p>}
        </>
      )}
    </li>
  );
}

/** Buttons + log together, so "Log this" on a suggestion fills the form. */
export function FoodNow(props: MealLogProps) {
  const [key, setKey] = useState(0);
  const [prefill, setPrefill] = useState<Prefill>(null);
  const onPick: OnPick = (slot, title, item) => {
    setPrefill({ slot, title, item }); setKey((k) => k + 1);
    setTimeout(() => document.getElementById("meal-title")?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  };
  return (
    <>
      <EatNowButton onPick={onPick} />
      <MealLog key={key} {...props} prefill={prefill} />
    </>
  );
}
