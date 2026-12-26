import { checkScene, repairScene } from "./scene.ts";
import {
  ACTOR_IDS,
  GENRES,
  type ActorId,
  type ActorState,
  type DirectorChange,
  type DirectorPatch,
  type Genre,
  type LightingTheme,
} from "../types.ts";

export const ALLOWED_ROLES = [
  "default",
  "cheerful",
  "exhausted",
  "reluctant",
  "strike",
  "stage fright",
  "leading actor",
  "shy",
  "ominous",
  "dread",
  "haunted",
  "looming",
  "distant",
  "whispering",
  "theatrical",
  "melancholy",
  "solemn",
  "wistful",
  "orbital",
  "solar",
  "telemetry",
  "airlock",
  "ai-dispatch",
  "stalking",
  "noir",
  "tense",
  "narrator",
  "suspect",
  "missing",
  "overtime",
  "panicked",
  "sprinting",
  "heckling",
  "opera diva",
] as const;

export const GENRE_LIGHTING: Record<Genre, LightingTheme> = {
  default: "warm-platform",
  comedy: "warm-vaudeville",
  horror: "midnight-horror",
  drama: "velvet-drama",
  scifi: "neon-orbit",
  detective: "amber-noir",
  chaos: "circus-chaos",
};

const GENRE_NAMES: Record<Genre, string> = { default: "the usual mood", comedy: "comedy", horror: "horror", drama: "drama", scifi: "sci-fi", detective: "detective", chaos: "chaos" };

const GENRE_DEFAULTS: Record<Genre, DirectorChange[]> = {
  default: ACTOR_IDS.map((id) => ({ id, role: "default", rate: 1, density: 1, processed: false })),
  comedy: [
    { id: "pigeon", role: "leading actor", gain: 0.78, rate: 1.18, density: 1.25 },
    { id: "train", role: "reluctant", gain: 0.52, rate: 0.96, density: 0.9 },
    { id: "bell", role: "opera diva", gain: 0.5, rate: 1.12 },
    { id: "thunder", role: "shy", gain: 0.22, rate: 1.25 },
  ],
  horror: [
    { id: "rain", role: "ominous", gain: 0.58, rate: 0.72, density: 1.45, processed: true },
    { id: "clock", role: "dread", gain: 0.44, rate: 0.68, density: 0.75, processed: true },
    { id: "wind", role: "haunted", gain: 0.46, rate: 0.75, density: 1.3, processed: true },
    { id: "thunder", role: "looming", gain: 0.64, rate: 0.66, processed: true },
    { id: "train", role: "ominous", gain: 0.5, rate: 0.74, processed: true },
    { id: "bell", role: "distant", gain: 0.28, rate: 0.7, processed: true },
    { id: "announcer", role: "whispering", gain: 0.66, rate: 0.82 },
  ],
  drama: [
    { id: "announcer", role: "theatrical", gain: 0.86, rate: 0.84 },
    { id: "train", role: "exhausted", gain: 0.45, rate: 0.78, density: 0.65 },
    { id: "rain", role: "melancholy", gain: 0.48, rate: 0.86, density: 1.2 },
    { id: "bell", role: "solemn", gain: 0.42, rate: 0.75 },
    { id: "chai", role: "wistful", gain: 0.36, rate: 0.88 },
  ],
  scifi: [
    { id: "train", role: "orbital", gain: 0.68, rate: 1.32, density: 1.35, processed: true },
    { id: "wind", role: "solar", gain: 0.42, rate: 1.4, density: 1.2, processed: true },
    { id: "clock", role: "telemetry", gain: 0.34, rate: 1.45, density: 1.5, processed: true },
    { id: "bell", role: "airlock", gain: 0.4, rate: 1.25, processed: true },
    { id: "announcer", role: "ai-dispatch", gain: 0.78, rate: 1.06, processed: true },
  ],
  detective: [
    { id: "steps", role: "stalking", gain: 0.56, rate: 0.84, density: 0.85 },
    { id: "rain", role: "noir", gain: 0.52, rate: 0.88, density: 1.3 },
    { id: "clock", role: "tense", gain: 0.38, rate: 0.9, density: 1.0 },
    { id: "announcer", role: "narrator", gain: 0.82, rate: 0.86 },
    { id: "pigeon", role: "suspect", gain: 0.4, rate: 0.92 },
    { id: "train", role: "missing", gain: 0.18, rate: 0.8 },
  ],
  chaos: [
    { id: "pigeon", role: "leading actor", gain: 0.88, rate: 1.48, density: 1.8 },
    { id: "train", role: "strike", gain: 0.25, rate: 1.45, density: 0.4 },
    { id: "rain", role: "overtime", gain: 0.65, rate: 1.38, density: 1.9 },
    { id: "bell", role: "panicked", gain: 0.72, rate: 1.5, density: 1.7 },
    { id: "thunder", role: "stage fright", gain: 0.2, rate: 1.35 },
    { id: "steps", role: "sprinting", gain: 0.6, rate: 1.48, density: 1.8 },
    { id: "chai", role: "heckling", gain: 0.68, rate: 1.28 },
  ],
};

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

