"use client";
/** Phase 4 cards: drinks (N8), the monthly under-fuelling check (N4), bloods (N9) and the sweat-rate test (N5). */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { REDS_QUESTIONS, type RedsAnswers } from "@/lib/food/reds";
import { Chips } from "./loops";

const post = (url: string, body: unknown) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
  .then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => ({})) })).catch(() => ({ ok: false, data: {} as Record<string, unknown> }));

// ---------- N8 ----------

export function DrinksRow({ coffee, alcohol, cutoff }: { coffee: number; alcohol: number; cutoff: string }) {
  const [n, setN] = useState({ coffee, alcohol });
  const [err, setErr] = useState(false);
  async function tap(kind: "coffee" | "alcohol", undo = false) {
    const before = n;
    setN({ ...n, [kind]: Math.max(0, n[kind] + (undo ? -1 : 1)) }); setErr(false);
    const r = await post("/api/drinks", { kind, undo });
    if (!r.ok) { setN(before); setErr(true); }
  }
  const Btn = ({ kind, label, icon }: { kind: "coffee" | "alcohol"; label: string; icon: string }) => (
    <div className="flex min-w-0 flex-1 items-center justify-between gap-1 rounded-xl border line px-2.5 py-2">
      <span className="whitespace-nowrap text-sm"><span aria-hidden>{icon} </span>{label} <span className="font-semibold tabular-nums">{n[kind]}</span></span>
      <span className="flex gap-1">
        {n[kind] > 0 && <button type="button" onClick={() => tap(kind, true)} aria-label={`Remove a ${label.toLowerCase()}`} className="muted h-7 w-7 rounded-full border line text-sm">−</button>}
        <button type="button" onClick={() => tap(kind)} aria-label={`Add a ${label.toLowerCase()}`} className="bg-accent h-7 w-7 rounded-full text-sm font-semibold text-white">+</button>
      </span>
    </div>
  );
  return (
    <div className="space-y-1.5">
      <div className="flex gap-2"><Btn kind="coffee" label="Coffee" icon="☕" /><Btn kind="alcohol" label="Drinks" icon="🍺" /></div>
      <p className="muted text-xs">Last coffee by {cutoff} to protect tonight&apos;s sleep.{err ? " Couldn't save: tap again." : ""}</p>
    </div>
  );
}

// ---------- N4 ----------

