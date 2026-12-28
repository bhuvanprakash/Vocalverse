import { z } from "zod";
import { ACTOR_IDS, GENRES } from "../types.ts";
import { dress, guessSet, imagine, mentionsStation, WorldSchema } from "./world.ts";

export const PROJECT_VERSION = 2;
export const EFFECTS = ["none", "radio", "hall", "dark", "robot"] as const;
/** "built" is a set put together for one story; `world` says how. */
export const ENVIRONMENTS = ["station", "street", "theatre", "built"] as const;
export const LIGHTINGS = [
  "warm-platform", "warm-vaudeville", "midnight-horror", "velvet-drama", "neon-orbit", "amber-noir", "circus-chaos",
] as const;
export const EMOTIONS = [
  "neutral", "cheerful", "nervous", "scared", "sad", "angry", "tired", "whispering", "dramatic", "shy", "proud", "suspicious", "robotic",
] as const;
/** Where the camera goes for a line. "auto" lets the stage find a clear side by itself. */
export const SHOTS = ["auto", "close", "wide", "low", "high", "two", "circle"] as const;
export type Shot = (typeof SHOTS)[number];
export const FILM_LOOKS = ["natural", "golden", "monsoon", "moonlight", "colour", "noir", "old", "dream"] as const;
/** The place the whole scene is heard in, and the last touch on its mix. */
export const ROOM_IDS = ["none", "room", "station", "theatre", "temple", "cave"] as const;
export type Room = (typeof ROOM_IDS)[number];
export const FINISH_IDS = ["natural", "warm", "clear", "close"] as const;
export type SoundFinish = (typeof FINISH_IDS)[number];
export type FilmLook = (typeof FILM_LOOKS)[number];
export type Effect = (typeof EFFECTS)[number];
export type Emotion = (typeof EMOTIONS)[number];
export type Environment = (typeof ENVIRONMENTS)[number];

export const MAX_SECONDS = 300;
/** Stage metres. The listener faces -z, so a smaller z is further away. */
export const X = { min: -8, max: 8 } as const;
export const Z = { min: -12, max: 2 } as const;
export const LIMIT = { performers: 16, clips: 200, text: 500, takes: 600, variations: 12, points: 64, events: 24 } as const;
const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

/** What the user can protect. "processing" is volume, speed, density and sound treatment. */
export const LOCKS = ["voice", "language", "personality", "dialogue", "position", "processing"] as const;
export type Lock = (typeof LOCKS)[number];