const VALID_ACTOR_KEYS = new Set(["id", "role", "gain", "pan", "rate", "density", "mute", "solo", "processed"]);
const VALID_PATCH_KEYS = new Set(["revision", "genre", "lighting", "summary", "changes", "scene", "origin", "unsupportedNote"]);
const ROLE_SET = new Set<string>(ALLOWED_ROLES);
const ACTOR_SET = new Set<string>(ACTOR_IDS);
const GENRE_SET = new Set<string>(GENRES);

const LIMITS = { gain: [0, 1], pan: [-1, 1], rate: [0.5, 2], density: [0.2, 2] } as const;

/**
 * Repairs a model's small slips before the strict check: "louder" past full volume becomes full volume, and a role, field or
 * performer that does not exist is left out. The rest of the direction still counts. Null when nothing usable is left.
 */
export function repairModelPatch(raw: unknown, revision: number, currentGenre: Genre): Record<string, unknown> | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const asked: unknown[] = Array.isArray(r.changes) ? r.changes : [];
  const changes = asked.flatMap((item) => {
    const c = (item ?? {}) as Record<string, unknown>;
    if (!ACTOR_SET.has(String(c.id))) return [];
    const out: Record<string, unknown> = { id: c.id };
    if (ROLE_SET.has(String(c.role))) out.role = c.role;
    for (const [key, [min, max]] of Object.entries(LIMITS)) {
      const v = typeof c[key] === "string" ? parseFloat(c[key]) : c[key];
      if (typeof v === "number" && Number.isFinite(v)) out[key] = clamp(v, min, max);
    }
    for (const key of ["mute", "solo", "processed"]) if (typeof c[key] === "boolean") out[key] = c[key];
    return Object.keys(out).length > 1 ? [out] : [];
  });
  const genre = GENRE_SET.has(String(r.genre)) ? (r.genre as Genre) : currentGenre;
  const scene = repairScene(r.scene);
  if (!changes.length && !scene.length && genre === currentGenre && (asked.length > 0 || !GENRE_SET.has(String(r.genre)))) return null;
  return { revision, genre, summary: r.summary, changes, ...(scene.length && { scene }) };
}

