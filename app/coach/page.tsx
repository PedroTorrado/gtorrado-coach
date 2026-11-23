import { Suspense } from "react";
import { Chat } from "@/components/chat";
import { aiEnabled } from "@/lib/llm";

export const dynamic = "force-dynamic";

export default function CoachPage() {
  if (!aiEnabled()) {
    return (
      <div className="space-y-3 pb-6">
        <h1 className="text-2xl font-semibold">Coach</h1>
        <section className="card space-y-2">
          <h2 className="font-semibold">Coming soon</h2>
          <p className="text-sm">Chatting with the coach is not switched on yet. Today, the morning briefing and the flags all work without it.</p>
          <p className="muted text-sm">To switch it on later, add a Claude API key in Vercel as <code>ANTHROPIC_API_KEY</code> and redeploy.</p>
        </section>
      </div>
    );
  }
  return <Suspense><Chat /></Suspense>;
}
