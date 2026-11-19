import Link from "next/link";

export default function Page() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Strength</h1>
      <div className="card space-y-2">
        <p>Coming in phase 2: This week's sessions, per-lift charts, progression table, regenerate today's session and Push to Hevy.</p>
        <p className="muted text-sm">Until then, ask the coach: it can already read all of this data.</p>
        <Link href="/coach?tab=strength" className="inline-block rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white">Ask the coach</Link>
      </div>
    </div>
  );
}