export function validateDirectorPatch(input: unknown, expectedMinRevision = 0): { ok: true; patch: DirectorPatch } | { ok: false; error: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "Patch must be an object." };
  }
  const raw = input as Record<string, unknown>;
  for (const key of Object.keys(raw)) {
    if (!VALID_PATCH_KEYS.has(key)) {
      return { ok: false, error: `Unexpected field: ${key}` };
    }
  }
  const revision = Number(raw.revision);
  if (!Number.isInteger(revision) || revision < expectedMinRevision) {
    return { ok: false, error: `Stale or invalid revision: ${String(raw.revision)}` };
  }
  const genre = String(raw.genre ?? "default");
  if (!GENRE_SET.has(genre)) {
    return { ok: false, error: `Unsupported genre: ${genre}` };
  }
  if (!Array.isArray(raw.changes)) {
    return { ok: false, error: "changes must be an array." };
  }
  const changes: DirectorChange[] = [];
  for (const item of raw.changes) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { ok: false, error: "Each change must be an object." };
    }
    const c = item as Record<string, unknown>;
    for (const key of Object.keys(c)) {
      if (!VALID_ACTOR_KEYS.has(key)) {
        return { ok: false, error: `Unexpected change field: ${key}` };
      }
    }
    const id = String(c.id ?? "");
    if (!ACTOR_SET.has(id)) {
      return { ok: false, error: `Unknown actor id: ${id}` };
    }
    const clean: DirectorChange = { id: id as ActorId };
    if (c.role !== undefined) {
      const role = String(c.role);
      if (!ROLE_SET.has(role)) {
        return { ok: false, error: `Unsupported role: ${role}` };
      }
      clean.role = role;
    }
    if (c.gain !== undefined) {
      const v = Number(c.gain);
      if (!Number.isFinite(v) || v < 0 || v > 1) return { ok: false, error: `gain out of range for ${id}` };
      clean.gain = clamp(v, 0, 1);
    }
    if (c.pan !== undefined) {
      const v = Number(c.pan);
      if (!Number.isFinite(v) || v < -1 || v > 1) return { ok: false, error: `pan out of range for ${id}` };
      clean.pan = clamp(v, -1, 1);
    }
    if (c.rate !== undefined) {
      const v = Number(c.rate);
      if (!Number.isFinite(v) || v < 0.5 || v > 2) return { ok: false, error: `rate out of range for ${id}` };
      clean.rate = clamp(v, 0.5, 2);
    }
    if (c.density !== undefined) {
      const v = Number(c.density);
      if (!Number.isFinite(v) || v < 0.2 || v > 2) return { ok: false, error: `density out of range for ${id}` };
      clean.density = clamp(v, 0.2, 2);
    }
    if (c.mute !== undefined) clean.mute = Boolean(c.mute);
    if (c.solo !== undefined) clean.solo = Boolean(c.solo);
    if (c.processed !== undefined) clean.processed = Boolean(c.processed);
    changes.push(clean);
  }

  const scene = raw.scene === undefined ? [] : checkScene(raw.scene);
  if (!scene) return { ok: false, error: "The scene changes are not usable." };

  return {
    ok: true,
    patch: {
      revision,
      genre: genre as Genre,
      lighting: GENRE_LIGHTING[genre as Genre],
      summary: typeof raw.summary === "string" ? raw.summary.slice(0, 180) : undefined,
      changes,
      ...(scene.length && { scene }),
      origin: raw.origin as DirectorPatch["origin"],
      unsupportedNote: typeof raw.unsupportedNote === "string" ? raw.unsupportedNote.slice(0, 220) : undefined,
    },
  };
}

/**
 * Applies genre defaults FIRST, then explicit actor exceptions LAST so
 * requests like "Make it horror but keep the train cheerful" always preserve
 * the cheerful train override.
 */
export function applyDirectorPatch(
  actors: readonly ActorState[],
  patch: DirectorPatch,
  currentGenre?: Genre
): ActorState[] {
  // Refining the current genre must not re-cast anyone the direction did not mention.
  // A new genre (or a preset button) starts from neutral so old genre effects do not leak through.
  const recast = patch.genre !== currentGenre || patch.origin === "local-preset";
  const defaults = recast ? [...GENRE_DEFAULTS.default, ...GENRE_DEFAULTS[patch.genre]] : [];
  const merged = new Map<ActorId, DirectorChange>();
  for (const def of defaults) {
    merged.set(def.id, { ...merged.get(def.id), ...def });
  }
  for (const exc of patch.changes) {
    merged.set(exc.id, { ...(merged.get(exc.id) ?? { id: exc.id }), ...exc });
  }
  return actors.map((actor) => {
    const ch = merged.get(actor.id);
    if (!ch) return { ...actor };
    return {
      ...actor,
      role: ch.role ?? actor.role,
      gain: ch.gain !== undefined ? clamp(ch.gain, 0, 1) : actor.gain,
      pan: ch.pan !== undefined ? clamp(ch.pan, -1, 1) : actor.pan,
      rate: ch.rate !== undefined ? clamp(ch.rate, 0.5, 2) : actor.rate,
      density: ch.density !== undefined ? clamp(ch.density, 0.2, 2) : actor.density,
      mute: ch.mute !== undefined ? ch.mute : actor.mute,
      solo: ch.solo !== undefined ? ch.solo : actor.solo,
      processed: ch.processed !== undefined ? ch.processed : actor.processed,
    };
  });
}

export type MixRow = Pick<ActorState, "id" | "role" | "gain" | "pan" | "rate" | "density" | "mute" | "solo">;

