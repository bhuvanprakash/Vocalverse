export const CATEGORIES = [
  { id: "onomatopoeia", ask: "Does it perform the sound, or spell it?", text: "छुक छुक, छुक छुक।" },
  { id: "non-lexical", ask: "Sighs, gasps, hesitation.", text: "उफ़्फ़... हम्म... आह!" },
  { id: "repetition", ask: "Does a long repeat stay complete and even?", text: "टिप टिप टिप टिप टिप टिप टिप टिप टिप टिप।" },
  { id: "foley", ask: "Can a voice pass for the real object?", text: "धड़ाम! गड़ गड़ गड़।" },
  { id: "emotion", ask: "Same words with a different delivery.", text: "मुझे लगता है कि ट्रेन अब नहीं आएगी।" },
  { id: "character", ask: "Is it the same person every time?", text: "मेरा नाम पिंटू है, और मैं सिर्फ एक कबूतर नहीं हूँ।" },
  { id: "multilingual", ask: "Hindi and English in one breath.", text: "भाई, platform change हो गया, अब number five पर आओ।" },
  { id: "pronunciation", ask: "Names, numbers, abbreviations.", text: "गाड़ी संख्या 12951, PNR 4521, ₹1,250 का टिकट।" },
  { id: "rhythm", ask: "Does it speed up when the text does?", text: "छुक... छुक... छुक छुक छुक छुकछुकछुक!" },
  { id: "continuity", ask: "Do two halves join into one performance?", text: "और तभी, अंधेरे में, किसी ने कहा..." },
  { id: "latency", ask: "How long until there is something to hear?", text: "गरम चाय!" },
  { id: "reproducibility", ask: "Run it several times. What changes?", text: "यात्रीगण कृपया ध्यान दें।" },
] as const;
export type Category = (typeof CATEGORIES)[number]["id"];

/** Who is at fault matters: the voice, the service, or us. */
export const FAILURES = {
  model: [
    "unexpected pronunciation", "extra words", "missing syllables", "unstable repetition", "excessive silence", "truncated", "clipping", "inconsistent voice", "language switching", "incorrect pacing",
    "reads a sound as a word", "flat delivery", "other",
  ],
  service: ["unsupported request", "API failure"],
  pipeline: ["bad trim or loop", "effect hid the detail", "wrong settings chosen"],
} as const;
const RENAMED: Record<string, string> = {
  "reads it as a word": "reads a sound as a word", "drops repeats": "missing syllables", "wrong pronunciation": "unexpected pronunciation", "voice changed": "inconsistent voice",
  "adds extra sound": "extra words", "cut off": "truncated", "request failed": "API failure",
};
/** Runs saved with the first, shorter list of labels keep their meaning. */
export const upgradeRun = (e: Experiment): Experiment => (e.failure && RENAMED[e.failure] ? { ...e, failure: RENAMED[e.failure] } : e);

/** What only a listener can say. */
export const SCALES = ["naturalness", "expressiveness", "comedy", "narration", "dialogue", "vocal Foley", "pronunciation", "consistency"] as const;
export type Scale = (typeof SCALES)[number];

export interface Experiment {
  id: string;
  category: Category;
  text: string;
  model: string;
  speaker: string;
  language: string;
  settings: { pitch: number; pace: number; loudness: number; temperature: number };
  trial: number;
  at: string;
  requestId: string | null;
  ok: boolean;
  error: string | null;
  cached: boolean;
  retries: number;
  latencyMs: number | null;
  seconds: number | null;
  /** A listener's judgement, 1 to 5. Never filled in automatically. */
  rating: number | null;
  failure: string | null;
  notes: string;
  /** Which Foley Lab sound this was an attempt at. */
  item?: string;
  /** Where in the recording the problem is, and what should have been there. */
  problem?: { from: number; to: number; expected: string; suggestion: string };
  scales?: Partial<Record<Scale, number>>;
}

const median = (values: number[]) => {
  const v = [...values].sort((a, b) => a - b);
  return v.length ? (v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : null;
};

export function summarise(list: readonly Experiment[]) {
  return CATEGORIES.map((c) => {
    const mine = list.filter((e) => e.category === c.id);
    const rated = mine.flatMap((e) => (e.rating === null ? [] : [e.rating]));
    return {
      category: c.id, runs: mine.length, failed: mine.filter((e) => !e.ok).length, rated: rated.length,
      rating: rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : null,
      // Cached replies say nothing about the service, so they never count towards latency.
      latencyMs: median(mine.flatMap((e) => (e.latencyMs === null || e.cached ? [] : [e.latencyMs]))),
      problems: mine.flatMap((e) => (e.failure ? [e.failure] : [])),
    };
  }).filter((r) => r.runs);
}

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  // Spreadsheets run cells that start with these characters as formulas.
  const safe = /^[=+\-@\t]/.test(s) && Number.isNaN(Number(s)) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};
export function experimentsCsv(list: readonly Experiment[]): string {
  const head = ["id", "at", "category", "trial", "text", "model", "speaker", "language", "pitch", "pace", "loudness", "temperature", "ok", "cached", "retries", "latencyMs", "seconds", "rating", "failure", "problemFrom", "problemTo", "item", "requestId", "error", "notes"];
  return [
    head.join(","),
    ...list.map((e) => [e.id, e.at, e.category, e.trial, e.text, e.model, e.speaker, e.language, e.settings.pitch, e.settings.pace, e.settings.loudness, e.settings.temperature, e.ok, e.cached, e.retries, e.latencyMs, e.seconds, e.rating, e.failure, e.problem?.from, e.problem?.to, e.item, e.requestId, e.error, e.notes].map(cell).join(",")),
  ].join("\n");
}
