import Link from "next/link";
import { ATHLETE } from "@/lib/athlete";
import { londonDate, planWeek } from "@/lib/dates";
import { BLOCKS, LESSONS, render } from "@/lib/learn/lessons";
import { progress, slotsFrom } from "@/lib/learn/load";
import { phaseOn, SEASON } from "@/lib/learn/season";
import { status } from "@/lib/learn/trigger";
import { getMetrics } from "@/lib/metrics";
import { runPhaseOf } from "@/lib/run-objective";
import { LessonList } from "@/components/learn";

export const dynamic = "force-dynamic";

const md = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** Learn: every lesson by block, how the coach coaches, what it knows about GT, and the season timeline. */
export default async function Learn() {
  const today = londonDate();
  const [m, p] = await Promise.all([getMetrics(today), progress().catch(() => [])]);
  const week = planWeek(today);
  const s = slotsFrom(m, week);
  const phase = runPhaseOf(today);
  const groups = BLOCKS.map((b) => ({
    name: b.name, weeks: b.name === "Recovery weeks" ? "any time" : `weeks ${b.weeks[0]}-${b.weeks[1]}`,
    lessons: LESSONS.filter((l) => topicOf(b.name, l.topic))
      .map((l) => ({ ...render(l, s), state: status(l.id, p) })),
  })).filter((g) => g.lessons.length);
  const learned = LESSONS.filter((l) => status(l.id, p) === "learned").length;
  const now = phaseOn(today);
  return (
    <div className="space-y-3 pb-6">
      <header>
        <Link href="/running" className="text-accent text-sm">‹ Running</Link>
        <h1 className="large-title">Learn</h1>
        <p className="muted text-sm tabular-nums">{learned} of {LESSONS.length} lessons learned · week {week} of 26</p>
      </header>

      <LessonList groups={groups} />

      <section className="card space-y-2">
        <h2 className="font-semibold">How I&apos;m coaching you</h2>
        <p className="muted text-sm leading-relaxed">Runna plans the sessions. My job: explain why each one is there, review every run (what went well, where you stand, what to improve) and get you to the start line ready. The methods for {phase.name.toLowerCase()}:</p>
        <ul className="space-y-2.5">
          {phase.principles.map((x) => <li key={x.title} className="text-sm leading-relaxed"><span className="font-medium">{x.title}. </span><span className="muted">{x.text}</span></li>)}
        </ul>
      </section>

      <section className="card space-y-2 text-sm leading-relaxed">
        <h2 className="font-semibold">What I know about you</h2>
        <div className="grid grid-cols-4 gap-1.5">
          {ATHLETE.pbs.map((b) => (
            <div key={b.label} className="rounded-xl bg-[var(--fill)] px-2 py-1.5">
              <div className="muted text-[11px]">{b.label}</div>
              <div className="font-semibold tabular-nums">{b.time}</div>
            </div>
          ))}
        </div>
        <p><span className="font-medium">Heart rate. </span><span className="muted">Threshold about {ATHLETE.lthr} bpm (from your all-out 5Ks), max about {ATHLETE.maxHr}. Easy running is anything under about {ATHLETE.easyCeil}. Garmin&apos;s zones come from max heart rate and call 138+ &quot;zone 3&quot;, so I judge your easy runs by the {ATHLETE.easyCeil} ceiling instead.</span></p>
        <p><span className="font-medium">Injuries. </span><span className="muted">Two left ankle sprains this autumn, on top of older ones from football. A few minutes of single-leg balance most days cuts the risk of another by roughly a third to a half in studies. If it keeps feeling loose, a physio check is worth it.</span></p>
        <p><span className="font-medium">Food. </span><span className="muted">Mild peanut and tree-nut allergy: I never suggest nuts and flag products to label-check. Backpack commutes run 5-10 bpm high, so I judge them by pace and effort.</span></p>
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">Your season</h2>
        <ol className="space-y-2.5">
          {SEASON.map((x) => (
            <li key={x.key} className="flex gap-3 text-sm">
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${now?.key === x.key ? "bg-accent" : today > x.to ? "bg-[var(--muted)]" : "border line border"}`} aria-hidden />
              <div>
                <div className="font-medium">{x.name} <span className="muted text-xs font-normal tabular-nums">{x.from === x.to ? md(x.from) : `${md(x.from)} – ${md(x.to)}`}</span>{now?.key === x.key && <span className="text-accent text-xs"> · now</span>}</div>
                <p className="muted leading-relaxed">{x.food}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="muted text-xs">No deficit before London: that's a fixed rule in the coach.</p>
      </section>
    </div>
  );
}

const TOPICS: Record<string, string[]> = {
  "Easy running and the backpack": ["Easy running"],
  "VO2 max, threshold and even pacing": ["VO2 max and threshold", "Even pacing", "Caffeine"],
  "Gut training": ["Gut training"],
  "Cascais race execution": ["Race execution"],
  "Marathon pace and the big long runs": ["Marathon pace", "Long runs"],
  "Taper, carb loading and race pacing": ["Taper", "Carb loading", "Race pacing"],
  "Recovery weeks": ["Recovery"],
};
function topicOf(block: string, topic: string) { return TOPICS[block]?.includes(topic) ?? false; }
