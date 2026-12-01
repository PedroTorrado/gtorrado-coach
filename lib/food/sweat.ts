/**
 * N5: sweat-rate test and the fluid and sodium plan built from it. Pure.
 * Rate (L/h) = (weight before − weight after + fluid drunk) / hours. Losing up to ~2% of body weight costs
 * little performance, so the plan only replaces what goes beyond that. GT dislikes carrying water: fountains,
 * gels that need less water, and a soft flask only beyond ~25 km.
 */
export function sweatRate(x: { beforeKg: number; afterKg: number; fluidMl: number; minutes: number }): number | null {
  if (x.minutes < 30 || x.beforeKg <= 0 || x.afterKg <= 0) return null;
  const loss = x.beforeKg - x.afterKg + x.fluidMl / 1000;
  if (loss <= 0 || loss > 5) return null;
  return Math.round((loss / (x.minutes / 60)) * 100) / 100;
}

/** Typical sweat sodium (mg per litre); a lab sweat test would give GT's own number. */
export const SWEAT_SODIUM_MG_L = 900;

export type FluidPlan = { lossL: number; drinkMlPerH: number; sodiumMgPerH: number; carry: string; lines: string[] };

export function fluidPlan(rateLph: number, weightKg: number, minutes: number, label: string): FluidPlan {
  const h = minutes / 60;
  const lossL = Math.round(rateLph * h * 10) / 10;
  const allowL = 0.02 * weightKg;
  const needL = Math.max(0, lossL - allowL);
  const drinkMlPerH = Math.min(800, Math.round((needL / h) * 1000 / 50) * 50);
  // Replace roughly half the sodium lost, within the usual 300-1000 mg/h range.
  const sodiumMgPerH = Math.min(1000, Math.max(300, Math.round((rateLph * SWEAT_SODIUM_MG_L * 0.5) / 50) * 50));
  const km = minutes / 5.5;
  const carry = drinkMlPerH === 0 ? "No water needed: the loss stays under 2% of your weight."
    : km <= 25 ? "No bottle: plan a route past a fountain (or a shop) at about halfway."
      : "Soft flask (~500 ml) with an electrolyte tab, refilled at a fountain or shop.";
  const lines = [
    `${label}: about ${lossL} L of sweat over ${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, "0")}.`,
    drinkMlPerH ? `Drink about ${drinkMlPerH} ml an hour, in small sips (${Math.round(drinkMlPerH / 4 / 10) * 10} ml every 15 min).` : "Drinking to thirst is enough.",
    `Sodium about ${sodiumMgPerH} mg an hour: electrolyte tabs or salted gels.`,
    carry,
  ];
  return { lossL, drinkMlPerH, sodiumMgPerH, carry, lines };
}

/** London: water stations every ~3 miles, so the plan turns into cups per station. */
export function londonPlan(rateLph: number, weightKg: number, goalSecs: number) {
  const p = fluidPlan(rateLph, weightKg, goalSecs / 60, "London at goal pace");
  const stations = 8;
  const perStation = p.drinkMlPerH ? Math.round(((p.drinkMlPerH * goalSecs) / 3600 / stations) / 10) * 10 : 0;
  return { ...p, lines: [...p.lines.slice(0, 3), perStation ? `About ${perStation} ml at each of the ~${stations} water stations; skip the first if you're not thirsty.` : "Sip at the stations when thirsty."] };
}
