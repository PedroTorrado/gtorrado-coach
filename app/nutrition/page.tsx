import Link from "next/link";

export default function Page() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Nutrition</h1>
      <div className="card space-y-2">
        <p>Coming in phase 2: Day targets, quick meal logging with Still to go, weekly adherence and the Ocado list.</p>
        <p className="muted text-sm">Until then, ask the coach: it can already read all of this data.</p>
        <Link href="/coach?tab=nutrition" className="inline-block rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white">Ask the coach</Link>
      </div>
    </div>
  );
}
