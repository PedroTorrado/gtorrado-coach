/** Shared by the server and the note composer, so it imports nothing server-only. */
export type NoteKind = "swap" | "question" | "pain" | "context";
export const NOTE_KINDS: { kind: NoteKind; label: string }[] = [
  { kind: "swap", label: "Swapped an exercise" },
  { kind: "question", label: "Question" },
  { kind: "pain", label: "Pain" },
  { kind: "context", label: "Just context" },
];

export const PAIN_AREAS = ["Knee", "Ankle", "Achilles", "Calf", "Shin", "Foot", "Hip", "Hamstring", "Groin", "Lower back", "Shoulder", "Other"] as const;
export type PainArea = (typeof PAIN_AREAS)[number];