export const PerformerSchema = z.object({
  id,
  name: z.string().min(1).max(60),
  object: z.string().max(60),
  personality: z.string().max(200),
  /** Which sculpted performer plays this part on stage; null uses a plain clay figure. */
  body: z.enum(ACTOR_IDS).nullable(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  voice: z.object({
    speaker: z.string().max(60),
    pitch: z.number().min(-0.5).max(0.5),
    pace: z.number().min(0.5).max(2),
    loudness: z.number().min(0.1).max(2.5),
  }),
  language: z.string().max(8),
  emotion: z.enum(EMOTIONS),
  x: z.number().min(X.min).max(X.max),
  z: z.number().min(Z.min).max(Z.max),
  /** Metres above the floor: on a table, on a branch. Things only; the person behind them always stands on the floor. */
  up: z.number().min(0).max(3).default(0),
  /** Which way they face when nobody is talking, in radians. 0 is the audience. */
  turn: z.number().min(-3.2).max(3.2).default(0),
  /** An elephant is not the size of a rabbit. */
  size: z.number().min(0.4).max(2).default(1),
  gain: z.number().min(0).max(1),
  rate: z.number().min(0.5).max(2),
  density: z.number().min(0.25).max(4),
  mute: z.boolean(),
  solo: z.boolean(),
  effect: z.enum(EFFECTS),
  /** The character bible. Sent with every writing or directing request about this performer. */
  bible: z.object({ style: z.string().max(200), relationships: z.string().max(400), avoid: z.string().max(300) }).default({ style: "", relationships: "", avoid: "" }),
  locks: z.array(z.enum(LOCKS)).max(LOCKS.length).default([]),
});
export type Performer = z.infer<typeof PerformerSchema>;

export const ClipSchema = z.object({
  id,
  performerId: id,
  /** null until the line has been voiced. */
  assetId: id.nullable(),
  /** The words or performer changed since this audio was made; old audio keeps playing until re-voiced. */
  stale: z.boolean(),
  kind: z.enum(["dialogue", "foley"]),
  text: z.string().max(LIMIT.text),
  original: z.object({ text: z.string(), language: z.string() }).nullable(),
  start: z.number().min(0).max(MAX_SECONDS),
  offset: z.number().min(0),
  duration: z.number().min(0.05).max(MAX_SECONDS),
  gain: z.number().min(0).max(2),
  fadeIn: z.number().min(0).max(30),
  fadeOut: z.number().min(0).max(30),
  rate: z.number().min(0.5).max(2),
  loop: z.boolean(),
  /** Walk to this x while the clip plays. */
  moveToX: z.number().min(X.min).max(X.max).nullable(),
  /** Copies and halves of a clip share the take history of the clip they came from. */
  performanceId: id.optional(),
  /** Delivery for this line only; null follows the performer. */
  emotion: z.enum(EMOTIONS).nullable().default(null),
  locked: z.boolean().default(false),
  shot: z.enum(SHOTS).default("auto"),
  /** Speed the user chose, while a longer take plays faster to stay inside its slot. */
  baseRate: z.number().min(0.5).max(2).nullable().default(null),
  /** The paragraph of the project's source this line came from. */
  source: id.nullable().default(null),
  /** "source": the author's own words. "adapted": reworded, or a sound made from a description. "added": not in the source. */
  origin: z.enum(["source", "adapted", "added"]).nullable().default(null),
});
export type Clip = z.infer<typeof ClipSchema>;

export const AssetSchema = z.object({
  id,
  text: z.string(),
  speaker: z.string(),
  model: z.string(),
  language: z.string(),
  duration: z.number(),
  latencyMs: z.number().nullable(),
  source: z.enum(["bulbul", "import"]),
  createdAt: z.string(),
  /** What was really sent. null for imports and for audio made before settings were kept. */
  settings: z.object({ pitch: z.number(), pace: z.number(), loudness: z.number(), temperature: z.number().optional() }).nullable().default(null),
  requestId: z.string().nullable().default(null),
});
export type Asset = z.infer<typeof AssetSchema>;

/** One recorded performance of a line. Never edited or replaced, apart from the listener's rating. */
export const TakeSchema = z.object({
  id,
  characterId: id,
  performanceId: id,
  parentTakeId: id.nullable(),
  assetId: id,
  script: z.string().max(LIMIT.text),
  direction: z.enum(EMOTIONS),
  model: z.string(),
  speaker: z.string(),
  language: z.string(),
  /** Voiced part of the asset, in seconds. */
  from: z.number().min(0),
  duration: z.number().min(0),
  createdAt: z.string(),
  generationSettings: AssetSchema.shape.settings,
  provenance: z.enum(["bulbul", "cached", "import"]),
  rating: z.number().int().min(1).max(5).nullable(),
});
export type Take = z.infer<typeof TakeSchema>;

export const PARAMS = ["volume", "pan", "rate", "reverb", "distance", "filter", "density"] as const;
export type Param = (typeof PARAMS)[number];
export const PointSchema = z.object({ t: z.number().min(0).max(MAX_SECONDS), v: z.number(), smooth: z.boolean() });
export type Point = z.infer<typeof PointSchema>;
export const LaneSchema = z.object({ performerId: id, param: z.enum(PARAMS), points: z.array(PointSchema).min(1).max(LIMIT.points) });
export type Lane = z.infer<typeof LaneSchema>;

export const TriggerSchema = z.discriminatedUnion("on", [
  z.object({ on: z.literal("time"), at: z.number().min(0).max(MAX_SECONDS) }),
  z.object({ on: z.literal("clip_start"), clipId: id }),
  z.object({ on: z.literal("clip_end"), clipId: id }),
  z.object({ on: z.literal("region"), performerId: id, from: z.number().min(X.min).max(X.max), to: z.number().min(X.min).max(X.max) }),
  z.object({ on: z.literal("moves"), performerId: id }),
  z.object({ on: z.literal("event"), eventId: id }),
  z.object({ on: z.literal("user") }),
]);
export type Trigger = z.infer<typeof TriggerSchema>;
export const EventActionSchema = z.discriminatedUnion("do", [
  z.object({ do: z.literal("play"), clipId: id }),
  z.object({ do: z.literal("stop"), performerId: id, fade: z.number().min(0).max(10) }),
  z.object({ do: z.literal("volume"), performerId: id, value: z.number().min(0).max(2), over: z.number().min(0).max(30) }),
  /** How thick a background gets, as a multiple of the performer's own density. */
  z.object({ do: z.literal("density"), performerId: id, value: z.number().min(0.25).max(4), over: z.number().min(0).max(30) }),
  z.object({ do: z.literal("move"), performerId: id, x: z.number().min(X.min).max(X.max), over: z.number().min(0.1).max(30) }),
]);
export type EventAction = z.infer<typeof EventActionSchema>;
export const SceneEventSchema = z.object({
  id,
  name: z.string().min(1).max(80),
  enabled: z.boolean(),
  trigger: TriggerSchema,
  delay: z.number().min(0).max(60),
  actions: z.array(EventActionSchema).min(1).max(12),
});
export type SceneEvent = z.infer<typeof SceneEventSchema>;

/** Everything that can differ between two versions of the same production. */
export const SceneSchema = z.object({
  environment: z.enum(ENVIRONMENTS),
  world: WorldSchema.nullable().default(null),
  /** The story moves somewhere else when this line starts. Tied to the line, so it keeps its place when timings change. */
  setChanges: z.array(z.object({ clipId: id, environment: z.enum(ENVIRONMENTS), world: WorldSchema.nullable(), lighting: z.enum(LIGHTINGS).nullable() })).max(20).default([]),
  genre: z.enum(GENRES),
  lighting: z.enum(LIGHTINGS),
  /** How the scene is filmed: its colours, wide cinema bars, and whether the camera cuts or glides between people. */
  picture: z.object({ look: z.enum(FILM_LOOKS), strength: z.number().min(0).max(1), bars: z.boolean(), cuts: z.boolean() }).default({ look: "natural", strength: 1, bars: false, cuts: false }),
  /** `duck` is how far backgrounds step back while somebody speaks. */
  sound: z.object({ room: z.enum(ROOM_IDS), amount: z.number().min(0).max(1), duck: z.number().min(0).max(1), finish: z.enum(FINISH_IDS) }).default({ room: "none", amount: 0.35, duck: 0.62, finish: "natural" }),
  language: z.string().max(8),
  listener: z.object({ x: z.number().min(X.min).max(X.max), z: z.number().min(Z.min).max(6) }),
  performers: z.array(PerformerSchema).max(LIMIT.performers),
  clips: z.array(ClipSchema).max(LIMIT.clips),
  markers: z.array(z.object({ id, at: z.number().min(0), label: z.string().max(40) })).max(50),
  loop: z.object({ start: z.number().min(0), end: z.number().min(0) }).nullable(),
  master: z.number().min(0).max(1),
  automation: z.array(LaneSchema).max(LIMIT.performers * PARAMS.length).default([]),
  events: z.array(SceneEventSchema).max(LIMIT.events).default([]),
});
export type Scene = z.infer<typeof SceneSchema>;

/** What the project was made from: a paste, a scanned document or a spoken story, as the user approved it. */
export const SourceSchema = z.object({
  from: z.enum(["paste", "document", "voice"]),
  mode: z.enum(["written", "faithful", "creative"]),
  paragraphs: z.array(z.object({ id, page: z.number().int().min(1).nullable(), text: z.string().max(6000) })).max(1000),
});

export const VariationSchema = z.object({
  id,
  name: z.string().min(1).max(60),
  description: z.string().max(300),
  parentVariationId: id.nullable(),
  createdAt: z.string(),
  /** Project revision the variation was made from. */
  sceneRevision: z.number().int().min(0),
  kind: z.enum(["original", "alternate", "language"]),
  /** Audio is referenced by id, never copied. For the open variation this is refreshed when you switch away. */
  scene: SceneSchema,
});
export type Variation = z.infer<typeof VariationSchema>;

export const ProjectSchema = SceneSchema.extend({
  version: z.literal(PROJECT_VERSION),
  id,
  name: z.string().min(1).max(80),
  brief: z.string().max(1000),
  assets: z.record(AssetSchema),
  takes: z.array(TakeSchema).max(LIMIT.takes).default([]),
  /** Empty until the first alternate version is made. */
  variations: z.array(VariationSchema).max(LIMIT.variations).default([]),
  variationId: id.nullable().default(null),
  source: SourceSchema.nullable().default(null),
  revision: z.number().int().min(0),
  log: z.array(z.object({ at: z.string(), command: z.string(), summary: z.string(), origin: z.string() })).max(100),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Project = z.infer<typeof ProjectSchema>;

/** Validates untrusted project data and is the one place future versions are upgraded. */
export function migrateProject(raw: unknown): Project {
  const version = (raw as { version?: unknown } | null)?.version;
  if (typeof version === "number" && version > PROJECT_VERSION) {
    throw new Error("This project was made with a newer VOCALVERSE.");
  }
  // Version 2 only added fields, and every one of them has a default.
  const parsed = ProjectSchema.safeParse(version === 1 ? { ...(raw as object), version: PROJECT_VERSION } : raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(`Not a valid VOCALVERSE project (${issue?.path.join(".") || "file"}: ${issue?.message}).`);
  }
  const p = parsed.data;
  // Before sets could be built, every story was put at the station. Give those the place they were about.
  if (p.environment === "station" && !("world" in (raw as object))) {
    const story = [p.name, p.brief, ...p.performers.map((a) => `${a.name} ${a.object}`), ...p.clips.map((c) => c.text)].join("\n");
    const set = guessSet(p.brief || story) ?? guessSet(story);
    if (!mentionsStation(story)) Object.assign(p, set ? dress(set, story) : imagine(story, p.name));
  }
  const cast = new Set(p.performers.map((a) => a.id));
  if (p.clips.some((c) => !cast.has(c.performerId))) throw new Error("A clip points to a performer that is not in the project.");
  if (p.variationId && !p.variations.some((v) => v.id === p.variationId)) throw new Error("The open version is missing from the project.");
  return p;
}

export const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
export const projectEnd = (p: Pick<Project, "clips">) => p.clips.reduce((end, c) => Math.max(end, c.start + c.duration), 0);

export function blankProject(name = "Untitled world"): Project {
  const now = new Date().toISOString();
  return {
    version: PROJECT_VERSION, id: newId("project"), name, brief: "", environment: "theatre", world: null, setChanges: [], genre: "default",
    lighting: "warm-platform", picture: { look: "natural", strength: 1, bars: false, cuts: false }, sound: { room: "none", amount: 0.35, duck: 0.62, finish: "natural" }, language: "hi-IN", listener: { x: 0, z: 2 }, performers: [], clips: [], assets: {}, markers: [],
    loop: null, master: 0.85, automation: [], events: [], takes: [], variations: [], variationId: null, source: null, revision: 0, log: [], createdAt: now, updatedAt: now,
  };
}

export function newClip(performerId: string, over: Partial<Clip> = {}): Clip {
  return {
    id: newId("clip"), performerId, assetId: null, stale: false, kind: "dialogue", text: "", original: null, start: 0,
    offset: 0, duration: 2, gain: 1, fadeIn: 0.02, fadeOut: 0.05, rate: 1, loop: false, moveToX: null, emotion: null, locked: false, shot: "auto", baseRate: null, source: null, origin: null, ...over,
  };
}

/** Keeps an edited project inside its own limits, so whatever is saved can always be opened again. */
export function tidy(p: Project): Project {
  if (p.clips.length > LIMIT.clips) throw new Error(`A scene can hold ${LIMIT.clips} clips.`);
  if (p.performers.length > LIMIT.performers) throw new Error(`A scene can hold ${LIMIT.performers} performers.`);
  if (p.events.length > LIMIT.events) throw new Error(`A scene can hold ${LIMIT.events} events.`);
  if (p.variations.length > LIMIT.variations) throw new Error(`A project can hold ${LIMIT.variations} versions. Delete one first.`);
  if (p.takes.length > LIMIT.takes) throw new Error(`A project can hold ${LIMIT.takes} takes.`);
  if (p.clips.some((c) => c.start > MAX_SECONDS)) throw new Error(`A scene can be ${MAX_SECONDS / 60} minutes long.`);
  const fits = (c: Clip) => c.duration >= 0.05 && c.duration <= MAX_SECONDS && c.start >= 0 && c.offset >= 0 && c.text.length <= LIMIT.text;
  return p.clips.every(fits) ? p : {
    ...p,
    clips: p.clips.map((c) => (fits(c) ? c : { ...c, start: Math.max(0, c.start), offset: Math.max(0, c.offset), duration: clamp(c.duration, 0.05, MAX_SECONDS), text: c.text.slice(0, LIMIT.text) })),
  };
}
