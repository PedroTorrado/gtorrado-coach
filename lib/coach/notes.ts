/**
 * Structured notes (C2): GT picks what the note is (swapped an exercise, a question, pain, or just context) before
 * typing, so the engine answers what was actually said. No LLM: each kind has its own rules. The free text is always kept.
 */
import { reconsider } from "../replies";
import { judgeSwap, type SwapJudgement } from "./substitutions";

import { type NoteKind, type PainArea } from "./note-kinds";
export { NOTE_KINDS, PAIN_AREAS, type NoteKind, type PainArea } from "./note-kinds";

export type NoteInput =
  | { kind: "swap"; planned: string; done: string; text?: string }
  | { kind: "pain"; area: PainArea; severity: number; changesGait: boolean; text?: string }
  | { kind: "question"; text: string }
  | { kind: "context"; text: string };

export type NoteAnswer = {
  reply: string;
  status: "answered" | "queued" | "done" | "open";
  severity: "info" | "watch" | "warning" | "stop";
  /** Plan changes to offer as a card. */
  proposal: SwapJudgement["proposal"];
  /** Tags other rules read (e.g. "backpack" re-scores an easy run). */
  tags: string[];
};

/** Red signs in any free text: always answered first, whatever the chip. */
const RED = /chest pain|chest tight|faint|passed out|black(ed)? out|dizz|palpitation|heart rac|short(ness)? of breath/i;

const FAQ: { match: RegExp; answer: string }[] = [
  { match: /why.*(no|not).*(deadlift|rdl)|deadlift|rdl/i, answer: "No deadlifts or RDLs in your plan: hip thrust, leg curl and back extensions cover the same muscles without the form risk." },
  { match: /squat.*(heavy|why)|why.*squat/i, answer: "Heavy squats (3-5 reps, 80%+ of max) plus plyos improve running economy: the same pace costs less energy." },
  { match: /(easy|slow).*(pace|run)|why.*so slow|zone ?2|heart rate.*easy/i, answer: "Easy runs build the aerobic base without fatigue. On backpack commutes judge them by pace and breathing: HR runs 5-10 bpm high." },
  { match: /gel|fuel|carbs? per hour|g\/h/i, answer: "Long-run fuelling builds from 40 to 90 g of carbs an hour by race day; each long run is gut training. Label-check every gel for nuts." },
  { match: /sleep|bed ?time/i, answer: "Sleep target is 7.5 h asleep; bedtime is your usual wake time minus 7.5 h and 20 minutes to fall asleep." },
  { match: /protein/i, answer: "130-150 g of protein a day in 4 servings of 30-40 g: breakfast, lunch, snack, dinner." },
  { match: /weight|cut|deficit|abs/i, answer: "No deficit before London. Visible abs is an optional 6-8 week cut in May-June, after the marathon." },
  { match: /caffeine|coffee/i, answer: "One coffee (about 3 mg/kg) 45-60 minutes before quality sessions; none after about 2 pm." },
  { match: /beet|nitrate/i, answer: "Daily beetroot juice is fine. For races: a pint daily for 3-5 days, plus a Nitrate 400 shot 2-3 h before the start." },
];

export function faqFor(text: string): string | null {
  return FAQ.find((f) => f.match.test(text))?.answer ?? null;
}

/** Pain protocol: body area, severity (0-10) and whether it changes how you run. */
export function painAnswer(area: PainArea, severity: number, changesGait: boolean): Pick<NoteAnswer, "reply" | "severity"> {
  const where = area === "Other" ? "it" : `the ${area.toLowerCase()}`;
  const ankle = area === "Ankle" ? " With two left-ankle sprains this autumn, get the Bupa physio assessment booked." : "";
  if (changesGait) {
    return { severity: "stop", reply: `Stop that exercise and don't run on it. Pain that changes how you move needs a physio before the next key session: book via Bupa.${ankle}` };
  }
  const runningArea = ["Knee", "Ankle", "Achilles", "Calf", "Shin", "Foot"].includes(area);
  if (severity >= 4 || (runningArea && severity >= 3)) {
    return { severity: "warning", reply: `Pain ${severity}/10 in ${where}: easy running only and the next Full body drops to upper + leg curl. Still there in 3 days, or worse when you run? Physio.${ankle}` };
  }
  if (severity === 0) return { severity: "info", reply: "No pain: noted, thanks." };
  return { severity: "watch", reply: `A ${severity}/10 niggle in ${where}: train as planned, skip anything that provokes it, and tell me if it climbs or changes how you run.${ankle}` };
}

export function answerNote(n: NoteInput): NoteAnswer {
  const text = ("text" in n ? n.text : "")?.trim() ?? "";
  if (RED.test(text)) {
    return { reply: "Chest pain, fainting, a racing heart or breathlessness are red signs: stop training and see a doctor today (call 111, or 999 if it's happening now).", status: "open", severity: "stop", proposal: null, tags: ["red-flag"] };
  }
  switch (n.kind) {
    case "swap": {
      const j = judgeSwap(n.planned, n.done);
      return { reply: j.text, status: "answered", severity: j.verdict === "banned" ? "watch" : "info", proposal: j.proposal, tags: ["swap"] };
    }
    case "pain": {
      const p = painAnswer(n.area, n.severity, n.changesGait);
      return { ...p, status: p.severity === "info" ? "done" : "open", proposal: null, tags: ["pain", n.area.toLowerCase()] };
    }
    case "question": {
      const faq = faqFor(text);
      return { reply: `Saved for your weekly check-in.${faq ? ` Meanwhile: ${faq}` : ""}`, status: "queued", severity: "info", proposal: null, tags: ["question"] };
    }
    case "context": {
      const r = reconsider(text);
      const tags = [/back ?pack|rucksack|\bbag\b|commut/i.test(text) && "backpack", /\b(hot|heat|humid)/i.test(text) && "heat",
        /\b(sick|ill|cold|flu|fever|virus)/i.test(text) && "illness", /\b(strap|wrist|glitch|gps)/i.test(text) && "data-glitch",
        /\b(travel|flight|train|eurostar)/i.test(text) && "travel"].filter((x): x is string => Boolean(x));
      // Context never gets the pain script: pain has its own chip.
      const reply = /physio|Pain changes the plan/.test(r.response) ? "Saved with this session. If that's pain, use the Pain chip so I can run the pain check." : r.response;
      return { reply, status: "done", severity: "info", proposal: null, tags };
    }
  }
}
