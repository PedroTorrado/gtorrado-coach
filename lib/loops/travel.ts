/**
 * C3: travel days and clashes. Scans the next 14 days of calendar events, de-duplicates trips, reads the transport
 * mode and departure time from the event, and sets each departure day against that day's Runna run:
 *  - no time found: ask with chips;
 *  - a morning run before a later departure is not a clash: it becomes a travel-day plan;
 *  - a real clash gets 2-3 options as a card: keep 48 h between quality sessions and the long run, never stack
 *    two hard days, and move Runna sessions rather than delete them.
 * Pure. Runna has no API, so an accepted option says exactly what to change in Runna, with a "Done in Runna" tick.
 */
export type CalEvent = { id: string; calendar: string; title: string; description: string | null; location: string | null; startDate: string; endDate: string; startAt: string | null; allDay: boolean };
export type PlannedRun = { date: string; title: string; kind: string; km: number | null };
export type Mode = "train" | "flight" | "car" | "trip";
export type Trip = { key: string; title: string; mode: Mode; date: string; endDate: string; departMin: number | null; ids: string[] };

export type TravelOption = { key: string; label: string; runna: string[] };
export type TravelPlan =
  | { kind: "ask-time"; trip: Trip }
  | { kind: "travel-day"; trip: Trip; run: PlannedRun | null; lines: string[] }
  | { kind: "clash"; trip: Trip; run: PlannedRun; options: TravelOption[] };

const HARD = ["tempo", "intervals", "threshold", "race", "long"];
const TRAVELISH = /eurostar|train|rail|flight|fly|flying|airport|✈|🚆|🚄|✈️|\bBA ?\d|easyjet|ryanair|\bTAP\b|drive to|road trip|ferry|trip|viagem/i;

export function modeOf(text: string): Mode {
  if (/eurostar|train|rail|lner|gwr|avanti|tgv|🚆|🚄/i.test(text)) return "train";
  if (/flight|fly|flying|airport|✈|\bBA ?\d|\bEZY|easyjet|ryanair|\bTAP\b|\bLHR\b|\bLGW\b|\bSTN\b|\bLCY\b/i.test(text)) return "flight";
  if (/\bdrive|\bcar\b|road trip/i.test(text)) return "car";
  return "trip";
}
const MODE_WORD: Record<Mode, string> = { train: "train", flight: "flight", car: "drive", trip: "departure" };

const londonMin = (iso: string) => {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(iso));
  return Number(p.find((x) => x.type === "hour")!.value) % 24 * 60 + Number(p.find((x) => x.type === "minute")!.value);
};

