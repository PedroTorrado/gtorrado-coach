/**
 * H1: a plan row written the way Hevy shows it: sets × reps × kg, in Hevy's names and order, supersets grouped.
 * Dumbbell loads are the pair total ("52 kg total"), except the one-arm row (one dumbbell).
 * Also the gym view's "Copy as text". Pure.
 */
import type { Exercise } from "../strength-plan";
import { loadKind, partsOf, warmupExercise, type HevyName, type LoadKind } from "./names";

export type GymLine = { hevy: string; plan: string; sets: string; mapped: HevyName["source"] };
export type GymRow = { group: "superset" | "core" | "plyos" | null; lines: GymLine[]; note: string | null; rx: string | null; inRests: string | null };

const dash = (s: string) => s.replace(/(\d)\s*-\s*(\d)/g, "$1–$2");
const unit = (kind: LoadKind) => (kind === "db-pair" ? " kg total" : kind === "db-one" ? " kg DB" : " kg");

/** One prescription ("3x8/leg @ 32", "1x4-5 @ 85 + 2x6 @ 80", "8/arm") in Hevy's shape. */
export function hevySets(rx: string, kind: LoadKind, rounds: number | null = null): string {
  const t = rx.trim().replace(/\s*\((?:start|stop)[^)]*\)/gi, "");
  if (!t) return rounds ? `${rounds} sets` : "";
  if (/\s\+\s/.test(t) && /\d\s*[x×]\s*\d/.test(t)) return t.split(/\s+\+\s+/).map((p) => hevySets(p, kind)).join(" + ");
  const m = t.match(/^(\d+)\s*[x×]\s*(\d+(?:\s*-\s*\d+)?)\s*(s\b|m\b)?(\/(?:leg|arm|side))?\s*(?:@\s*(\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?)\s*(?:kg)?\s*(?:total)?)?\s*(.*)$/i);
  if (m) {
    const [, sets, reps, sec, per, load, rest] = m;
    const what = `${dash(reps)}${sec ? (sec.toLowerCase() === "s" ? " s" : " m") : ""}${per ?? ""}`;
    const extra = rest.replace(/^[,;]\s*/, "").trim();
    return `${sets} × ${what}${load ? ` × ${dash(load)}${unit(kind)}` : ""}${extra ? ` (${extra})` : ""}`;
  }
  // Rounds of a superset part: "8/arm", "12", "8-12", "to 1 short of failure".
  if (rounds) {
    if (/^\d/.test(t)) return `${rounds} × ${dash(t)}`;
    return `${rounds} sets, ${t.replace(/^to /i, "stop ")}`;
  }
  return dash(t.replace(/(\d)\s*x\s*(\d)/gi, "$1 × $2"));
}

/** Plan rows → Hevy rows. `names` maps each plan part to its Hevy name (see hevyNames). */
export function gymRows(ex: Exercise[], names: Record<string, HevyName>): GymRow[] {
  return ex.map((e) => {
    const w = warmupExercise(e.name, e.target);
    if (w) {
      const n = names[w] ?? { name: w, source: "plan" as const };
      return { group: null, lines: [{ hevy: n.name, plan: w, mapped: n.source, sets: hevySets(e.target.slice(w.length), loadKind(w)) }], note: "Warm-up", rx: null, inRests: null };
    }
    const parts = partsOf(e.name);
    const group = /^superset:/i.test(e.name) ? "superset" : /^abs:/i.test(e.name) ? "core" : /^plyos:/i.test(e.name) ? "plyos" : null;
    const name = (p: string): HevyName => names[p] ?? { name: p, source: "plan" };
    let rxs: string[];
    let rounds: number | null = null;
    if (group === "plyos") {
      const bits = e.target.split(/\s+\+\s+/);
      rxs = parts.map((p, i) => (bits[i] ?? "").replace(/^[^\d]*?(?=\d+\s*x)/i, ""));
    } else if (group) {
      const head = e.target.match(/^(\d+)\s*rounds:\s*/i);
      rounds = head ? Number(head[1]) : null;
      const body = head ? e.target.slice(head[0].length) : e.target;
      const bits = body.split(/\s+\/\s+/);
      rxs = parts.map((_, i) => bits[i] ?? bits[0] ?? "");
    } else rxs = [e.target];
    return {
      group,
      lines: parts.map((p, i) => ({ hevy: name(p).name, plan: p, mapped: name(p).source,
        sets: /warm-?up/i.test(p) ? e.target : hevySets(rxs[i], loadKind(p), rounds) })),
      note: e.note ?? null, rx: e.rx ?? null, inRests: e.inRests ?? null,
    };
  });
}

const GROUP = { superset: "Superset", core: "Superset (core)", plyos: "Plyos" } as const;

/** Plain text for Hevy's notes or a message: one exercise per line, supersets indented. */
export function copyText(title: string, date: string, rows: GymRow[]): string {
  const out = [`${title} · ${date}`, ""];
  for (const r of rows) {
    if (r.group && r.lines.length > 1) {
      out.push(GROUP[r.group]);
      for (const l of r.lines) out.push(`  ${l.hevy}: ${l.sets}`);
    } else for (const l of r.lines) out.push(`${l.hevy}: ${l.sets}${r.inRests ? ` (in the rests of ${r.inRests.toLowerCase()})` : ""}`);
  }
  return out.join("\n");
}
