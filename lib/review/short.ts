/**
 * U1/U2: a run review you read in 10 seconds. One verdict line, then three folded chips (Went well · Improve · Next),
 * each at most 2 bullets of at most 20 words. The London forecast stays in Running → Race forecast, and sleep on Today.
 */
import type { CoachReview } from "../session-review";

export type ShortReview = { verdict: string; went: string[]; improve: string[]; next: string[] };

const MAX_WORDS = 20;
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);
/** Forecast and sleep talk, which belong elsewhere. */
const ELSEWHERE = /forecast|race-day|race day projection|london (marathon )?(time|in)|sub-?[23]:\d\d|\b[23]:\d\d(:\d\d)?\b(?!\/km)|\bvdot\b|\bsleep\b|\bslept\b/i;

/** First sentence; if still long, the part before a colon or semicolon; then a hard cut at 20 words. */
export function tighten(s: string): string {
  let t = s.trim().split(/(?<=[.!?])\s+(?=[A-Z])/)[0];
  if (words(t).length > MAX_WORDS) {
    const head = t.split(/[:;]\s/)[0];
    if (words(head).length >= 4 && words(head).length <= MAX_WORDS) t = head;
  }
  if (words(t).length > MAX_WORDS) t = `${words(t).slice(0, MAX_WORDS).join(" ").replace(/[,;:]$/, "")}…`;
  return /[.!?…]$/.test(t) ? t : `${t}.`;
}

const pick = (xs: string[]) => xs.filter((x) => !ELSEWHERE.test(x)).slice(0, 2).map(tighten);

export function shortReview(r: CoachReview): ShortReview {
  // C7: Improve is the execution lesson for this run type when there is one, else the review's own points.
  return { verdict: r.headline, went: pick(r.went), improve: r.lesson?.length ? r.lesson.slice(0, 2) : pick(r.work), next: pick(r.next) };
}
