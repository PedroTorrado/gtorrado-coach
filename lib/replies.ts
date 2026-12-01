/**
 * GT can reply to any coach note ("it was 28°C", "chest strap glitch") and the coach reconsiders it.
 * Until the chat is switched on, the reconsidering is done by the rules below; every reply is kept so
 * the coach can re-read them later.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";

export type Reconsidered = { response: string; resolved: boolean };

const RULES: { match: RegExp; resolved: boolean; response: string }[] = [
  // Quick-response chips (U5).
  { match: /^done\.?$/i, resolved: true, response: "Marked done." },
  { match: /^not relevant\.?$/i, resolved: true, response: "Got it: dismissed for today." },
  { match: /^remind me tomorrow\.?$/i, resolved: false, response: "OK, it stays open and I'll raise it again tomorrow." },
  { match: /back ?pack|rucksack|\bbag\b|commut/i, resolved: true,
    response: "That explains the heart rate: a few kilos on your back adds roughly 5-10 bpm at the same pace. I've redone this run's review to allow for the backpack, and checked the route's climb in Garmin (it's in the review). On commute runs, go by feel and don't chase zone 2." },
  { match: /\b(pain|injur|hurt|sore|knee|calf|achilles|shin|hamstring|foot|hip|ankle|niggle)/i, resolved: false,
    response: "Thanks for flagging it. Pain changes the plan: if it alters your stride or gets worse as you run, stop and walk home. If it's still there in 3 days, see a physio. I'm keeping this note open until you tell me it's settled." },
  { match: /\b(sick|ill|cold|flu|fever|covid|virus|stomach)/i, resolved: true,
    response: "Thanks, that explains the numbers. With symptoms above the neck, easy running only; with fever or chest symptoms, rest completely. I'll read today's data as illness, not lost fitness." },
  { match: /\b(hot|heat|humid|warm|sun|°c|degrees)/i, resolved: true,
    response: "Makes sense: heat adds 5-10 bpm at the same pace, so this one doesn't count against you. In heat, run easy days by feel and drink more." },
  { match: /hill|\btrail|elevation|climb|incline/i, resolved: true,
    response: "Hills push heart rate and pace around, so I'll take that into account. On hilly easy runs, walk the steep bits if HR climbs." },
  { match: /\b(treadmill|indoor|gym run)/i, resolved: true,
    response: "Treadmill pace and HR often don't match outdoor runs, so I won't read too much into this one." },
  { match: /\b(strap|chest|wrist|watch|sensor|optical|glitch|spike|wrong|gps)/i, resolved: true,
    response: "Got it, a data glitch. I'll ignore the heart rate (or pace) from this one." },
  { match: /\b(travel|flight|flew|jet ?lag|airport|trip)/i, resolved: true,
    response: "Travel explains it: flights and time zones hit sleep and HRV for 2-3 days. Keep runs easy until sleep settles." },
  { match: /\b(alcohol|drink|drinks|beer|wine|party|wedding|dinner out)/i, resolved: true,
    response: "Noted. Alcohol typically drops HRV and raises resting HR for a night or two, so this isn't a fitness signal. Hydrate and keep tomorrow easy." },
  { match: /\b(baby|kid|noise|woke|insomnia|couldn'?t sleep)/i, resolved: true,
    response: "Understood, a disrupted night rather than overtraining. One short night won't cost fitness; protect tonight's sleep." },
  { match: /\b(tired|fatigue|exhausted|stress|stressed|busy|work|deadline)/i, resolved: true,
    response: "Thanks. Life stress counts as training load. If the next quality session feels hard from the warm-up, swap it for easy running." },
  { match: /\b(gel|gels|fuel|fuelled|fueled|carb|carbs|ate|eaten|drink mix|maurten|sis)/i, resolved: true,
    response: "Thanks, logged. Keep practising the same fuelling on long runs so race day holds no surprises (and check those labels for nuts)." },
  { match: /\b(race|parkrun|on purpose|deliberate|planned|intentional|coach said|runna said|progression|marathon pace|mp)/i, resolved: true,
    response: "Fair enough: that was deliberate, so I've marked this note as fine." },
  { match: /\b(short|cut|stopped|time|ran out|late)/i, resolved: true,
    response: "No problem: a shorter session is better than none. Don't add the missing distance to the next run." },
];

/** Pure: the rule-based answer to GT's reply. */
export function reconsider(reply: string): Reconsidered {
  const r = RULES.find((x) => x.match.test(reply));
  return r ? { response: r.response, resolved: r.resolved }
    : { response: "Thanks, saved against this day. I'll take it into account in your weekly check-in.", resolved: false };
}

export type Reply = typeof schema.noteReplies.$inferSelect;

const same = (a: string, b: string) => a.trim().replace(/\s+/g, " ").toLowerCase() === b.trim().replace(/\s+/g, " ").toLowerCase();

/** Pure: newest first, the same comment on the same note shown once, and rule-based answers re-read with today's rules. */
export function tidyReplies(rows: Reply[]): Reply[] {
  const out: Reply[] = [];
  for (const r of rows) {
    if (out.some((o) => o.date === r.date && o.noteCode === r.noteCode && same(o.reply, r.reply))) continue;
    out.push(r.responseSource === "rules" ? { ...r, ...reconsider(r.reply) } : r);
  }
  return out;
}

/** Replies for these dates, newest first, keyed by `${date}|${code}`. */
export async function repliesFor(dates: string[]): Promise<Record<string, Reply[]>> {
  const rows = await db().select().from(schema.noteReplies).where(inArray(schema.noteReplies.date, dates)).orderBy(desc(schema.noteReplies.createdAt)).catch(() => [] as Reply[]);
  const out: Record<string, Reply[]> = {};
  for (const r of tidyReplies(rows)) (out[`${r.date}|${r.noteCode}`] ??= []).push(r);
  return out;
}

/** Everything GT said about each date, across all notes: the context the rule-based reviews read. */
export async function commentsFor(dates: string[]): Promise<Record<string, string[]>> {
  const all = await repliesFor(dates);
  const out: Record<string, string[]> = {};
  for (const [k, rs] of Object.entries(all)) (out[k.split("|")[0]] ??= []).push(...rs.map((r) => r.reply));
  return out;
}

export async function addReply(date: string, noteCode: string, noteText: string, reply: string) {
  // A double tap (or a resend after a slow network) shouldn't save the same comment twice.
  const last = await latestReply(date, noteCode);
  if (last && same(last.reply, reply)) return last;
  const r = reconsider(reply);
  const [row] = await db().insert(schema.noteReplies).values({ date, noteCode, noteText, reply, response: r.response, responseSource: "rules", resolved: r.resolved }).returning();
  return row;
}

export async function latestReply(date: string, noteCode: string) {
  const rows = await db().select().from(schema.noteReplies).where(and(eq(schema.noteReplies.date, date), eq(schema.noteReplies.noteCode, noteCode))).orderBy(desc(schema.noteReplies.createdAt)).limit(1);
  return rows[0] ?? null;
}