/** "Eurostar 18:01", "dep 7.40", "flight 16h25" → minutes after midnight. */
export function timeIn(text: string): number | null {
  const m = text.match(/\b([01]?\d|2[0-3])[:.h]([0-5]\d)\b/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\b(flight|flights|train|eurostar|trip|to|the)\b/g, " ").replace(/\s+/g, " ").trim();

/** Trips from the travel calendar (and travel-looking primary events), one per departure: duplicates merged. */
export function tripsFrom(events: CalEvent[]): Trip[] {
  const out: Trip[] = [];
  for (const e of events) {
    if (e.calendar !== "travel" && !(e.calendar === "primary" && TRAVELISH.test(`${e.title} ${e.description ?? ""}`))) continue;
    const text = `${e.title} ${e.description ?? ""} ${e.location ?? ""}`;
    const departMin = !e.allDay && e.startAt ? londonMin(e.startAt) : timeIn(text);
    const key = `${e.startDate}:${norm(e.title).split(" ").slice(0, 2).join(" ")}`;
    const dup = out.find((t) => t.date === e.startDate && (t.key === key || norm(t.title).includes(norm(e.title)) || norm(e.title).includes(norm(t.title))));
    if (dup) {
      dup.ids.push(e.id);
      if (dup.departMin == null && departMin != null) dup.departMin = departMin;
      if (dup.mode === "trip") dup.mode = modeOf(text);
      if (e.endDate > dup.endDate) dup.endDate = e.endDate;
      continue;
    }
    out.push({ key, title: e.title, mode: modeOf(text), date: e.startDate, endDate: e.endDate, departMin, ids: [e.id] });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const dayName = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** Minutes the run takes, door to door with a shower: ~5 min/km plus 30. */
const runMinutes = (r: PlannedRun) => Math.round((r.km ?? 10) * 5) + 30;

/** The plan for each trip's departure day. `runs`: Runna's runs for the 14 days (and a few after). */
export function travelPlans(trips: Trip[], runs: PlannedRun[]): TravelPlan[] {
  return trips.map((trip): TravelPlan => {
    const run = runs.find((r) => r.date === trip.date && !["stretch", "strength"].includes(r.kind)) ?? null;
    if (trip.departMin == null) return { kind: "ask-time", trip };
    const next = runs.find((r) => r.date > trip.date && r.date <= addDays(trip.endDate, 0) && !["stretch", "strength"].includes(r.kind));
    // Morning run (done by ~07:30) and the departure at least 3 h after it: a travel-day plan.
    const latestStart = trip.departMin - (run ? runMinutes(run) : 0) - 90;
    if (!run || (trip.departMin >= 12 * 60 && latestStart >= 5 * 60 + 30)) {
      const late = trip.departMin >= 17 * 60;
      const lines = [
        run ? `${run.title} stays this morning${HARD.includes(run.kind) ? ", then a carb + protein recovery breakfast" : ""}.` : null,
        `Food for the ${MODE_WORD[trip.mode]}: a carb + protein snack, water and an electrolyte tab. Cap drinks at 2-3.`,
        next ? `Pack kit for ${next.title} on ${dayName(next.date)}${trip.mode === "flight" ? " in your hand luggage" : ""}.` : null,
        late ? "Late arrival: keep dinner moderate and protect sleep. Tomorrow's run can start an hour later." : null,
      ].filter((l): l is string => Boolean(l));
      return { kind: "travel-day", trip, run, lines };
    }
    // A real clash: options that keep 48 h between hard sessions and never stack two hard days.
    const hard = (d: string) => runs.some((r) => r.date === d && HARD.includes(r.kind));
    const options: TravelOption[] = [];
    const early = trip.departMin - runMinutes(run) - 90;
    if (early >= 5 * 60) options.push({ key: "early", label: `Run ${run.title} ${dayName(run.date)} ${clock(early)}, before the ${clock(trip.departMin)} ${MODE_WORD[trip.mode]}`, runna: [] });
    const before = addDays(run.date, -1), after = addDays(run.date, 1);
    const hardElse = (d: string) => d !== run.date && hard(d);
    const canMoveTo = (d: string) => !hardElse(d) && !hardElse(addDays(d, -1)) && !hardElse(addDays(d, 1));
    if (HARD.includes(run.kind)) {
      if (canMoveTo(after)) options.push({ key: "later", label: `Move ${run.title} to ${dayName(after)}; ${dayName(run.date)} rest or 30 min easy`, runna: [`Move "${run.title}" from ${dayName(run.date)} ${run.date.slice(8)} to ${dayName(after)} ${after.slice(8)}.`, ...runnaSwap(runs, after, run.date)] });
      if (canMoveTo(before)) options.push({ key: "earlier", label: `Move ${run.title} to ${dayName(before)}`, runna: [`Move "${run.title}" from ${dayName(run.date)} ${run.date.slice(8)} to ${dayName(before)} ${before.slice(8)}.`, ...runnaSwap(runs, before, run.date)] });
    } else {
      options.push({ key: "short", label: `Easy ${Math.min(8, Math.round(run.km ?? 8))} km at the destination instead`, runna: [`Shorten "${run.title}" to ${Math.min(8, Math.round(run.km ?? 8))} km and run it after you arrive.`] });
    }
    if (!options.length) options.push({ key: "skip-easy", label: `${dayName(run.date)}: rest, keep the week's other runs as planned`, runna: [`Leave "${run.title}" unticked in Runna; don't make it up later.`] });
    return { kind: "clash", trip, run, options: options.slice(0, 3) };
  });
}

/** A run already on the target day swaps places with the moved session. */
function runnaSwap(runs: PlannedRun[], to: string, from: string): string[] {
  const there = runs.find((r) => r.date === to && !["stretch", "strength"].includes(r.kind));
  return there ? [`Move "${there.title}" to ${dayName(from)} ${from.slice(8)}.`] : [];
}
