/** Pure: which lesson (at most one a day, at its trigger) and which recall question Today shows. */
import { LESSONS, type Lesson, type Trigger } from "./lessons";

export type Progress = { lessonId: string; shownOn: string; answeredOn: string | null; correct: boolean | null };

export type LearnInput = {
  date: string; hour: number; planWeek: number;
  todayRun: { kind: string; done: boolean } | null;
  tomorrowRunKind: string | null;
  recoveryWeek: boolean;
  /** Days to the next race (any race), if one is within 7 days. */
  raceInDays: number | null;
  progress: Progress[];
};

const QUALITY = ["intervals", "tempo", "threshold"];

export function triggerOn(t: Trigger, x: LearnInput): boolean {
  const r = x.todayRun;
  switch (t) {
    case "before:long_run": return r?.kind === "long" && !r.done;
    case "after:long_run": return r?.kind === "long" && r.done;
    case "after:easy_run": return r?.kind === "easy" && r.done;
    case "night_before:quality": return x.hour >= 17 && QUALITY.includes(x.tomorrowRunKind ?? "");
    case "race_week": return x.raceInDays !== null && x.raceInDays <= 7;
    case "recovery_week": return x.recoveryWeek;
    case "any": return true;
  }
}

/** Learned: answered correctly. A wrong answer puts the lesson back in the queue; unanswered ones wait for their recall. */
export function status(id: string, progress: Progress[]): "new" | "learned" | "review" | "recall" {
  const p = progress.find((x) => x.lessonId === id);
  if (!p) return "new";
  if (p.answeredOn === null) return "recall";
  return p.correct ? "learned" : "review";
}

export function lessonToday(x: LearnInput): Lesson | null {
  const shown = x.progress.find((p) => p.shownOn === x.date);
  if (shown) return LESSONS.find((l) => l.id === shown.lessonId) ?? null;
  // A recall still open means yesterday's lesson isn't closed yet: one thing at a time.
  if (recallDue(x)) return null;
  const inWeek = (l: Lesson) => l.trigger === "race_week" || l.trigger === "recovery_week" || (x.planWeek >= l.weeks[0] && x.planWeek <= l.weeks[1]);
  const open = LESSONS.filter((l) => inWeek(l) && ["new", "review"].includes(status(l.id, x.progress)) && triggerOn(l.trigger, x));
  // Lessons about to leave their window first, then plan order.
  return open.sort((a, b) => a.weeks[1] - b.weeks[1])[0] ?? null;
}

/** The recall for the latest unanswered lesson, from the morning after it was shown. */
export function recallDue(x: Pick<LearnInput, "date" | "hour" | "progress">): Lesson | null {
  if (x.hour < 5) return null;
  const p = x.progress.filter((q) => q.answeredOn === null && q.shownOn < x.date).sort((a, b) => b.shownOn.localeCompare(a.shownOn))[0];
  return p ? LESSONS.find((l) => l.id === p.lessonId) ?? null : null;
}
