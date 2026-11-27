/** Strength coach cards: last session vs the time before, the runner's key lifts, weak-link coverage, and fit with the running. */
import type { StrengthCoach } from "@/lib/strength-coach";
import { Fold } from "./fold";

const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const ARROW = { up: { t: "↑", c: "text-good" }, same: { t: "=", c: "muted" }, down: { t: "↓", c: "text-warn" }, new: { t: "•", c: "muted" } } as const;

export function StrengthCoachCards({ c }: { c: StrengthCoach }) {
  const covered = c.coverage.filter((x) => x.done).length;
  const progressing = c.lifts.filter((l) => l.tone === "good").length, tracked = c.lifts.filter((l) => l.tone !== "none").length;
  const slipping = c.lifts.filter((l) => l.tone === "down").map((l) => l.label.toLowerCase());
  const watch = c.fit.timing.some((t) => t.tone === "watch");
  return (
    <>
      {c.last && (
        <Fold title="Last session" right={short(c.last.date)} preview={`${c.last.title} · ${c.last.headline}`}>
          <p className="text-[17px] leading-snug" style={{ fontFamily: "var(--serif)" }}>{c.last.headline}</p>
          <ul className="divide-y divide-[var(--line)]">
            {c.last.changes.map((x) => (
              <li key={x.name} className="space-y-0.5 py-2">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate font-medium">{x.name}</span>
                  <span className="shrink-0 tabular-nums"><span className={`mr-1.5 font-semibold ${ARROW[x.verdict].c}`}>{ARROW[x.verdict].t}</span>{x.now}</span>
                </div>
                <div className="muted flex justify-between gap-3 text-xs">
                  <span>{x.before ? `Last time ${x.before}` : "First time logged"}</span>
                  <span className="text-right">{x.next}</span>
                </div>
              </li>
            ))}
          </ul>
        </Fold>
      )}

      <Fold title="Key lifts for running" preview={tracked ? `${progressing} of ${tracked} moving up over 6 weeks${slipping.length ? `; ${slipping.join(", ")} slipping` : ""}` : "No lifts logged yet"}>
        <ul className="space-y-3">
          {c.lifts.map((l) => (
            <li key={l.key} className="space-y-0.5">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium">{l.label}</span>
                <span className="shrink-0 tabular-nums">{l.latest ?? "–"}</span>
              </div>
              <div className="flex justify-between gap-3 text-xs">
                <span className="muted">{l.why}</span>
                <span className={`shrink-0 font-medium ${l.tone === "good" ? "text-good" : l.tone === "down" ? "text-warn" : "muted"}`}>{l.change}</span>
              </div>
            </li>
          ))}
        </ul>
        <p className="muted text-xs leading-relaxed">Small, steady increases: about 2.5-5 kg a month on the big lifts. Hold loads steady in race weeks.</p>
      </Fold>

      <Fold title="Runner's weak links" preview={`${covered} of ${c.coverage.length} covered this week`}>
        <ul className="grid grid-cols-2 gap-2">
          {c.coverage.map((x) => (
            <li key={x.key} className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${x.done ? "bg-good/10" : "bg-[var(--fill)]"}`}>
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 text-[10px] ${x.done ? "border-good bg-good text-white" : "border-[var(--muted)]"}`} aria-hidden>{x.done ? "✓" : ""}</span>
              <span className="min-w-0"><span className="block leading-tight">{x.label}</span>{!x.done && <span className="muted block text-[11px]">{x.last ? `last ${short(x.last)}` : "not yet"}</span>}</span>
            </li>
          ))}
        </ul>
        <p className="muted text-xs leading-relaxed">These are where running injuries start. Each should get some work every week, even 2 sets.</p>
      </Fold>

      <Fold title="Fit with your running" preview={watch ? "One leg day landed too close to a key run" : c.fit.effect ? "Gym isn't costing your running" : "Leg days well placed"}>
        <ul className="space-y-2 text-sm leading-relaxed">
          {c.fit.timing.map((t) => <li key={t.text} className="flex gap-2"><span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${t.tone === "good" ? "bg-good" : "bg-warn"}`} />{t.text}</li>)}
          {c.fit.effect && <li className="flex gap-2"><span className="bg-accent mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full" />{c.fit.effect}</li>}
        </ul>
      </Fold>
    </>
  );
}
