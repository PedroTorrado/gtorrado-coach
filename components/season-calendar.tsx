"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { addDays, planWeek } from "@/lib/dates";
import type { DayMode, PlanDay, SeasonWeek, SessionKind } from "@/lib/strength-plan";

const TITLE: Record<SessionKind, string> = {
  lower: "Lower", upper: "Upper + Core", full: "Full Body", a: "Strength A", b: "Strength B", one: "All-in-one", "home-legs": "Home: legs + core", "home-upper": "Home: upper + core",
};
const CHOICES: SessionKind[] = ["lower", "upper", "full", "home-legs", "home-upper"];
const RUN_COLOUR: Record<string, string> = {
  easy: "#34c759", long: "#8e5cd9", tempo: "#ff9f0a", threshold: "#ff9f0a", intervals: "#ff3b30", race: "var(--ink)", other: "#8e8e93",
};
const STRETCH = "#0a84ff";
const RECOVER = "#30b0c7";

const dShort = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }).toUpperCase();
const dMonth = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const dLong = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });

function Chip({ colour, title, sub, dim, children, ...rest }: { colour: string; title: string; sub?: string | null; dim?: boolean; children?: React.ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...rest} className={`relative flex min-w-0 overflow-hidden rounded-xl bg-[var(--fill)] py-1.5 pl-3 pr-2 text-left ${dim ? "opacity-50" : ""} ${rest.className ?? ""}`}>
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: colour }} aria-hidden />
      <div className="min-w-0">
        <div className="line-clamp-2 text-[13px] font-semibold leading-tight">{title}</div>
        {sub && <div className="muted truncate text-[11px] leading-tight">{sub}</div>}
      </div>
      {children}
    </div>
  );
}

type Sel = { week: string; date: string; adding: boolean } | null;
type Drag = { from: string; week: string; kind: SessionKind; x: number; y: number; over: string | null } | null;