const ACTOR_WORDS: Record<ActorId, RegExp> = {
  train: /\b(train|engine)\b|ट्रेन|रेल/,
  rain: /\brain|\bbaarish\b|बारिश/,
  bell: /\bbell|घंटी/,
  pigeon: /\bpigeon|\bkabootar\b|कबूतर/,
  steps: /\b(foot)?steps\b|कदम/,
  thunder: /\bthunder|बादल/,
  clock: new RegExp("\\bclock|घड़ी".normalize("NFC")),
  wind: /\bwind\b|हवा/,
  chai: /\b(chai|tea)\b|चाय/,
  announcer: /\bannounce|\bstation master\b|अनाउंसर/,
};

const nfc = (source: string) => new RegExp(source.normalize("NFC"));
const INTENTS: [RegExp, (now: MixRow | undefined) => Omit<DirectorChange, "id">][] = [
  [nfc("\\b(unmute|bring back)\\b|वापस"), () => ({ mute: false })],
  [nfc("\\b(mute|remove|silence)\\b|चुप|बंद"), () => ({ mute: true, solo: false })],
  [nfc("\\b(solo|only)\\b|सिर्फ|केवल"), () => ({ solo: true, mute: false })],
  [nfc("\\b(louder|heavier|turn up)\\b|तेज़|तेज|ज़ोर"), (n) => ({ gain: Math.min(1, (n?.gain ?? 0.5) + 0.25), mute: false })],
  [nfc("\\b(quieter|softer|turn down)\\b|धीम|धीरे|कम कर"), (n) => ({ gain: Math.max(0.08, (n?.gain ?? 0.5) - 0.2) })],
  [nfc("\\bfaster\\b|जल्दी"), (n) => ({ rate: Math.min(2, (n?.rate ?? 1) + 0.2) })],
  [nfc("\\bslower\\b"), (n) => ({ rate: Math.max(0.5, (n?.rate ?? 1) - 0.2) })],
  [nfc("\\b(sad|sadder|melancholy)\\b|उदास|दुखी"), () => ({ role: "melancholy", rate: 0.84 })],
  [nfc("\\b(happy|cheerful)\\b|खुश"), () => ({ role: "cheerful", rate: 1.08, processed: false })],
  [nfc("\\b(scared|afraid|frightened|panicked)\\b|डर"), () => ({ role: "panicked", rate: 1.15 })],
  [nfc("\\b(tired|sleepy|exhausted)\\b|थक"), () => ({ role: "exhausted", rate: 0.78 })],
  [nfc("\\bwhisper"), () => ({ role: "whispering", gain: 0.3, rate: 0.9 })],
  [nfc("\\b(opera|diva)\\b"), () => ({ role: "opera diva", gain: 0.6, rate: 0.85 })],
  [nfc("\\bleft\\b|बाएँ|बाएं"), () => ({ pan: -0.8 })],
  [nfc("\\bright\\b|दाएँ|दाएं"), () => ({ pan: 0.8 })],
];

/** "<actor> <change>" per clause, relative to the current mix. */
function matchActorClauses(text: string, mix: readonly MixRow[]): DirectorChange[] {
  const out: DirectorChange[] = [];
  for (const clause of text.split(/[,.;।]|\b(?:and|but|then)\b|\s(?:और|लेकिन)\s/)) {
    for (const id of ACTOR_IDS) {
      if (!ACTOR_WORDS[id].test(clause)) continue;
      const now = mix.find((row) => row.id === id);
      const change = INTENTS.filter(([re]) => re.test(clause)).reduce<DirectorChange>(
        (acc, [, make]) => ({ ...acc, ...make(now) }),
        { id }
      );
      if (Object.keys(change).length > 1) out.push(change);
    }
  }
  return out;
}

/**
 * Deterministic offline matcher for documented commands.
 * Always marks unsupported free text honestly instead of faking an LLM call.
 */
