import Link from "next/link";

export default function Page() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Running</h1>
      <div className="card space-y-2">
        <p>Coming in phase 3: Planned vs actual by week, weekly km, long-run fuelling log, VO2 max and easy-pace trends, race predictions.</p>
        <p className="muted text-sm">Until then, ask the coach: it can already read all of this data.</p>
        <Link href="/coach?tab=running" className="inline-block rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white">Ask the coach</Link>
      </div>
    </div>
  );
}
