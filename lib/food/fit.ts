/**
 * N3: make the day's meal plan add up. The nutrition plan says "meal plans should total within ±5% of the target",
 * so after the menu picks, this chooses the combination of options closest to the day's carbs and protein, then closes
 * any gap with portions, starch first (an extra fist of rice or pasta at dinner, more grains at lunch, toast at
 * breakfast), then fruit, juice and honey. Pure and deterministic. Every add-on is nut-free.
 */
export type FitRow = {
  key: string; logged: boolean; carbsG: number; proteinG: number;
  options: { carbsG: number | null; proteinG: number | null }[];
};
export type Extra = { row: string; label: string; carbsG: number; proteinG: number };
export type Fit = {
  /** Index of the chosen option per row (-1 when logged or no options). */
  choice: number[];
  extras: Extra[];
  totals: { carbsG: number; proteinG: number };
  target: { carbsG: number; proteinG: [number, number] };
  /** Plan carbs vs target, e.g. -0.02 for 2% under. */
  carbsOff: number;
  within: boolean;
};

const TOL = 0.05;

/** Portions to add, best first (starch first). "max" is per day. */
const UP: (Extra & { max: number })[] = [
  { row: "dinner", label: "+1 fist of rice, pasta or potatoes", carbsG: 42, proteinG: 4, max: 2 },
  { row: "lunch", label: "+ extra grains or sweet potato", carbsG: 30, proteinG: 2, max: 1 },
  { row: "breakfast", label: "+ 1 slice of white toast with honey", carbsG: 30, proteinG: 3, max: 2 },
  { row: "snack", label: "+ a banana", carbsG: 25, proteinG: 1, max: 1 },
  { row: "lunch", label: "+ 250 ml orange juice", carbsG: 26, proteinG: 1, max: 1 },
  { row: "snack", label: "+ 1 tbsp honey (on rice cakes or toast)", carbsG: 17, proteinG: 0, max: 1 },
  { row: "breakfast", label: "+ 1 tbsp honey", carbsG: 17, proteinG: 0, max: 1 },
];
const DOWN: (Extra & { max: number; needs: number })[] = [
  { row: "dinner", label: "1 fist less starch", carbsG: -42, proteinG: -4, max: 2, needs: 100 },
  { row: "lunch", label: "one base instead of two", carbsG: -35, proteinG: -2, max: 1, needs: 90 },
];
const PROTEIN_UP: (Extra & { max: number })[] = [
  { row: "snack", label: "+ 150 g skyr", carbsG: 6, proteinG: 16, max: 1 },
  { row: "lunch", label: "+ extra chicken", carbsG: 0, proteinG: 25, max: 1 },
  { row: "dinner", label: "+ 2 eggs or 100 g cottage cheese", carbsG: 2, proteinG: 12, max: 1 },
];

export function fitDay(rows: FitRow[], carbsTarget: number, protein: [number, number]): Fit {
  const pMid = (protein[0] + protein[1]) / 2;
  const open = rows.map((r, i) => (!r.logged && r.options.length ? i : -1)).filter((i) => i >= 0);
  const fixed = (r: FitRow) => ({ c: r.carbsG, p: r.proteinG });
  const opt = (r: FitRow, j: number) => ({ c: r.options[j].carbsG ?? r.carbsG, p: r.options[j].proteinG ?? r.proteinG });

  // 1. The combination of options (best 3 per row) closest to the targets, preferring each row's top pick.
  let best: number[] = rows.map((r, i) => (open.includes(i) ? 0 : -1));
  let bestCost = Infinity;
  const walk = (k: number, choice: number[]) => {
    if (k === open.length) {
      let c = 0, p = 0;
      rows.forEach((r, i) => { const v = choice[i] >= 0 ? opt(r, choice[i]) : fixed(r); c += v.c; p += v.p; });
      const cost = Math.abs(c - carbsTarget) / carbsTarget + Math.max(0, Math.abs(p - pMid) - (protein[1] - protein[0]) / 2) / pMid
        + 0.03 * choice.reduce((s, j) => s + Math.max(0, j), 0);
      if (cost < bestCost - 1e-9) { bestCost = cost; best = [...choice]; }
      return;
    }
    const i = open[k];
    for (let j = 0; j < Math.min(3, rows[i].options.length); j++) { choice[i] = j; walk(k + 1, choice); }
  };
  walk(0, rows.map(() => -1));

  let c = 0, p = 0;
  rows.forEach((r, i) => { const v = best[i] >= 0 ? opt(r, best[i]) : fixed(r); c += v.c; p += v.p; });
  const extras: Extra[] = [];
  const openKeys = new Set(rows.filter((r) => !r.logged).map((r) => r.key));
  const rowCarbs = (key: string) => { const i = rows.findIndex((r) => r.key === key); return i < 0 ? 0 : best[i] >= 0 ? opt(rows[i], best[i]).c : rows[i].carbsG; };
  const used = (e: Extra) => extras.filter((x) => x.label === e.label && x.row === e.row).length;
  const add = (e: Extra) => { extras.push({ row: e.row, label: e.label, carbsG: e.carbsG, proteinG: e.proteinG }); c += e.carbsG; p += e.proteinG; };

  // 2. Protein first, since its add-ons carry a few carbs.
  for (const e of PROTEIN_UP) if (p < protein[0] && openKeys.has(e.row) && used(e) < e.max) add(e);

  // 3. Carbs: add portions while under, never past +5%; take them away while over.
  for (let pass = 0; pass < 4 && c < carbsTarget * (1 - TOL / 2); pass++) {
    for (const e of UP) {
      if (c >= carbsTarget * (1 - TOL / 2)) break;
      if (!openKeys.has(e.row) || used(e) >= e.max || c + e.carbsG > carbsTarget * (1 + TOL)) continue;
      add(e);
    }
  }
  for (const e of DOWN) {
    while (c > carbsTarget * (1 + TOL) && openKeys.has(e.row) && used(e) < e.max && rowCarbs(e.row) + extras.filter((x) => x.row === e.row).reduce((s, x) => s + x.carbsG, 0) >= e.needs) add(e);
  }

  const carbsOff = Math.round(((c - carbsTarget) / carbsTarget) * 1000) / 1000;
  return {
    choice: best, extras, totals: { carbsG: Math.round(c), proteinG: Math.round(p) },
    target: { carbsG: carbsTarget, proteinG: protein }, carbsOff, within: Math.abs(carbsOff) <= TOL,
  };
}