/** Every week to London and two after. Tap a session to change or move it, hold and drag to move it, + to add one. */
export function SeasonCalendar({ weeks: initial, today }: { weeks: SeasonWeek[]; today: string }) {
  const router = useRouter();
  const [weeks, setWeeks] = useState(initial);
  const [sel, setSel] = useState<Sel>(null);
  const [drag, setDrag] = useState<Drag>(null);
  const [saving, setSaving] = useState(false);
  const dragRef = useRef<Drag>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => setWeeks(initial), [initial]);

  // While dragging, stop the page from scrolling under the finger.
  useEffect(() => {
    const stop = (e: TouchEvent) => { if (dragRef.current) e.preventDefault(); };
    document.addEventListener("touchmove", stop, { passive: false });
    return () => document.removeEventListener("touchmove", stop);
  }, []);

  async function post(body: object) {
    setSaving(true);
    await fetch("/api/strength-week", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    setSaving(false);
    router.refresh();
  }

  /** Change one week's sessions: `edit` gets date -> session for the week's open days. */
  function change(weekStart: string, edit: (m: Record<string, SessionKind | null>) => void) {
    const w = weeks.find((x) => x.start === weekStart)!;
    const m: Record<string, SessionKind | null> = Object.fromEntries(w.days.map((d) => [d.date, d.done ? null : d.session]));
    edit(m);
    const modes: Record<string, DayMode> = {}, kinds: Record<string, SessionKind> = {};
    for (const d of w.days) {
      const k = m[d.date];
      if (k) { modes[d.date] = k.startsWith("home") ? "home" : "gym"; kinds[d.date] = k; } else modes[d.date] = d.done ? d.mode : "off";
    }
    // Show it straight away; the server re-plans and refreshes.
    setWeeks(weeks.map((x) => (x.start !== weekStart ? x : {
      ...x, custom: true, days: x.days.map((d) => (d.done ? d : { ...d, session: m[d.date] ?? null, title: m[d.date] ? TITLE[m[d.date]!] : null, mode: modes[d.date], why: m[d.date] === d.session ? d.why : null })),
    })));
    return post({ week: weekStart, modes, kinds });
  }

  function move(fromWeek: string, from: string, to: string, kind: SessionKind) {
    if (from === to) return;
    const toWeek = weeks.find((w) => w.days.some((d) => d.date === to));
    if (!toWeek) return;
    if (toWeek.start === fromWeek) return change(fromWeek, (m) => { const there = m[to]; m[to] = kind; m[from] = there ?? null; });
    change(fromWeek, (m) => { m[from] = null; });
    setTimeout(() => change(toWeek.start, (m) => { m[to] = kind; }), 0);
  }

  // Hold a session for a moment, then drag it to another day.
  function down(e: React.PointerEvent, week: string, d: PlanDay) {
    if (!d.session || d.done || d.date < today) return;
    const { clientX: x, clientY: y } = e;
    timer.current = setTimeout(() => {
      dragRef.current = { from: d.date, week, kind: d.session!, x, y, over: d.date };
      setDrag(dragRef.current);
    }, 280);
  }
  function moveP(e: React.PointerEvent) {
    if (!dragRef.current) { if (timer.current) { clearTimeout(timer.current); timer.current = null; } return; }
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-day]") as HTMLElement | null;
    const over = el?.dataset.day && el.dataset.day >= today && el.dataset.done !== "1" ? el.dataset.day : null;
    dragRef.current = { ...dragRef.current, x: e.clientX, y: e.clientY, over };
    setDrag(dragRef.current);
  }
  function up(open: () => void) {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const d = dragRef.current;
    dragRef.current = null; setDrag(null);
    if (!d) return open();
    if (d.over && d.over !== d.from) move(d.week, d.from, d.over, d.kind);
  }

  const selWeek = sel ? weeks.find((w) => w.start === sel.week) : null;
  const selDay = sel && selWeek ? selWeek.days.find((d) => d.date === sel.date) ?? null : null;

  return (
    <div className="space-y-3 pb-6" onPointerMove={moveP} style={{ userSelect: drag ? "none" : undefined }}>
      <header className="space-y-1">
        <Link href="/strength" className="text-accent text-sm">‹ Strength</Link>
        <h1 className="large-title">Season</h1>
        <p className="muted text-sm">{weeks.length} weeks to London and two after. Legs go on hard run days, upper body on an easy day. Tap a strength session to change it, or hold and drag it to another day. Runs come from Runna: move those in Runna and they update here.</p>
        <div className="muted flex flex-wrap gap-x-3 gap-y-1 pt-1 text-[11px]">
          {[["Easy", RUN_COLOUR.easy], ["Long", RUN_COLOUR.long], ["Tempo", RUN_COLOUR.tempo], ["Intervals", RUN_COLOUR.intervals], ["Strength", "var(--color-accent)"], ["Stretch & stability", STRETCH], ["Recovery", RECOVER]].map(([l, c]) => (
            <span key={l} className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: c }} />{l}</span>
          ))}
        </div>
      </header>

      {weeks.map((w) => {
        const end = addDays(w.start, 6), wk = planWeek(w.start);
        return (
          <section key={w.start} className="card !px-0 !py-0 overflow-hidden">
            <div className="space-y-2 px-4 pb-2 pt-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <h2 className="truncate !text-[19px]">{dMonth(w.start)} – {dMonth(end)}</h2>
                  {wk >= 1 && wk <= 26 && <span className="shrink-0 rounded-full bg-[var(--ink)] px-2 py-0.5 text-[10px] font-bold tracking-wide text-[var(--bg)]">WEEK {wk}</span>}
                </div>
                {w.custom && w.days.some((d) => d.date >= today) && (
                  <button type="button" onClick={() => post({ week: w.start, reset: true })} className="muted shrink-0 rounded-full border line px-2.5 py-1 text-xs">↺ Reset</button>
                )}
              </div>
              <div className="muted text-xs">
                {w.km ? `${w.km} km running` : "No runs planned yet"} · {w.gymDays} gym
                {w.easy && <span className="ml-1.5 rounded-full px-1.5 py-0.5 font-medium" style={{ color: RECOVER, background: `color-mix(in srgb, ${RECOVER} 14%, transparent)` }}>Easy week</span>}
              </div>
              {w.easyReason && <div className="muted text-[11px]">{w.easyReason}: strength stays light, with time for recovery.</div>}
              {w.days.some((d) => d.date >= today) && (
                <div className="flex items-center gap-2 pt-1">
                  <span className="muted shrink-0 text-xs">Gym days</span>
                  <div className="seg grid flex-1 grid-cols-4 gap-1 rounded-full p-1">
                    {[0, 1, 2, 3].map((n) => (
                      <button key={n} type="button" onClick={() => post({ week: w.start, gymDays: n })} className={`rounded-full py-1 text-xs font-medium ${w.gymDays === n ? "seg-on" : "muted"}`}>{n}</button>
                    ))}
                  </div>
                  <button type="button" onClick={() => post({ week: w.start, easy: !w.easy })} className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium ${w.easy ? "border-transparent text-white" : "muted line"}`} style={w.easy ? { background: RECOVER } : undefined}>{w.easy ? "Easy week ✓" : "Easy week"}</button>
                </div>
              )}
            </div>
            <ul>
              {w.days.map((d) => {
                const past = d.date < today, over = drag?.over === d.date && drag.from !== d.date;
                return (
                  <li key={d.date} data-day={d.date} data-done={d.done ? "1" : "0"}
                    className={`flex gap-3 border-t line px-4 py-2 transition-colors ${over ? "bg-[color-mix(in_srgb,var(--color-accent)_12%,transparent)]" : ""} ${past ? "opacity-60" : ""}`}>
                    <div className="w-9 shrink-0 pt-1 text-center">
                      <div className="muted text-[10px] font-medium">{dShort(d.date)}</div>
                      <div className={`text-lg leading-tight tabular-nums ${d.date === today ? "text-accent font-semibold" : ""}`}>{Number(d.date.slice(8))}</div>
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      {/* Runna's sessions, read-only and compact: they're moved in Runna, and only steer where strength goes. */}
                      <div className="muted flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] leading-tight">
                        {d.run ? <span className="flex min-w-0 items-center gap-1"><span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: RUN_COLOUR[d.run.kind] ?? RUN_COLOUR.other }} /><span className="truncate">{d.run.title}</span></span>
                          : <span>No run</span>}
                        {d.mobility && <span className="flex min-w-0 items-center gap-1"><span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: STRETCH }} /><span className="truncate">{d.mobility.replace(/session/i, "").trim()}</span></span>}
                      </div>
                      {d.done ? (
                        <Chip colour="var(--color-good)" title={`✓ ${d.done}`} sub="Done" />
                      ) : d.session ? (
                        <Chip colour="var(--color-accent)" title={`${d.mode === "home" ? "🏠" : "🏋️"} ${d.title ?? TITLE[d.session]}`} sub={d.light ? "Light" : d.date === today ? "Today" : null}
                          className={`cursor-grab touch-pan-y select-none ${drag?.from === d.date ? "opacity-30" : ""}`} role="button" aria-label={`${d.title}, ${dLong(d.date)}. Tap to change, hold to move.`}
                          onPointerDown={(e) => down(e, w.start, d)} onPointerUp={() => up(() => !past && setSel({ week: w.start, date: d.date, adding: false }))}
                          onPointerCancel={() => { if (timer.current) clearTimeout(timer.current); dragRef.current = null; setDrag(null); }}
                          onContextMenu={(e) => e.preventDefault()} />
                      ) : !past ? (
                        <button type="button" onClick={() => setSel({ week: w.start, date: d.date, adding: true })} className="muted flex w-full items-center gap-1 rounded-xl border border-dashed line px-3 py-1.5 text-xs">＋ Add strength</button>
                      ) : null}
                      {d.recovery && <Chip colour={RECOVER} title="Sauna or ice bath" sub="+ 15 min mobility" />}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      {drag && createPortal(
        <div className="pointer-events-none fixed z-50 rounded-xl bg-[var(--color-accent)] px-3 py-2 text-[13px] font-semibold text-white shadow-lg" style={{ left: drag.x - 60, top: drag.y - 22, width: 140 }}>
          {TITLE[drag.kind]}
        </div>, document.body)}

      {saving && <div className="muted fixed inset-x-0 top-3 z-40 mx-auto w-fit rounded-full bg-[var(--card)] px-3 py-1 text-xs shadow">Saving…</div>}

      {sel && selDay && createPortal(
        <div className="sheet-wrap" role="dialog" aria-modal="true" onClick={() => setSel(null)}>
          <div className="sheet space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto h-1.5 w-10 rounded-full bg-[var(--line)]" />
            <div>
              <div className="eyebrow">{dLong(selDay.date)}{selDay.run ? ` · ${selDay.run.title}` : ""}</div>
              <h2 className="mt-0.5 text-2xl">{sel.adding ? "Add a session" : selDay.title}</h2>
              {!sel.adding && selDay.why && <p className="muted mt-1 text-sm">{selDay.why}</p>}
              {selDay.flags[0] && <p className="text-warn mt-1 text-sm">{selDay.flags[0]}</p>}
            </div>
            <div className="space-y-1.5">
              <div className="eyebrow">Session</div>
              <div className="flex flex-wrap gap-1.5">
                {CHOICES.map((k) => (
                  <button key={k} type="button" onClick={() => { change(sel.week, (m) => { m[sel.date] = k; }); setSel(null); }}
                    className={`rounded-full border px-3 py-1.5 text-sm ${selDay.session === k ? "border-accent bg-accent text-white" : "line"}`}>{TITLE[k]}</button>
                ))}
              </div>
            </div>
            {!sel.adding && selDay.session && (
              <>
                <div className="space-y-1.5">
                  <div className="eyebrow">Move to</div>
                  <div className="grid grid-cols-7 gap-1">
                    {selWeek!.days.map((d) => {
                      const ok = d.date >= today && !d.done && d.date !== selDay.date;
                      return (
                        <button key={d.date} type="button" disabled={!ok} onClick={() => { move(sel.week, selDay.date, d.date, selDay.session!); setSel(null); }}
                          className={`flex flex-col items-center rounded-2xl border py-1.5 text-xs disabled:opacity-30 ${d.session && !d.done ? "border-accent text-accent" : "line"}`}>
                          <span className="text-[10px]">{dShort(d.date).slice(0, 1)}</span>
                          <span className="font-semibold tabular-nums">{Number(d.date.slice(8))}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="muted text-[11px]">Moving onto a day with a session swaps the two.</p>
                </div>
                <button type="button" onClick={() => { change(sel.week, (m) => { m[sel.date] = null; }); setSel(null); }} className="text-bad w-full rounded-full border line py-2 text-sm font-medium">Remove this session</button>
              </>
            )}
          </div>
        </div>, document.body)}
    </div>
  );
}
