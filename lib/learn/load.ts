/** Server: lesson progress in the database, and the slots each card quotes (from the metrics service). */
import { sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { ATHLETE } from "../athlete";
import type { Metrics } from "../metrics";
import { hm, marathonPace } from "../targets";
import { gutTarget } from "../food/gut-plan";
import { lessonById, render, type LessonSlots } from "./lessons";
import { lessonToday, recallDue, type LearnInput, type Progress } from "./trigger";



export function slotsFrom(m: Metrics, planWeek: number): LessonSlots {
  const goal = m.targets.marathon.find((t) => t.key === "goal")?.secs ?? 10200;
  const kg = m.weight.forTargets;
  return {
    easyCeil: ATHLETE.easyCeil, lthr: ATHLETE.lthr, mpPace: marathonPace(goal), goal: `sub-${hm(goal)}`,
    gutTarget: gutTarget(planWeek), caffeineMg: Math.round((3 * kg) / 25) * 25, sleepH: m.targets.sleepH,
    weightKg: kg, carbLoad: `${Math.round(kg * 8 / 10) * 10}-${Math.round(kg * 10 / 10) * 10}`,
  };
}

export async function progress(): Promise<Progress[]> {
  const rows = await db().select().from(schema.lessonProgress);
  return rows.map((r) => ({ lessonId: r.lessonId, shownOn: r.shownOn, answeredOn: r.answeredOn, correct: r.correct }));
}

/** Today's lesson and any recall due, rendered with GT's numbers. Showing a lesson records it (one a day). */
export async function learnCards(x: Omit<LearnInput, "progress">, m: Metrics) {
  const p = await progress();
  const input = { ...x, progress: p };
  const recall = recallDue(input);
  const lesson = lessonToday(input);
  if (lesson && !p.some((q) => q.lessonId === lesson.id && q.shownOn === x.date)) await markShown(lesson.id, x.date);
  const s = slotsFrom(m, x.planWeek);
  return { lesson: lesson ? render(lesson, s) : null, recall: recall ? render(recall, s) : null };
}

export async function markShown(id: string, date: string) {
  await db().insert(schema.lessonProgress).values({ lessonId: id, shownOn: date })
    .onConflictDoUpdate({ target: schema.lessonProgress.lessonId, set: { shownOn: date, answeredOn: null, answer: null, correct: null, times: sql`${schema.lessonProgress.times} + 1`, updatedAt: new Date() } });
}

export async function answerRecall(id: string, answer: number, date: string): Promise<boolean | null> {
  const l = lessonById(id);
  if (!l) return null;
  const correct = answer === l.recall.answer;
  await db().update(schema.lessonProgress).set({ answeredOn: date, answer, correct, updatedAt: new Date() }).where(sql`${schema.lessonProgress.lessonId} = ${id}`);
  return correct;
}
