import { z } from "zod";
import { ACTOR_IDS, GENRES } from "../types.ts";

export const PROJECT_VERSION = 1;
export const EFFECTS = ["none", "radio", "hall", "dark", "robot"] as const;
export const ENVIRONMENTS = ["station", "street", "theatre"] as const;
export const LIGHTINGS = [
  "warm-platform", "warm-vaudeville", "midnight-horror", "velvet-drama", "neon-orbit", "amber-noir", "circus-chaos",
] as const;
export const EMOTIONS = [
  "neutral", "cheerful", "nervous", "scared", "sad", "angry", "tired", "whispering", "dramatic", "shy", "proud", "suspicious", "robotic",
] as const;
export type Effect = (typeof EFFECTS)[number];
export type Emotion = (typeof EMOTIONS)[number];
export type Environment = (typeof ENVIRONMENTS)[number];

export const MAX_SECONDS = 300;
/** Stage metres. The listener faces -z, so a smaller z is further away. */
export const X = { min: -8, max: 8 } as const;
export const Z = { min: -12, max: 2 } as const;
const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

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
  gain: z.number().min(0).max(1),
  rate: z.number().min(0.5).max(2),
  density: z.number().min(0.25).max(4),
  mute: z.boolean(),
  solo: z.boolean(),
  effect: z.enum(EFFECTS),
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
  text: z.string().max(500),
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
});
export type Asset = z.infer<typeof AssetSchema>;

export const ProjectSchema = z.object({
  version: z.literal(PROJECT_VERSION),
  id,
  name: z.string().min(1).max(80),
  brief: z.string().max(1000),
  environment: z.enum(ENVIRONMENTS),
  genre: z.enum(GENRES),
  lighting: z.enum(LIGHTINGS),
  language: z.string().max(8),
  listener: z.object({ x: z.number().min(X.min).max(X.max), z: z.number().min(Z.min).max(6) }),
  performers: z.array(PerformerSchema).max(16),
  clips: z.array(ClipSchema).max(200),
  assets: z.record(AssetSchema),
  markers: z.array(z.object({ id, at: z.number().min(0), label: z.string().max(40) })).max(50),
  loop: z.object({ start: z.number().min(0), end: z.number().min(0) }).nullable(),
  master: z.number().min(0).max(1),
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
  const parsed = ProjectSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(`Not a valid VOCALVERSE project (${issue?.path.join(".") || "file"}: ${issue?.message}).`);
  }
  const p = parsed.data;
  const cast = new Set(p.performers.map((a) => a.id));
  if (p.clips.some((c) => !cast.has(c.performerId))) throw new Error("A clip points to a performer that is not in the project.");
  return p;
}

export const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
export const projectEnd = (p: Pick<Project, "clips">) => p.clips.reduce((end, c) => Math.max(end, c.start + c.duration), 0);

export function blankProject(name = "Untitled world"): Project {
  const now = new Date().toISOString();
  return {
    version: PROJECT_VERSION, id: newId("project"), name, brief: "", environment: "station", genre: "default",
    lighting: "warm-platform", language: "hi-IN", listener: { x: 0, z: 2 }, performers: [], clips: [], assets: {}, markers: [],
    loop: null, master: 0.85, revision: 0, log: [], createdAt: now, updatedAt: now,
  };
}

export function newClip(performerId: string, over: Partial<Clip> = {}): Clip {
  return {
    id: newId("clip"), performerId, assetId: null, stale: false, kind: "dialogue", text: "", original: null, start: 0,
    offset: 0, duration: 2, gain: 1, fadeIn: 0.02, fadeOut: 0.05, rate: 1, loop: false, moveToX: null, ...over,
  };
}
