"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { Insight } from "@/lib/insights";

export type ReplyView = { reply: string; response: string | null; resolved: boolean };

const DOT: Record<Insight["level"], { cls: string; label: string }> = {
  good: { cls: "bg-good", label: "On track" },
  info: { cls: "bg-[var(--muted)]", label: "Note" },
  watch: { cls: "bg-warn", label: "Watch" },
  act: { cls: "bg-bad", label: "Act" },
};

/** One coach note. GT can reply ("it was 28°C"); the coach answers and may stand the note down. */
export function NoteItem({ note, date, replies }: { note: Insight; date: string; replies: ReplyView[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [local, setLocal] = useState<ReplyView[]>([]);
  const sending = useRef(false); // a second tap before the first send finishes does nothing
  // Once the page refreshes, the server copy of a reply arrives; drop the local copy so it isn't shown twice.
  const all = [...local.filter((l) => !replies.some((r) => r.reply.trim() === l.reply.trim())), ...replies];
  const resolved = all[0]?.resolved ?? false;

  async function send(quick?: string) {
    const body = (quick ?? text).trim();
    if (!body || sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      const r = await fetch("/api/notes/reply", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ date, code: note.code, note: note.text, reply: body }) });
      const d = await r.json();
      if (r.ok) { setLocal([{ reply: body, response: d.response, resolved: d.resolved }, ...local]); setText(""); setOpen(false); router.refresh(); }
    } finally { setBusy(false); sending.current = false; }
  }

  return (
    <li className="space-y-1.5">
      <div className="flex gap-2 text-sm">
        <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${resolved ? "bg-good" : DOT[note.level].cls}`} aria-hidden />
        <span className={`min-w-0 flex-1 ${resolved ? "muted" : ""}`}>
          <span className="sr-only">{resolved ? "Reconsidered" : DOT[note.level].label}: </span>{note.text}
        </span>
      </div>
      {!open && !resolved && (
        <div className="ml-4 flex flex-wrap gap-1.5">
          {["Done", "Not relevant", "Remind me tomorrow"].map((q) => (
            <button key={q} type="button" disabled={busy} onClick={() => send(q)} className="rounded-full border line px-2.5 py-1 text-xs font-medium">{q}</button>
          ))}
          <button type="button" onClick={() => setOpen(true)} className="text-accent px-1 text-xs font-medium" aria-label="Add context to this note">Add context</button>
        </div>
      )}
      {all.slice().reverse().map((r, i) => (
        <div key={i} className="ml-4 space-y-1 border-l-2 line pl-3 text-sm">
          <p><span className="muted text-xs">You: </span>{r.reply}</p>
          {r.response && <p><span className="muted text-xs">Coach: </span>{r.response}</p>}
        </div>
      ))}
      {open && (
        <div className="ml-4 space-y-2">
          <label htmlFor={`reply-${note.code}`} className="sr-only">Your reply to the coach</label>
          <textarea id={`reply-${note.code}`} value={text} onChange={(e) => setText(e.target.value)} rows={2} autoFocus
            placeholder="e.g. it was 26°C, chest strap glitch, felt ill…"
            className="w-full rounded-lg border line bg-[var(--bg)] p-2 text-sm" />
          <div className="flex gap-2">
            <button onClick={() => send()} disabled={busy || !text.trim()} className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50">{busy ? "Sending…" : "Send to coach"}</button>
            <button onClick={() => { setOpen(false); setText(""); }} className="muted px-2 text-sm">Cancel</button>
          </div>
        </div>
      )}
    </li>
  );
}
