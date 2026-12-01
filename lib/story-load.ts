/** Server: the numbers for Sunday's weekly story card. */
import { and, gte, lte } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, planWeek } from "./dates";
import { activities } from "./garmin";
import { snapshotOn, type Metrics } from "./metrics";
import { mondayOf } from "./weeks";
import { weeklyStory } from "./story";

export async function storyData(today: string, m: Metrics) {
  const from = mondayOf(today), to = addDays(from, 6);
  const [plan, gymPlan, acts, ago] = await Promise.all([
    db().select().from(schema.runnaSessions).where(and(gte(schema.runnaSessions.date, from), lte(schema.runnaSessions.date, to))),
    db().select().from(schema.calendarEvents).where(and(gte(schema.calendarEvents.startDate, from), lte(schema.calendarEvents.startDate, to))),
    activities(from, to).catch(() => []),
    snapshotOn(addDays(today, -7)).catch(() => undefined),
  ]);
  const runs = acts.filter((a) => /running/.test(a.type ?? ""));
  const runDays = new Set(runs.map((a) => (a.start_local ?? "").slice(0, 10)));
  const planned = plan.filter((p) => !["stretch", "strength"].includes(p.kind));
  const gymDays = new Set(acts.filter((a) => (a.type ?? "").includes("strength")).map((a) => (a.start_local ?? "").slice(0, 10)));
  const best = [...runs].sort((a, b) => (b.distance_km ?? 0) - (a.distance_km ?? 0))[0];
  const bestPlan = best ? planned.find((p) => p.date === (best.start_local ?? "").slice(0, 10)) : null;
  return weeklyStory({
    weekStart: from, planWeek: planWeek(today), km: m.km.thisWeek, plannedKm: Math.round(planned.reduce((t, p) => t + (p.distanceKm ?? 0), 0)),
    runsDone: planned.filter((p) => p.completed || runDays.has(p.date)).length, runsPlanned: planned.length,
    gymDone: gymDays.size, gymPlanned: gymPlan.filter((e) => e.calendar === "strength").length,
    best: best ? { title: bestPlan?.title ?? (best.name ?? "Run").split(" - ").pop()!, km: Math.round((best.distance_km ?? 0) * 10) / 10, pace: best.avg_pace?.replace("/km", "") ?? null } : null,
    fitnessNow: m.fitness?.today ?? null, fitnessWeekAgo: ago?.fitness?.today ?? null,
  });
}
