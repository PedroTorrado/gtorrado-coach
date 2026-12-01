/**
 * U12: wrap a state change or navigation in a View Transition where the browser has one (Safari 18+, Chrome)
 * and the user hasn't asked for reduced motion. Elsewhere the change just happens.
 */
type Doc = Document & { startViewTransition?: (cb: () => void | Promise<void>) => unknown };

export function canTransition(): boolean {
  if (typeof document === "undefined" || typeof window === "undefined") return false;
  if (!(document as Doc).startViewTransition) return false;
  return !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

export function withTransition(update: () => void | Promise<void>): void {
  if (!canTransition()) { void update(); return; }
  (document as Doc).startViewTransition!(update);
}
