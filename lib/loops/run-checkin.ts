/**
 * C6: the 10-second check-in after a run syncs from Garmin, and shoe mileage. Pure.
 */
export type Legs = "fresh" | "ok" | "heavy";
export type Fuel = "none" | "gel" | "drink" | "both";
export type Niggle = "none" | "little" | "yes";
export type RunCheckIn = {
  rpe: number | null; legs: Legs | null;
  fuel: Fuel | null; fuelG: number | null; gut: number | null;
  shoe: string | null; backpack: boolean | null;
  niggle: Niggle | null; niggleWhere: string; changesGait: boolean | null;
  /** N6: the gel or drink used (GUT_PRODUCTS key), for the products table. */
  product?: string | null;
};
export const EMPTY_RUN_CHECKIN: RunCheckIn = { rpe: null, legs: null, fuel: null, fuelG: null, gut: null, shoe: null, backpack: null, niggle: null, niggleWhere: "", changesGait: null, product: null };

/** The questions still open (gut only after fuelling, where only for a niggle). */
export function openQuestions(c: RunCheckIn): string[] {
  const q: string[] = [];
  if (c.rpe == null) q.push("rpe");
  if (c.legs == null) q.push("legs");
  if (c.fuel == null) q.push("fuel");
  if (c.fuel && c.fuel !== "none" && c.gut == null) q.push("gut");
  if (c.shoe == null) q.push("shoe");
  if (c.backpack == null) q.push("backpack");
  if (c.niggle == null) q.push("niggle");
  return q;
}

/** Session load: RPE × minutes (Foster's session-RPE), alongside Garmin's load in the weekly view. */
export const sessionLoad = (rpe: number | null, minutes: number | null) => (rpe && minutes ? Math.round(rpe * minutes) : null);

export type Shoe = { name: string; role: string; startKm: number; retireKm: [number, number]; race?: boolean };
/** GT's rotation (season checklist). Retirement ranges are typical for each model's foam. */
export const SHOES: Shoe[] = [
  { name: "Endorphin Speed 5", role: "intervals and tempo", startKm: 0, retireKm: [600, 800] },
  { name: "Novablast 6", role: "easy", startKm: 0, retireKm: [700, 900] },
  { name: "Endorphin Azura", role: "easy, long and travel", startKm: 0, retireKm: [700, 900] },
  { name: "Adios Pro 4", role: "race pace and race day", startKm: 0, retireKm: [300, 450], race: true },
];

export type ShoeRun = { shoe: string; km: number; date: string; racePace: boolean };
export type ShoeStatus = { shoe: Shoe; km: number; state: "ok" | "near" | "retire"; note: string | null };

export function shoeStatus(shoes: Shoe[], runs: ShoeRun[], today: string, raceDate: string): ShoeStatus[] {
  const weeksToRace = (Date.parse(raceDate) - Date.parse(today)) / (7 * 864e5);
  return shoes.map((s) => {
    const km = Math.round(s.startKm + runs.filter((r) => r.shoe === s.name).reduce((t, r) => t + r.km, 0));
    const state = km >= s.retireKm[1] ? "retire" : km >= s.retireKm[0] - 50 ? "near" : "ok";
    let note = state === "retire" ? `${s.name}: ${km} km, past its ${s.retireKm[1]} km range. Time for a new pair.`
      : state === "near" ? `${s.name}: ${km} km, nearing its ${s.retireKm[0]}-${s.retireKm[1]} km range. Order the next pair.` : null;
    if (s.race && weeksToRace <= 4 && weeksToRace > 0 && !runs.some((r) => r.shoe === s.name && r.racePace)) {
      note = `${s.name} hasn't been used at race pace yet, with ${Math.ceil(weeksToRace)} weeks to go. Use it in the next marathon-pace session.`;
    }
    return { shoe: s, km, state, note };
  });
}

/** The shoe to suggest for a run type: Speed for quality, Azura for long, Novablast for easy, never the same as yesterday. */
export function suggestShoe(kind: string, yesterday: string | null, shoes: Shoe[] = SHOES): string | null {
  const pref = ["tempo", "intervals", "threshold"].includes(kind) ? ["Endorphin Speed 5", "Adios Pro 4"]
    : kind === "race" ? ["Adios Pro 4"] : kind === "long" ? ["Endorphin Azura", "Novablast 6"] : ["Novablast 6", "Endorphin Azura"];
  return pref.find((n) => n !== yesterday && shoes.some((s) => s.name === n)) ?? null;
}
