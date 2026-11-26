/**
 * A coach note on a dashboard. Today they come from fixed rules over the data (source "rules");
 * the same shape can later be produced or rewritten by Claude (source "ai") without touching the pages.
 */
export type Insight = {
  code: string; // stable id, e.g. "run-easy-too-hard"
  level: "good" | "info" | "watch" | "act";
  text: string;
  source?: "rules" | "ai";
  group?: "last" | "plan" | "next"; // optional sections: last session, how the plan is going, coming up
};

const ORDER: Record<Insight["level"], number> = { act: 0, watch: 1, good: 2, info: 3 };
export const byPriority = (xs: Insight[]) => [...xs].sort((a, b) => ORDER[a.level] - ORDER[b.level]);
