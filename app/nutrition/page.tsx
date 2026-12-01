import { CoachNotes, Stat, Stats } from "@/components/dash";
import { getMetrics } from "@/lib/metrics";
import { FoodNow } from "@/components/meals";
import { getFood } from "@/lib/dash/food";
import { mealsOn, menu as loadMenu } from "@/lib/meals";
import { shortDate, weekdayShort } from "@/lib/weeks";
import { UpdatedAt } from "@/components/service-worker";
import { loopSettings, mealCheckData } from "@/lib/loops/load";
import { FoodInsights } from "@/components/food-insights";
import { drinkInsight, gutTable, redsState, sweatRuns, sweatTests } from "@/lib/food/load";
import { fuelPlan } from "@/lib/food/gut-plan";
import { caffeine } from "@/lib/food/drinks";
import { planWeek } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function Food() {
  const d = await getFood();
  const [meals, menu, m, settings] = await Promise.all([mealsOn(d.today), loadMenu(), getMetrics(d.today), loopSettings()]);
  // N1: adherence is the headline (meals as planned, protein servings), grams second.
  const checks = await mealCheckData(d.today, 24 * 60 - 1, settings.mealChecks === "off" ? "recap" : settings.mealChecks).catch(() => null);
  const w = m.weight;
  const t = d.week[0];
  // Phase 4: gut training (N6), sweat rate (N5), caffeine and drinks (N8), the fuelling check (N4).
  const [gut, tests, runs, drinks, reds] = await Promise.all([
    gutTable(d.today).catch(() => []), sweatTests().catch(() => []), sweatRuns(d.today).catch(() => []),
    drinkInsight(d.today).catch(() => null), redsState(d.today, m).catch(() => null),
  ]);
  const week = planWeek(d.today);
  const longWeek = d.nextLong ? planWeek(d.nextLong.date) : week;
  const longMin = d.nextLong?.distanceKm ? Math.round(d.nextLong.distanceKm * 5.6) : null;
  const plan = longMin ? fuelPlan(longMin, longWeek) : null;
  const sweat = tests[0] ?? null;
  const goal = m.targets.marathon.find((x) => x.key === "goal")?.secs ?? 10200;
  const caf = caffeine(w.forTargets, m.wake.weekdayMin != null ? (m.wake.weekdayMin - m.targets.sleepH * 60 - m.targets.fallAsleepMin + 1440) % 1440 : null);
  return (
    <div className="space-y-3 pb-6">
      <header>
        <h1 className="large-title">Food</h1>
        <p className="muted text-sm">Fuelling for the plan · no nuts</p>
      </header>

      {checks?.adherence && (
        <section className="card !py-3 flex items-baseline justify-between gap-2 text-sm">
          <span className="eyebrow !text-[11px]">Today so far</span><span className="font-semibold tabular-nums">{checks.adherence}</span>
        </section>
      )}

      <FoodNow date={d.today} meals={meals} menu={menu} carbsTarget={d.week[0].carbs} proteinTarget={[130, 150]} />

      <CoachNotes date={d.today} items={d.notes} tab="nutrition" />

      <Stats>
        <Stat label="Carbs today" value={`${t.carbs[0]}${t.carbs[1] !== t.carbs[0] ? `-${t.carbs[1]}` : ""} g`} sub={t.typeLabel} />
        <Stat label="Protein" value="130-150 g" sub="4 meals of ~35 g" />
        <Stat label="Weight" value={w.latest ? `${w.avg7 ?? w.latest.kg} kg` : "–"} tone={w.stale ? "warn" : undefined}
          sub={w.latest ? `${w.avg7 !== null ? "7-day average" : `${w.latest.source}, ${shortDate(w.latest.date)}`}${w.stale ? `: last weighed ${w.daysSince} days ago` : ""}` : `targets assume ${w.forTargets} kg`} />
        <Stat label="Next long run" value={d.nextLong ? weekdayShort(d.nextLong.date) : "–"} sub={d.nextLong ? `${shortDate(d.nextLong.date)}${d.nextLong.distanceKm ? ` · ${d.nextLong.distanceKm} km` : ""}` : "none in the next week"} />
      </Stats>

      <section className="card space-y-2">
        <h2>Carbs, next 7 days</h2>
        <p className="muted text-xs">Target grams per day, set by the run plan</p>
        <ul className="space-y-1 text-sm">
          {d.week.map((x) => (
            <li key={x.date} className="flex justify-between gap-3">
              <span className="w-12 shrink-0 muted">{x.label}</span>
              <span className="min-w-0 flex-1 truncate">{x.typeLabel}{x.run ? ` · ${x.run}` : ""}</span>
              <span className="tabular-nums">{x.carbs[0]}{x.carbs[1] !== x.carbs[0] ? `-${x.carbs[1]}` : ""} g</span>
            </li>
          ))}
        </ul>
      </section>

      <FoodInsights week={week} nextLong={d.nextLong} longMin={longMin} plan={plan} gut={gut} sweat={sweat} runs={runs} weightKg={w.forTargets} goal={goal} caf={caf} drinks={drinks} reds={reds?.last ?? null} />

      <p className="muted text-xs">Not medical advice.</p>
      <UpdatedAt at={new Date().toISOString()} />
    </div>
  );
}