export function RedsCheckCard() {
  const router = useRouter();
  const [a, setA] = useState<RedsAnswers>({});
  const [res, setRes] = useState<{ text: string; doctor: string | null; flags: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const complete = REDS_QUESTIONS.every((q) => a[q.key] !== undefined);
  async function send() {
    setBusy(true);
    const r = await post("/api/reds", { answers: a });
    setBusy(false);
    if (r.ok) { setRes(r.data as never); router.refresh(); }
  }
  if (res) {
    return (
      <section className="card space-y-2">
        <div className="eyebrow !text-[11px]">Monthly fuelling check</div>
        <p className="text-sm">{res.text}</p>
        {res.flags.length > 0 && <ul className="muted list-disc space-y-0.5 pl-4 text-sm">{res.flags.map((f) => <li key={f}>{f}</li>)}</ul>}
        {res.doctor && <p className="text-sm">{res.doctor}</p>}
      </section>
    );
  }
  return (
    <section className="card space-y-3">
      <div>
        <div className="eyebrow !text-[11px]">Monthly fuelling check · 30 seconds</div>
        <p className="muted mt-1 text-sm">Six quick questions about the last 4 weeks. They catch under-fuelling early.</p>
      </div>
      {REDS_QUESTIONS.map((q) => (
        <Chips key={q.key} label={q.q} value={a[q.key] ?? null} onChange={(v) => setA({ ...a, [q.key]: v })} options={q.options.map((o, i) => [i as 0 | 1 | 2, o])} />
      ))}
      <button type="button" disabled={!complete || busy} onClick={send} className="bg-accent rounded-full px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{busy ? "Saving…" : "Done"}</button>
    </section>
  );
}

export function RedsRaiseCard({ text, flags, doctor }: { text: string; flags: string[]; doctor: string | null }) {
  return (
    <section className="card space-y-2">
      <div className="eyebrow !text-[11px]">Fuelling</div>
      <p className="text-sm">{text}</p>
      <ul className="muted list-disc space-y-0.5 pl-4 text-sm">{flags.map((f) => <li key={f}>{f}</li>)}</ul>
      {doctor && <p className="text-sm">{doctor}</p>}
    </section>
  );
}

// ---------- N9 ----------

export function BloodsCard({ title, lines, overdue }: { title: string; lines: string[]; overdue: boolean }) {
  const router = useRouter();
  const [move, setMove] = useState(false);
  const [date, setDate] = useState("");
  async function send(body: unknown) { const r = await post("/api/bloods", body); if (r.ok) router.refresh(); }
  return (
    <section className="card space-y-2">
      <div className={`eyebrow !text-[11px] ${overdue ? "!text-warn" : ""}`}>Health check</div>
      <p className="font-medium">{title}</p>
      <ul className="space-y-1 text-sm">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button type="button" onClick={() => send({ done: true })} className="bg-accent rounded-full px-4 py-1.5 text-sm font-semibold text-white">Done</button>
        {!move ? <button type="button" onClick={() => setMove(true)} className="rounded-full border line px-4 py-1.5 text-sm">Change date</button> : (
          <>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="New date" className="rounded-full border line bg-white px-3 py-1 text-sm" />
            <button type="button" disabled={!date} onClick={() => send({ due: date })} className="rounded-full border line px-3 py-1.5 text-sm disabled:opacity-40">Save</button>
          </>
        )}
      </div>
    </section>
  );
}

// ---------- N5 ----------

type SweatRun = { id: number; date: string; name: string; minutes: number; km: number | null; tempC: number | null };

export function SweatTestForm({ runs, bare = false }: { runs: SweatRun[]; bare?: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [before, setBefore] = useState("");
  const [after, setAfter] = useState("");
  const [fluid, setFluid] = useState("0");
  const [run, setRun] = useState<SweatRun | null>(runs[0] ?? null);
  const [minutes, setMinutes] = useState(String(runs[0]?.minutes || 60));
  const [temp, setTemp] = useState(runs[0]?.tempC != null ? String(runs[0].tempC) : "");
  const [msg, setMsg] = useState("");
  const kg = (s: string) => Number(s.replace(",", "."));
  async function save() {
    const r = await post("/api/sweat", {
      date: run?.date ?? new Date().toISOString().slice(0, 10), activityId: run?.id ?? null,
      beforeKg: kg(before), afterKg: kg(after), fluidMl: Math.round(Number(fluid) || 0), minutes: Math.round(Number(minutes)), tempC: temp ? Number(temp) : null,
    });
    if (r.ok) { setMsg(`Sweat rate ${(r.data as { rate: number }).rate} L/h. Saved.`); setStep(0); router.refresh(); }
    else setMsg(String((r.data as { error?: string }).error ?? "Couldn't save. Check the numbers."));
  }
  const input = "w-24 rounded-xl border line bg-white px-3 py-1.5 text-sm tabular-nums dark:bg-transparent";
  return (
    <section className={`${bare ? "border-t border-[var(--line)] pt-3" : "card"} space-y-3`}>
      <h2 className="font-semibold">Sweat-rate test</h2>
      {step === 0 && (
        <>
          <ol className="list-decimal space-y-1 pl-4 text-sm">
            <li>Weigh before the run: nude, after the loo.</li>
            <li>Run about 60 minutes, easy. Note anything you drink.</li>
            <li>Towel off and weigh again, nude, before drinking.</li>
          </ol>
          <button type="button" onClick={() => setStep(1)} className="bg-accent rounded-full px-4 py-1.5 text-sm font-semibold text-white">Enter my numbers</button>
          {msg && <p className="text-sm">{msg}</p>}
        </>
      )}
      {step === 1 && (
        <div className="space-y-2.5 text-sm">
          {runs.length > 0 && (
            <label className="block space-y-1"><span className="font-medium">Which run</span>
              <select className="block w-full rounded-xl border line bg-white px-3 py-1.5 dark:bg-transparent" value={run?.id ?? ""} onChange={(e) => {
                const r = runs.find((x) => x.id === Number(e.target.value)) ?? null; setRun(r);
                if (r) { setMinutes(String(r.minutes)); setTemp(r.tempC != null ? String(r.tempC) : ""); }
              }}>
                {runs.map((r) => <option key={r.id} value={r.id}>{r.date.slice(5)} · {r.name} · {r.minutes} min</option>)}
                <option value="">Another run</option>
              </select>
            </label>
          )}
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1"><span className="block font-medium">Before (kg)</span><input inputMode="decimal" className={input} value={before} onChange={(e) => setBefore(e.target.value)} /></label>
            <label className="space-y-1"><span className="block font-medium">After (kg)</span><input inputMode="decimal" className={input} value={after} onChange={(e) => setAfter(e.target.value)} /></label>
            <label className="space-y-1"><span className="block font-medium">Drank (ml)</span><input inputMode="numeric" className={input} value={fluid} onChange={(e) => setFluid(e.target.value)} /></label>
            <label className="space-y-1"><span className="block font-medium">Minutes</span><input inputMode="numeric" className={input} value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label>
            <label className="space-y-1"><span className="block font-medium">Temp (°C)</span><input inputMode="decimal" className={input} value={temp} onChange={(e) => setTemp(e.target.value)} placeholder="from Garmin" /></label>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={save} disabled={!before || !after || !minutes} className="bg-accent rounded-full px-4 py-1.5 font-semibold text-white disabled:opacity-40">Work it out</button>
            <button type="button" onClick={() => setStep(0)} className="muted px-2">Cancel</button>
          </div>
          {msg && <p className="text-warn">{msg}</p>}
        </div>
      )}
    </section>
  );
}
