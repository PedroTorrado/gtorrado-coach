/** Required env vars, read lazily so a missing one fails the request that needs it, not the build. */
export function env(name: string): string {
  // Trimmed: a value pasted into Vercel often carries a stray space or newline.
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`Missing env var ${name}`);
  return v;
}

export const TZ = "Europe/London";

export const MODELS = {
  chat: "claude-sonnet-5-5",
  cheap: "claude-haiku-5-5",
} as const;

export const CALENDARS = {
  runna: process.env.CAL_RUNNA ?? "Runna",
  strength: process.env.CAL_STRENGTH ?? "2027 London Strength Plan",
  travel: process.env.CAL_TRAVEL ?? "Viagens",
};
