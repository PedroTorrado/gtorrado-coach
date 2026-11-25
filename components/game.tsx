/** Game UI: level + XP, weekly rings, streak chips and the badge case. */
import type { Badge, Game, Ring, Streak } from "@/lib/game";
import { badgeDate } from "@/lib/game";

const RING_COLOR: Record<Ring["key"], string> = {
  run: "var(--color-accent)",
  gym: "var(--color-ring-gym)",
  sleep: "var(--color-ring-sleep)",
};

function RingSvg({ ring, size = 76 }: { ring: Ring; size?: number }) {
  const r = size / 2 - 7, c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, ring.value / ring.max));
  const closed = ring.value >= ring.max;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={9} />
      {pct > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={RING_COLOR[ring.key]} strokeWidth={9} strokeLinecap="round"
        strokeDasharray={`${c * pct} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} className="ring-fill" />}
      <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" fontSize={closed ? 20 : 14} fontWeight={600} fill="var(--ink)">
        {closed ? "✓" : `${Math.round(pct * 100)}%`}
      </text>
    </svg>
  );
}

export function LevelCard({ g }: { g: Game }) {
  const pct = Math.round((g.levelXp / g.nextLevelXp) * 100);
  return (
    <section className="card game-hero space-y-3">
      <div className="flex items-center gap-3">
        <div className="level-badge" aria-label={`Level ${g.level}`}>
          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-80">Lvl</span>
          <span className="text-2xl font-bold leading-none tabular-nums">{g.level}</span>
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-semibold">Marathon build</span>
            <span className="muted text-xs tabular-nums">{g.levelXp.toLocaleString("en-GB")} / {g.nextLevelXp.toLocaleString("en-GB")} XP</span>
          </div>
          <div className="h-2.5 rounded-full bg-[var(--line)]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="XP to next level">
            <div className="xp-fill h-2.5 rounded-full" style={{ width: `${pct}%` }} />
          </div>
          <p className="muted text-xs">+{g.xpThisWeek.toLocaleString("en-GB")} XP this week · {g.xp.toLocaleString("en-GB")} total</p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1 text-center">
        {g.rings.map((r) => (
          <div key={r.key} className="flex flex-col items-center gap-1">
            <RingSvg ring={r} />
            <div className="text-xs font-semibold">{r.label}</div>
            <div className="muted text-[11px] leading-tight tabular-nums">{r.value} / {r.max} {r.unit}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function StreakChip({ s }: { s: Streak }) {
  const hot = s.count >= 3;
  return (
    <div className={`streak-chip ${hot ? "streak-hot" : ""}`} title={`Best: ${s.best} ${s.unit}`}>
      <span aria-hidden>{hot ? "🔥" : "•"}</span>
      <span className="font-semibold tabular-nums">{s.count}</span>
      <span className="muted">{s.label.toLowerCase()}</span>
    </div>
  );
}

export function Streaks({ streaks }: { streaks: Streak[] }) {
  const live = streaks.filter((s) => s.count > 0);
  return live.length ? <div className="flex flex-wrap gap-2">{live.map((s) => <StreakChip key={s.key} s={s} />)}</div> : null;
}

const ICON: Record<string, string> = {
  half: "🥈", stacked: "💊", thirty: "🏔️", fast10: "⚡", perfect: "⭐", "big-week": "🚀", twenty: "💪", iron: "🏋️", sleeper: "🌙",
};

export function BadgeCase({ badges }: { badges: Badge[] }) {
  const earned = badges.filter((b) => b.earned).length;
  return (
    <section className="card space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">Badges</h2>
        <span className="muted text-xs">{earned} of {badges.length} earned</span>
      </div>
      <ul className="grid grid-cols-3 gap-2">
        {badges.map((b) => (
          <li key={b.key} className={`badge ${b.earned ? "badge-earned" : "badge-locked"}`} title={b.desc}>
            <span className="text-2xl" aria-hidden>{ICON[b.key] ?? "🏅"}</span>
            <span className="text-[11px] font-semibold leading-tight">{b.name}</span>
            <span className="muted text-[10px] leading-tight">
              {b.earned ? badgeDate(b.earned) : b.progress ? `${b.progress.value} / ${b.progress.max}` : "locked"}
            </span>
            <span className="sr-only">{b.desc}{b.earned ? ", earned" : ", not earned yet"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
