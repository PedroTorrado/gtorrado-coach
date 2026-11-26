"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

type Msg = { role: "user" | "assistant"; text: string; choices: string[] };
type SpeechRec = { lang: string; interimResults: boolean; start(): void; stop(): void; onresult: (e: { results: { 0: { transcript: string } }[] }) => void; onend: () => void };

const KEY = "coach.conversationId";

export function Chat() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get("tab") ?? "coach";
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRec | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const sentInitial = useRef(false);

  useEffect(() => {
    let id: number | null = null;
    try { id = Number(localStorage.getItem(KEY)) || null; } catch {}
    if (id) {
      setConversationId(id);
      fetch(`/api/conversations?id=${id}`).then((r) => r.json()).then((d) => setMessages(d.messages ?? [])).catch(() => {});
    }
  }, []);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, busy]);

  async function send(text: string, convo = conversationId) {
    const t = text.trim();
    if (!t || busy) return;
    setInput("");
    setMessages((m) => [...m, { role: "user", text: t, choices: [] }]);
    setBusy(true);
    try {
      const r = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ conversationId: convo, message: t, tab }) });
      const d = await r.json();
      if (d.conversationId) { setConversationId(d.conversationId); try { localStorage.setItem(KEY, String(d.conversationId)); } catch {} }
      setMessages((m) => [...m, { role: "assistant", text: d.error ? `Sorry, that failed: ${d.error}` : d.text, choices: d.choices ?? [] }]);
    } catch {
      setMessages((m) => [...m, { role: "assistant", text: "Couldn't reach the server. Check your connection and try again.", choices: [] }]);
    } finally {
      setBusy(false);
    }
  }

  // ?q= starts a fresh conversation with that question (from buttons on other tabs).
  useEffect(() => {
    const q = params.get("q");
    if (q && !sentInitial.current) {
      sentInitial.current = true;
      setMessages([]); setConversationId(null);
      try { localStorage.removeItem(KEY); } catch {}
      router.replace(`/coach?tab=${tab}`);
      send(q, null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  function newChat() {
    setMessages([]); setConversationId(null);
    try { localStorage.removeItem(KEY); } catch {}
  }

  const SR = typeof window !== "undefined"
    ? ((window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec }).SpeechRecognition
      ?? (window as unknown as { webkitSpeechRecognition?: new () => SpeechRec }).webkitSpeechRecognition)
    : undefined;

  function toggleMic() {
    if (!SR) return;
    if (listening) { recRef.current?.stop(); return; }
    const rec = new SR();
    rec.lang = "en-GB";
    rec.interimResults = false;
    rec.onresult = (e) => setInput((v) => `${v ? `${v} ` : ""}${Array.from(e.results).map((r) => r[0].transcript).join(" ")}`);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    try { rec.start(); } catch { setListening(false); }
  }

  const last = messages[messages.length - 1];
  return (
    <div className="flex min-h-[calc(100dvh-120px)] flex-col">
      <header className="mb-3 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Claudio</h1>
        <button onClick={newChat} className="muted text-sm">New chat</button>
      </header>

      <div className="flex-1 space-y-3">
        {!messages.length && !busy && (
          <div className="muted space-y-2 text-sm">
            <p>Ask about today, a session, your recovery or food. It can read your Garmin data, Runna plan, calendars and plan docs.</p>
            <div className="flex flex-wrap gap-2">
              {["How recovered am I?", "Why was my HR high yesterday?", "Should I do today's session as planned?", "What should I eat today?"].map((q) => (
                <button key={q} onClick={() => send(q)} className="rounded-full border line px-3 py-1.5 text-[13px]" style={{ color: "var(--ink)" }}>{q}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
            <div className={m.role === "user" ? "max-w-[85%] rounded-2xl rounded-br-md bg-accent px-3.5 py-2 text-white" : "card max-w-[95%] whitespace-pre-wrap text-[15px] leading-relaxed"}>
              {m.text}
            </div>
          </div>
        ))}
        {busy && <div className="card muted w-fit text-sm">Looking at your data…</div>}
        {!busy && last?.role === "assistant" && last.choices.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {last.choices.map((c) => (
              <button key={c} onClick={() => send(c)} className="rounded-full border border-accent px-3 py-1.5 text-sm text-accent">{c}</button>
            ))}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={(e) => { e.preventDefault(); send(input); }}
        className="sticky mt-3 flex items-end gap-2 py-2" style={{ bottom: "calc(72px + env(safe-area-inset-bottom))", background: "var(--bg)" }}>
        <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={1} placeholder="Message your coach"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !("ontouchstart" in window)) { e.preventDefault(); send(input); } }}
          className="card max-h-40 min-h-[44px] flex-1 resize-none !py-2.5 text-[16px] outline-none" />
        {SR && (
          <button type="button" onClick={toggleMic} aria-label="Dictate"
            className={`h-11 w-11 shrink-0 rounded-full border line ${listening ? "bg-bad text-white" : ""}`}>🎤</button>
        )}
        <button type="submit" disabled={busy || !input.trim()} className="h-11 shrink-0 rounded-full bg-accent px-4 font-medium text-white disabled:opacity-40">Send</button>
      </form>
    </div>
  );
}
