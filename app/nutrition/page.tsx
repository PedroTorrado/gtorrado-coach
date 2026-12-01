import { CoachNotes, Stat, Stats } from "@/components/dash";
import { getMetrics } from "@/lib/metrics";
import { FoodNow } from "@/components/meals";
import { getFood } from "@/lib/dash/food";
import { mealsOn, menu as loadMenu } from "@/lib/meals";
import { shortDate, weekdayShort } from "@/lib/weeks";
import { UpdatedAt } from "@/components/service-worker";
import { loopSettings, mealCheckData } from "@/lib/loops/load";
import { Fold } from "@/components/today-v2";
import { SweatTestForm } from "@/components/insight";
import { drinkInsight, gutTable, redsState, sweatRuns, sweatTests } from "@/lib/food/load";
import { fuelPlan, gutTarget } from "@/lib/food/gut-plan";
import { fluidPlan, londonPlan } from "@/lib/food/sweat";
import { caffeine } from "@/lib/food/drinks";
import { planWeek } from "@/lib/dates";
import { clock } from "@/lib/metrics/defs";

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

      <Fold title="Gut training" sub={`${gutTarget(week)} g an hour this block`}>
        <div className="space-y-2 text-sm">
          {plan && d.nextLong ? (
            <p><span className="font-medium">{weekdayShort(d.nextLong.date)} long run ({d.nextLong.distanceKm} km, ~{Math.floor(plan ? longMin! / 60 : 0)} h {String(longMin! % 60).padStart(2, "0")}):</span> {plan.count} × {plan.product.name} ({plan.totalG} g, {plan.gph} g/h) at {plan.times.map((x) => `${x}`).join(", ")} min.</p>
          ) : <p className="muted">No long run over 90 minutes in the next week.</p>}
          <p className="muted text-xs">Building 40 → 60 → 80 → 90 g/h across the block. Nut-free products only; label-check every new batch for traces.</p>
          {gut.length > 0 ? (
            <ul className="divide-y divide-[var(--line)]">
              {gut.map((g) => <li key={g.key} className="flex justify-between gap-3 py-1.5"><span>{g.name} <span className="muted text-xs">{g.runs} run{g.runs === 1 ? "" : "s"}</span></span><span className={`tabular-nums ${g.avgGut >= 8 ? "text-good" : g.avgGut < 6 ? "text-warn" : ""}`}>gut {g.avgGut}/10</span></li>)}
            </ul>
          ) : <p className="muted text-xs">Products and gut scores from your run check-ins show here.</p>}
          <p className="text-xs">Pick the race gel by mid-February, then use it on every big long run.</p>
        </div>
      </Fold>

      <Fold title="Hydration" sub={sweat ? `${sweat.rateLph} L/h sweat rate` : "sweat test to do"}>
        <div className="space-y-3 text-sm">
          {sweat ? (
            <>
              <p className="muted text-xs">From your test on {shortDate(sweat.date)}{sweat.tempC != null ? ` at ${sweat.tempC} °C` : ""}. Hotter days push it up.</p>
              {longMin && <ul className="space-y-1">{fluidPlan(sweat.rateLph, w.forTargets, longMin, "Next long run").lines.map((l) => <li key={l}>{l}</li>)}</ul>}
              <div><p className="font-medium">London</p><ul className="space-y-1">{londonPlan(sweat.rateLph, w.forTargets, goal).lines.map((l) => <li key={l}>{l}</li>)}</ul></div>
              <p className="muted text-xs">Gels that need less water: Maurten Gel 100, SiS GO Isotonic. A soft flask only beyond ~25 km.</p>
            </>
          ) : <p>Garmin estimated about 1 L/h on the 23 km on 28 Nov. A proper test sets your London fluid and sodium plan.</p>}
          <SweatTestForm runs={runs} />
        </div>
      </Fold>

      <Fold title="Coffee and drinks" sub={drinks?.weekCoffeePerDay != null ? `${drinks.weekCoffeePerDay} coffees a day, ${drinks.weekAlcohol} drinks this week` : "tap to log on Today"}>
        <div className="space-y-2 text-sm">
          <p>Before quality sessions: about {caf.mg} mg of caffeine (one strong coffee) 45-60 min before. None after {clock(caf.cutoffMin)}.</p>
          {drinks?.effect ? <p className="font-medium">{drinks.effect.text}</p>
            : <p className="muted">{drinks?.since ? `Logging since ${shortDate(drinks.since)}. ` : ""}After 4 weeks of logging, your own numbers show here: how 3+ drinks change your HRV and sleep.</p>}
        </div>
      </Fold>

      {reds?.last && (
        <Fold title="Fuelling check" sub={`${shortDate(reds.last.date)} · ${reds.last.flags.length} flag${reds.last.flags.length === 1 ? "" : "s"}`}>
          <div className="space-y-1 text-sm"><p>{reds.last.verdict.text}</p>{reds.last.flags.length > 0 && <ul className="muted list-disc pl-4">{reds.last.flags.map((f) => <li key={f}>{f}</li>)}</ul>}{reds.last.verdict.doctor && <p>{reds.last.verdict.doctor}</p>}</div>
        </Fold>
      )}


      <p className="muted text-xs">Not medical advice.</p>
      <UpdatedAt at={new Date().toISOString()} />
    </div>
  );
}
