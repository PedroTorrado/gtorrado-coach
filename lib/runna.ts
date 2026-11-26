/**
 * Parse Runna's Google Calendar events into structured sessions.
 *
 * Planned events look like:
 *   title: "🏃 Tempo 5km • 12km"
 *   description: "Tempo • 12km • 55m - 1h0m\n\n4km warm up at a conversational pace (no faster than 4:55/km)\n\n
 *                 5km at 4:00/km (3:50-4:10/km), 150s walking rest\n\n3km cool down ...\n\n📲 View in the Runna app: ..."
 * Completed events are rewritten by Runna with "📊 Summary:" (distance, time, avg pace), the original
 * description under "📋 Description:", laps, and a link containing "activityId=garmin-<id>".
 */
import type { RunnaSegment } from "@/db/schema";

export type ParsedRunna = {
  kind: string;
  title: string;
  distanceKm: number | null;
  durationMin: number | null;
  durationMaxMin: number | null;
  easyPaceLimit: string | null;
  segments: RunnaSegment[];
  completed: boolean;
  garminActivityId: number | null;
  actual: { distanceKm?: number; time?: string; avgPace?: string; laps?: { km: number; pace: string }[] } | null;
  confident: boolean; // false → worth an LLM pass
};

const KINDS: [RegExp, string][] = [
  [/long run/i, "long"],
  [/easy run|recovery run/i, "easy"],
  [/tempo/i, "tempo"],
  [/threshold/i, "threshold"],
  [/interval|repeats|fartlek|hill|broken|over.?unders?|pyramid|ladder|cruise|progression|strides/i, "intervals"],
  [/race|marathon|half/i, "race"],
  [/stretch|mobility|stability/i, "stretch"],
  [/strength/i, "strength"],
];

function kindOf(...texts: string[]): string {
  for (const t of texts) for (const [re, k] of KINDS) if (re.test(t)) return k;
  return "other";
}

/** "1h10m" → 70, "55m" → 55, "1h0m" → 60 */
function minutes(s: string): number | null {
  const m = s.trim().match(/^(?:(\d+)h)?(?:(\d+)m)?$/);
  if (!m || (!m[1] && !m[2])) return null;
  return Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0);
}

function distanceKm(s: string): number | undefined {
  const m = s.match(/^(\d+(?:\.\d+)?)\s*(km|m)\b/);
  if (!m) return undefined;
  return m[2] === "km" ? Number(m[1]) : Number(m[1]) / 1000;
}

function parseLine(line: string, reps?: number): RunnaSegment | null {
  const label = line.replace(/^[•\-\s]+/, "").trim();
  if (!label || /^-+$/.test(label)) return null;
  const seg: RunnaSegment = { label };
  if (reps) seg.reps = reps;
  const km = distanceKm(label);
  if (km !== undefined) seg.km = km;
  const mins = label.match(/^(\d+)\s*min/);
  if (mins) seg.minutes = Number(mins[1]);
  const pace = label.match(/at (\d+:\d{2})\/km(?:\s*\((\d+:\d{2})-(\d+:\d{2})\/km\))?/);
  if (pace) {
    seg.pace = pace[1];
    if (pace[2]) { seg.paceMin = pace[2]; seg.paceMax = pace[3]; }
    seg.effort = "hard";
  }
  if (/conversational|easy/i.test(label)) seg.effort = "easy";
  const rest = label.match(/(\d+s? (?:walking|standing|jogging)? ?rest)/i);
  if (rest) seg.rest = rest[1].replace(/\s+/g, " ").trim();
  return seg;
}

