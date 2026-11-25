/** Shared by the server and the tick-box component, so it imports nothing server-only. */
export const SUPPLEMENTS = [
  { key: "multivitamin", label: "Multivitamin" },
  { key: "vitamin-d", label: "Vitamin D" },
  { key: "creatine", label: "Creatine" },
] as const;
export type SupplementKey = (typeof SUPPLEMENTS)[number]["key"];
