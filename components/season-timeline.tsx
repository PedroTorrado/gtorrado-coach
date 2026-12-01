/** N11: the season's phases, with where GT is now. No deficit before London. */
import { phaseOn, SEASON } from "@/lib/learn/season";

const md = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function SeasonTimeline({ today }: { today: string }) {
  const now = phaseOn(today);
  return (
    <section className="card space-y-2">
      <h2 className="font-semibold">Your season</h2>
      <ol className="space-y-2.5">
        {SEASON.map((x) => (
          <li key={x.key} className="flex gap-3 text-sm">
            <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${now?.key === x.key ? "bg-accent" : today > x.to ? "bg-[var(--muted)]" : "border line"}`} aria-hidden />
            <div>
              <div className="font-medium">{x.name} <span className="muted text-xs font-normal tabular-nums">{x.from === x.to ? md(x.from) : `${md(x.from)} – ${md(x.to)}`}</span>{now?.key === x.key && <span className="text-accent text-xs"> · now</span>}</div>
              <p className="muted leading-relaxed">{x.food}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="muted text-xs">No deficit before London: that&apos;s a fixed rule in the coach.</p>
    </section>
  );
}