export function matchLocalCommand(
  command: string,
  nextRevision: number,
  currentGenre: Genre = "default",
  mix: readonly MixRow[] = []
): DirectorPatch {
  const text = command.trim().toLowerCase().normalize("NFC");
  let genre: Genre = currentGenre;
  if (/\bhorror|scary|spooky|ghost|creepy\b/.test(text)) genre = "horror";
  else if (/\bcomedy|funny|silly|goofy|comic\b/.test(text)) genre = "comedy";
  else if (/\bdrama|dramatic|tragic|soap|emotional|intense\b/.test(text)) genre = "drama";
  else if (/\bsci[- ]?fi|science fiction|space|orbit|saturn|future\b/.test(text)) genre = "scifi";
  else if (/\bdetective|noir|mystery|crime|investigat\b/.test(text)) genre = "detective";
  else if (/\bchaos|chaotic|wild|crazy|mayhem\b/.test(text)) genre = "chaos";
  const genreNamed = genre !== "default" && new RegExp(genre).test(text);

  const exceptions: DirectorChange[] = matchActorClauses(text, mix);
  if (/heav(y|ier).{0,16}\brain|\brain.{0,16}heav|\brainfall/.test(text)) {
    exceptions.push({ id: "rain", role: "melancholy", gain: 0.86, density: 1.85, processed: true });
  }
  if (/remove.{0,20}crowd|no crowd|quiet crowd|empty (station|platform)|quiet platform/.test(text)) {
    exceptions.push({ id: "chai", mute: true, gain: 0.05 });
    exceptions.push({ id: "steps", mute: true, gain: 0.05 });
  }
  if (/announcer.{0,24}(fright|scared|afraid|fear|panic)|frightened announcer/.test(text)) {
    exceptions.push({ id: "announcer", role: "panicked", gain: 0.88, rate: 1.12 });
  }
  if (/train.{0,40}(distance|distant|approach)|distant.{0,20}train/.test(text)) {
    exceptions.push({ id: "train", role: "distant", gain: 0.38, pan: 0.55, rate: 0.92, density: 0.7 });
  }
  if (/distant thunder|thunder.{0,16}distant/.test(text)) {
    exceptions.push({ id: "thunder", role: "distant", gain: 0.34, pan: -0.4, rate: 0.7, processed: true });
  }
  if (/mute.{0,12}wind|no wind/.test(text)) {
    exceptions.push({ id: "wind", mute: true, gain: 0.04 });
  }
  if (/loud(er)? chai|chai stall/.test(text)) {
    exceptions.push({ id: "chai", mute: false, gain: 0.78, role: "heckling" });
  }
  if (/soft rain/.test(text) && !/heav(y|ier).{0,16}\brain/.test(text)) {
    exceptions.push({ id: "rain", gain: 0.32, density: 0.85, role: "whispering" });
  }
  if (/announcer.{0,24}theatrical|teacher/.test(text)) {
    exceptions.push({ id: "announcer", role: "theatrical", gain: 0.84, rate: 0.9 });
  }
  if (/\bnight\b|monsoon/.test(text) && genre === "default") {
    genre = "horror";
  }
  if (/train.*cheerful|cheerful.*train/.test(text)) {
    exceptions.push({ id: "train", role: "cheerful", gain: 0.72, rate: 1.08, processed: false });
  }
  if (/train.*refus|train.*strike/.test(text)) {
    exceptions.push({ id: "train", role: "strike", gain: 0.15, rate: 0.8 });
  }
  if (/pigeon.*lead|promote.*pigeon|pigeon.*hero/.test(text)) {
    exceptions.push({ id: "pigeon", role: "leading actor", gain: 0.85, rate: 1.15, density: 1.4 });
  }
  if (/thunder.*stage fright|shy.*thunder|thunder.*shy/.test(text)) {
    exceptions.push({ id: "thunder", role: "stage fright", gain: 0.18, rate: 1.12 });
  }
  const byActor = new Map<ActorId, DirectorChange>();
  for (const ch of exceptions) byActor.set(ch.id, { ...byActor.get(ch.id), ...ch });
  const changes = [...byActor.values()];
  const matched = genre !== currentGenre || genreNamed || changes.length > 0;
  return {
    revision: nextRevision,
    genre,
    lighting: GENRE_LIGHTING[genre],
    summary: matched
      ? `Done: ${[genre !== currentGenre || genreNamed ? GENRE_NAMES[genre] : "", changes.map((c) => c.id).join(", ")].filter(Boolean).join(", with changes to ")}.`
      : "Nothing changed.",
    changes,
    origin: "local-match",
    unsupportedNote: matched
      ? undefined
      : "Nothing changed. Try: add 10 butterflies, make it snow, take us to the beach, or make the train louder.",
  };
}