export function parseRunna(title: string, description: string | null | undefined): ParsedRunna {
  const desc = (description ?? "").replace(/\r/g, "");
  const garmin = desc.match(/activityId=garmin-(\d+)/);
  const completed = /📊 Summary:/.test(desc) || Boolean(garmin);

  let actual: ParsedRunna["actual"] = null;
  if (completed) {
    const d = desc.match(/Distance:\s*([\d.]+)\s*km/i);
    const t = desc.match(/Time:\s*([\d:]+)/i);
    const p = desc.match(/Avg Pace:\s*([\d:]+)\s*\/km/i);
    const lapText = desc.split("♻️ Laps:")[1]?.split("📲")[0] ?? "";
    const laps = [...lapText.matchAll(/([\d.]+)\s*km\s*@\s*(\d+:\d{2})\s*\/km/g)].map((m) => ({ km: Number(m[1]), pace: m[2] }));
    actual = { distanceKm: d ? Number(d[1]) : undefined, time: t?.[1], avgPace: p?.[1], ...(laps.length ? { laps } : {}) };
  }

  // The plan text: after "📋 Description:" on completed events, otherwise the whole description;
  // drop the app link and (on completed events) the laps.
  let plan = completed ? (desc.split("📋 Description:")[1] ?? "") : desc;
  plan = plan.split("📲")[0].split("♻️ Laps:")[0].trim();

  const blocks = plan.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  let header = "";
  if (blocks[0] && /•/.test(blocks[0]) && !/^\d/.test(blocks[0])) header = blocks.shift()!;

  const headerParts = header.split("•").map((s) => s.trim());
  const headerKm = headerParts.find((p) => /^\d+(\.\d+)?km$/.test(p));
  const durationPart = headerParts.find((p) => /\d+[hm]/.test(p) && !/km$/.test(p));
  const [dMin, dMax] = (durationPart ?? "").split("-").map((s) => minutes(s));
  // "Tempo 5km • 12km": the number after "•" (or in brackets) is the whole run. A bare "5km" in the name
  // can be just the main block (completed events lose the "• 12km"), so the structure wins when it adds up to more.
  const totalKm = title.match(/•\s*(\d+(?:\.\d+)?)km/) ?? title.match(/\((\d+(?:\.\d+)?)km\)/);
  const nameKm = title.match(/(\d+(?:\.\d+)?)km/);

  const segments: RunnaSegment[] = [];
  const stretchish = /^stretch|strength/i.test(headerParts[0] ?? "");
  if (!stretchish) {
    for (const block of blocks) {
      const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
      const repsHead = lines[0]?.match(/^(\d+) reps of:|^Repeat the following (\d+)x:/i);
      if (repsHead) {
        const reps = Number(repsHead[1] ?? repsHead[2]);
        for (const l of lines.slice(1)) { const s = parseLine(l, reps); if (s) segments.push(s); }
      } else {
        for (const l of lines) {
          // a lone rest line ("90s walking rest") after a repeat block attaches to the previous segment
          if (/^\d+s .*rest$/i.test(l) && segments.length) { segments[segments.length - 1].rest ??= l; continue; }
          const s = parseLine(l);
          if (s && (s.km !== undefined || s.minutes !== undefined || s.pace)) segments.push(s);
        }
      }
    }
  }

  const easyLimit = plan.match(/no faster than (\d+:\d{2})\/km/);
  // Completed events lose Runna's "Intervals • 12km" header, so a title like "Broken Miles" says nothing:
  // fall back to the structure (any block at a set pace is a quality session).
  let kind = kindOf(headerParts[0] ?? "", title, plan);
  if (kind === "other" && segments.some((s) => s.effort === "hard")) kind = segments.some((s) => s.reps && s.effort === "hard") ? "intervals" : "tempo";
  const segKm = segments.reduce((t, s) => t + (s.km ?? 0) * (s.reps ?? 1), 0);
  const confident = stretchish || kind === "stretch" || segments.length > 0;

  return {
    kind,
    title: title.replace(/^[^\p{L}\d]+/u, "").replace(/\s*•.*$/, "").trim(),
    distanceKm: headerKm ? Number(headerKm.replace("km", ""))
      : totalKm ? Number(totalKm[1])
      : Math.max(nameKm ? Number(nameKm[1]) : 0, Math.round(segKm * 10) / 10) || null,
    durationMin: dMin ?? null,
    durationMaxMin: dMax ?? dMin ?? null,
    easyPaceLimit: easyLimit?.[1] ?? null,
    segments,
    completed,
    garminActivityId: garmin ? Number(garmin[1]) : null,
    actual,
    confident,
  };
}

/** Quality = anything with paces faster than easy. Used for day-type nutrition and back-off rules. */
export function isQuality(kind: string): boolean {
  return ["tempo", "threshold", "intervals", "race"].includes(kind);
}

/** One-line summary for the Today card and the coach context. */
export function describe(p: Pick<ParsedRunna, "segments" | "easyPaceLimit" | "distanceKm">): string {
  if (!p.segments.length) return p.distanceKm ? `${p.distanceKm} km` : "";
  return p.segments
    .map((s) => {
      const dist = s.km !== undefined ? (s.km < 1 ? `${Math.round(s.km * 1000)}m` : `${s.km}km`) : s.minutes ? `${s.minutes}min` : "";
      const pace = s.pace ? ` @ ${s.pace}${s.paceMin ? ` (${s.paceMin}-${s.paceMax})` : ""}` : s.effort === "easy" ? " easy" : "";
      return `${s.reps ? `${s.reps}× ` : ""}${dist}${pace}`;
    })
    .join(", ");
}

const sec = (p: string) => { const [m, s] = p.split(":").map(Number); return m * 60 + s; };
const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, "0")}`;

/** Pure: how the hard reps went against Runna's target paces, from the laps Runna writes on the completed event. */
export function repReview(segments: RunnaSegment[], laps: { km: number; pace: string }[] | undefined) {
  if (!laps?.length) return [];
  const used = new Set<number>();
  const out: { km: number; target: string; planned: number; done: number; onPace: number; slow: number; fast: number; range: string }[] = [];
  for (const s of segments) {
    if (s.effort !== "hard" || !s.km || !s.pace) continue;
    const planned = s.reps ?? 1;
    const lo = sec(s.paceMin ?? s.pace) - 3, hi = sec(s.paceMax ?? s.pace) + 3;
    const paces: number[] = [];
    // Claim laps of the same length (within 6%), in order, one per planned rep.
    laps.forEach((l, j) => {
      if (paces.length < planned && !used.has(j) && Math.abs(l.km - s.km!) / s.km! <= 0.06) { used.add(j); paces.push(sec(l.pace)); }
    });
    if (!paces.length) continue;
    out.push({
      km: s.km, target: s.pace, planned, done: paces.length,
      onPace: paces.filter((t) => t >= lo && t <= hi).length, slow: paces.filter((t) => t > hi).length, fast: paces.filter((t) => t < lo).length,
      range: paces.length > 1 ? `${fmt(Math.min(...paces))}-${fmt(Math.max(...paces))}` : fmt(paces[0]),
    });
  }
  return out;
}
