"use client";
/** Weekly story: a shareable PNG drawn on a canvas (warm paper, serif headline, terracotta accent), via the share sheet. */
import { useEffect, useRef, useState } from "react";
import type { Story } from "@/lib/story";

const W = 1080, H = 1350;

function draw(c: HTMLCanvasElement, s: Story) {
  const g = c.getContext("2d");
  if (!g) return;
  c.width = W; c.height = H;
  g.fillStyle = "#f6f1e8"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#a5502f"; g.fillRect(0, 0, W, 16);
  g.fillStyle = "#6b645c"; g.font = "600 34px -apple-system, system-ui, sans-serif"; g.fillText("CLAUDIO PT · WEEKLY STORY", 80, 130);
  g.fillStyle = "#1f1b16"; g.font = "500 96px Georgia, 'Times New Roman', serif"; g.fillText(s.title, 80, 250);
  let y = 420;
  for (const st of s.stats) {
    g.fillStyle = "#1f1b16"; g.font = "700 120px -apple-system, system-ui, sans-serif"; g.fillText(st.value, 80, y);
    g.fillStyle = "#6b645c"; g.font = "500 40px -apple-system, system-ui, sans-serif"; g.fillText(st.label, 80, y + 56);
    y += 230;
  }
  if (s.fitness) {
    g.fillStyle = s.arrow === "down" ? "#965200" : "#1e7b3c"; g.font = "600 52px -apple-system, system-ui, sans-serif";
    g.fillText(`${s.arrow === "up" ? "↑" : s.arrow === "down" ? "↓" : "→"} ${s.fitness}`, 80, y + 10); y += 110;
  }
  if (s.best) { g.fillStyle = "#1f1b16"; g.font = "500 44px -apple-system, system-ui, sans-serif"; wrap(g, `Best: ${s.best}`, 80, y, W - 160, 58); y += 140; }
  g.fillStyle = "#a5502f"; g.font = "italic 50px Georgia, 'Times New Roman', serif"; wrap(g, s.line, 80, Math.max(y, 1110), W - 160, 66);
}

function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number) {
  let line = "";
  for (const w of text.split(" ")) {
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width > max && line) { g.fillText(line, x, y); y += lh; line = w; } else line = t;
  }
  if (line) g.fillText(line, x, y);
}

export function StoryCard({ s }: { s: Story }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => { if (ref.current) { draw(ref.current, s); setUrl(ref.current.toDataURL("image/png")); } }, [s]);
  async function share() {
    const c = ref.current;
    if (!c) return;
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
    if (!blob) return;
    const file = new File([blob], `claudio-${s.title.replace(/\s+/g, "-").toLowerCase()}.png`, { type: "image/png" });
    const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
    if (nav.canShare?.({ files: [file] })) { await nav.share({ files: [file], title: s.title }).catch(() => {}); return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
    setMsg("Saved as an image.");
  }
  return (
    <section className="card space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="eyebrow !text-[11px]">Your week</span>
        <button type="button" onClick={share} className="bg-accent rounded-full px-4 py-1.5 text-sm font-semibold text-white">Share</button>
      </div>
      <canvas ref={ref} className="hidden" aria-hidden />
      {url ? <img src={url} alt={`${s.title}: ${s.stats.map((x) => `${x.value} ${x.label}`).join(", ")}. ${s.line}`} className="w-full rounded-2xl border line" /> : <div className="aspect-[4/5] w-full rounded-2xl bg-[var(--fill)]" />}
      {msg && <p className="muted text-xs">{msg}</p>}
    </section>
  );
}
