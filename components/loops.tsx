"use client";
/** Phase 3 cards on Today: recovery weeks, travel days and clashes, meal checks, the run check-in, weigh-ins. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { ProposalView } from "@/lib/proposals";
import type { TravelOption, TravelPlan } from "@/lib/loops/travel";
import type { CheckSlot } from "@/lib/loops/meal-checks";
import { EMPTY_RUN_CHECKIN, openQuestions, SHOES, type RunCheckIn } from "@/lib/loops/run-checkin";
import { GUT_PRODUCTS } from "@/lib/food/gut-plan";

const post = (url: string, body: unknown) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.ok).catch(() => false);
const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const dayName = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });

export function Chips<T extends string | number | boolean>({ value, options, onChange, label }: { value: T | null; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5 text-sm font-medium">{value === null && <span className="bg-accent h-1.5 w-1.5 rounded-full" aria-hidden />}{label}</div>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
        {options.map(([v, l]) => (
          <button key={String(v)} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)}
            className={`rounded-full px-3 py-1.5 text-sm font-medium tabular-nums ${v === value ? "bg-accent text-white" : "border line"}`}>{l}</button>
        ))}
      </div>
    </div>
  );
}

// ---------- Recovery weeks ----------

export function RecoveryWeekCard({ title, lines, eyebrow }: { title: string; lines: string[]; eyebrow: string }) {
  return (
    <section className="card space-y-2">
      <div className="eyebrow !text-[11px]">{eyebrow}</div>
      <h2 className="text-[19px] leading-snug" style={{ fontFamily: "var(--serif)" }}>{title}</h2>
      <ul className="space-y-1 text-sm">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
    </section>
  );
}

// ---------- C3 travel ----------

export function TravelCard({ plan, proposal }: { plan: TravelPlan; proposal: ProposalView | null }) {
  const router = useRouter();
  const t = plan.trip;
  const when = `${dayName(t.date)}${t.departMin != null ? ` · ${t.mode === "train" ? "train" : t.mode === "flight" ? "flight" : "leaving"} ${clock(t.departMin)}` : ""}`;
  return (
    <section className="card space-y-2">
      <div className="eyebrow !text-[11px]">Travel · {when}</div>
      <p className="font-medium">{t.title}</p>
      {plan.kind === "ask-time" && <AskTime tripKey={t.key} onDone={() => router.refresh()} />}
      {plan.kind === "travel-day" && <ul className="space-y-1 text-sm">{plan.lines.map((l) => <li key={l}>{l}</li>)}</ul>}
      {plan.kind === "clash" && proposal && <ClashOptions p={proposal} options={plan.options} />}
    </section>
  );
}

function AskTime({ tripKey, onDone }: { tripKey: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [custom, setCustom] = useState("");
  const send = async (min: number) => { setBusy(true); if (await post("/api/trip-time", { key: tripKey, min })) onDone(); setBusy(false); };
  return (
    <div className="space-y-2">
      <p className="text-sm">What time do you leave? Then I can plan the run around it.</p>
      <div className="flex flex-wrap gap-1.5">
        {([[8 * 60, "Morning"], [12 * 60, "Midday"], [15 * 60, "Afternoon"], [18 * 60, "Evening"]] as [number, string][]).map(([m, l]) => (
          <button key={l} type="button" disabled={busy} onClick={() => send(m)} className="rounded-full border line px-3 py-1.5 text-sm font-medium">{l}</button>
        ))}
        <input type="time" value={custom} onChange={(e) => setCustom(e.target.value)} onBlur={() => { const [h, m] = custom.split(":").map(Number); if (custom) send(h * 60 + m); }}
          aria-label="Exact departure time" className="rounded-full border line bg-transparent px-3 py-1 text-sm" />
      </div>
    </div>
  );
}

function ClashOptions({ p, options }: { p: ProposalView; options: TravelOption[] }) {
  const router = useRouter();
  const [chosen, setChosen] = useState<string | null>(typeof p.payload.choice === "string" ? p.payload.choice : null);
  const [declined, setDeclined] = useState(p.status === "declined");
  const [done, setDone] = useState(Boolean(p.runnaDone));
  const pick = async (key: string) => { if (await post(`/api/proposals/${p.id}`, { action: "edit", edit: { choice: key } })) { setChosen(key); router.refresh(); } };
  const o = options.find((x) => x.key === chosen);
  if (declined) return <p className="text-sm font-medium">Declined: the plan stays as it is.</p>;
  if (o) return (
    <div className="space-y-2 text-sm">
      <p className="font-medium">{o.label}</p>
      {o.runna.length > 0 && (
        <>
          <div className="eyebrow !text-[11px]">In Runna</div>
          <ul className="space-y-1">{o.runna.map((l) => <li key={l}>{l}</li>)}</ul>
          <label className="flex items-center gap-2 pt-1 font-medium">
            <input type="checkbox" checked={done} onChange={async (e) => { setDone(e.target.checked); await post(`/api/proposals/${p.id}`, { action: "runna-done", done: e.target.checked }); }} className="h-4 w-4 accent-[var(--color-accent)]" />
            Done in Runna
          </label>
        </>
      )}
    </div>
  );
  return (
    <div className="space-y-2">
      <p className="text-sm">{p.title}. Pick one:</p>
      {options.map((x) => <button key={x.key} type="button" onClick={() => pick(x.key)} className="block w-full rounded-2xl border line px-3.5 py-2.5 text-left text-sm font-medium">{x.label}</button>)}
      <button type="button" onClick={async () => { if (await post(`/api/proposals/${p.id}`, { action: "decline" })) setDeclined(true); }} className="muted text-sm">Keep the plan as it is</button>
    </div>
  );
}

// ---------- N1 meal checks ----------

type Alt = { id: number; title: string; carbsG: number | null; proteinG: number | null };
export type MealCheckView = { slot: CheckSlot; question: string; meal: { title: string; carbsG: number; proteinG: number; menuItemId: number | null }; alternatives: Alt[] };

export function MealChecks({ date, checks, recap, adherence }: { date: string; checks: MealCheckView[]; recap: boolean; adherence: string | null }) {
  const [left, setLeft] = useState(checks);
  if (!left.length) return null;
  return (
    <section className="card space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="eyebrow !text-[11px]">{recap ? "Today's food, quick recap" : "Food check"}</span>
        {adherence && <span className="muted text-xs tabular-nums">{adherence}</span>}
      </div>
      <div className="space-y-3">{left.map((c) => <MealCheck key={c.slot} date={date} c={c} onDone={() => setLeft((xs) => xs.filter((x) => x.slot !== c.slot))} />)}</div>
    </section>
  );
}

function MealCheck({ date, c, onDone }: { date: string; c: MealCheckView; onDone: () => void }) {
  const router = useRouter();
  const [swap, setSwap] = useState(false);
  const [busy, setBusy] = useState(false);
  const answer = async (answer: "as-planned" | "skipped") => { setBusy(true); if (await post("/api/meal-check", { date, slot: c.slot, answer, meal: c.meal })) { onDone(); router.refresh(); } setBusy(false); };
  const swapTo = async (a: Alt) => {
    setBusy(true);
    if (await post("/api/meals", { date, slot: c.slot, title: a.title, carbsG: a.carbsG, proteinG: a.proteinG, menuItemId: a.id, planStatus: "swapped" })) { onDone(); router.refresh(); }
    setBusy(false);
  };
  return (
    <div className="space-y-2 border-t line pt-3 first:border-0 first:pt-0">
      <p className="text-sm font-medium">{c.question}</p>
      {!swap ? (
        <div className="grid grid-cols-3 gap-2">
          <button type="button" disabled={busy} onClick={() => answer("as-planned")} className="bg-accent rounded-full py-2 text-sm font-medium text-white">Yes</button>
          <button type="button" disabled={busy} onClick={() => setSwap(true)} className="rounded-full border line py-2 text-sm font-medium">Swap</button>
          <button type="button" disabled={busy} onClick={() => answer("skipped")} className="rounded-full border line py-2 text-sm font-medium">Skip</button>
        </div>
      ) : (
        <div className="space-y-1.5">
          {c.alternatives.map((a) => (
            <button key={a.id} type="button" disabled={busy} onClick={() => swapTo(a)} className="flex w-full items-baseline justify-between gap-2 rounded-2xl border line px-3 py-2 text-left text-sm">
              <span className="min-w-0">{a.title}</span><span className="muted shrink-0 text-xs tabular-nums">{a.carbsG ?? "–"} g C · {a.proteinG ?? "–"} g P</span>
            </button>
          ))}
          <Link href="/nutrition#log-meal" className="text-accent block pt-1 text-sm font-medium">Something else ›</Link>
        </div>
      )}
    </div>
  );
}

// ---------- C6 run check-in ----------

export type RunForCheckIn = { activityId: number; date: string; title: string; kind: string | null; minutes: number | null; km: number | null; suggestedShoe: string | null };

export function RunCheckInCard({ run, initial }: { run: RunForCheckIn; initial: RunCheckIn | null }) {
  const router = useRouter();
  const [c, setC] = useState<RunCheckIn>(initial ?? { ...EMPTY_RUN_CHECKIN, shoe: run.suggestedShoe });
  const [state, setState] = useState<"idle" | "saving" | "saved">(initial ? "saved" : "idle");
  const seq = useRef(0);
  const save = async (next: RunCheckIn) => {
    setC(next);
    const n = ++seq.current;
    setState("saving");
    const ok = await post("/api/run-checkin", { ...run, checkIn: next });
    if (n !== seq.current) return;
    setState(ok ? "saved" : "idle");
    if (ok && !openQuestions(next).length) router.refresh();
  };
  const set = <K extends keyof RunCheckIn>(k: K, v: RunCheckIn[K]) => save({ ...c, [k]: v });
  const open = openQuestions(c).length;
  return (
    <section className="card space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="eyebrow !text-[11px]">Run check-in · 10 seconds</span>
        <span className="muted text-xs" aria-live="polite">{state === "saving" ? "Saving…" : state === "saved" ? (open ? `Saved · ${open} left` : "Saved ✓") : ""}</span>
      </div>
      <p className="font-medium">{run.title}{run.km ? <span className="muted font-normal"> · {run.km.toFixed(1)} km</span> : null}</p>
      <Chips label="How hard, out of 10?" value={c.rpe} onChange={(v) => set("rpe", v)} options={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => [n, String(n)] as [number, string])} />
      <Chips label="Legs" value={c.legs} onChange={(v) => set("legs", v)} options={[["fresh", "Fresh"], ["ok", "OK"], ["heavy", "Heavy"]]} />
      <Chips label="Fuel taken" value={c.fuel} onChange={(v) => set("fuel", v)} options={[["none", "None"], ["gel", "Gel"], ["drink", "Drink"], ["both", "Both"]]} />
      {c.fuel && c.fuel !== "none" && (
        <>
          <Chips label="Carbs taken" value={c.fuelG} onChange={(v) => set("fuelG", v)} options={[[25, "25 g"], [40, "40 g"], [60, "60 g"], [80, "80 g"], [120, "120 g"], [160, "160 g+"]]} />
          {c.fuel !== "drink" && <Chips label="Which gel" value={c.product ?? null} onChange={(v) => set("product", v)} options={GUT_PRODUCTS.filter((p) => p.water !== "drink").map((p) => [p.key, p.name.replace(/ gel$/, "")] as [string, string])} />}
          <Chips label="Gut, 0 (bad) to 10 (perfect)" value={c.gut} onChange={(v) => set("gut", v)} options={[0, 2, 4, 6, 8, 10].map((n) => [n, String(n)] as [number, string])} />
        </>
      )}
      <Chips label="Shoe" value={c.shoe} onChange={(v) => set("shoe", v)} options={SHOES.map((s) => [s.name, s.name.replace("Endorphin ", "")] as [string, string])} />
      <Chips label="Backpack?" value={c.backpack} onChange={(v) => set("backpack", v)} options={[[true, "Yes"], [false, "No"]]} />
      <Chips label="Any niggle?" value={c.niggle} onChange={(v) => set("niggle", v)} options={[["none", "None"], ["little", "A little"], ["yes", "Yes"]]} />
      {(c.niggle === "little" || c.niggle === "yes") && (
        <>
          <input value={c.niggleWhere} onChange={(e) => setC({ ...c, niggleWhere: e.target.value })} onBlur={() => save(c)} placeholder="Where? e.g. left ankle" aria-label="Where is the niggle?" className="w-full rounded-xl border line bg-transparent p-2.5 text-sm" />
          <Chips label="Does it change how you run?" value={c.changesGait} onChange={(v) => set("changesGait", v)} options={[[false, "No"], [true, "Yes"]]} />
        </>
      )}
      {c.backpack && <p className="muted text-xs">Backpack runs are judged by pace and effort, not heart rate.</p>}
    </section>
  );
}

// ---------- N2 weigh-in ----------

export function WeighIn({ date, prompt }: { date: string; prompt: string }) {
  const router = useRouter();
  const [kg, setKg] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const save = async () => {
    const v = Number(kg.replace(",", "."));
    if (!(v >= 40 && v <= 150)) return;
    setState("saving");
    const ok = await post("/api/body", { date, source: "gym", weightKg: v });
    setState(ok ? "saved" : "idle");
    if (ok) router.refresh();
  };
  if (state === "saved") return <section className="card !py-3 text-sm">Weight saved ✓</section>;
  return (
    <section className="card !py-3 space-y-2">
      <p className="text-sm">{prompt}</p>
      <div className="flex gap-2">
        <input inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} placeholder="kg" aria-label="Weight in kg" className="w-24 rounded-xl border line bg-transparent p-2 text-sm tabular-nums" />
        <button type="button" onClick={save} disabled={state === "saving"} className="bg-accent rounded-full px-4 py-2 text-sm font-medium text-white">{state === "saving" ? "Saving…" : "Save"}</button>
      </div>
    </section>
  );
}
