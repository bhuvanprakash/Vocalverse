import type { SceneOp } from "./director/scene.ts";
export const ACTOR_IDS = [
  "train",
  "rain",
  "bell",
  "pigeon",
  "steps",
  "thunder",
  "clock",
  "wind",
  "chai",
  "announcer",
] as const;

export type ActorId = (typeof ACTOR_IDS)[number];

export const GENRES = [
  "default",
  "comedy",
  "horror",
  "drama",
  "scifi",
  "detective",
  "chaos",
] as const;

export type Genre = (typeof GENRES)[number];

export interface VoiceSettings {
  speaker: string;
  pitch: number;
  pace: number;
  loudness: number;
  temperature?: number;
}

export type LightingTheme =
  | "warm-platform"
  | "warm-vaudeville"
  | "midnight-horror"
  | "velvet-drama"
  | "neon-orbit"
  | "amber-noir"
  | "circus-chaos";

export type ShowAct = "blackout" | "intro" | "strike" | "reveal" | "direct";

export type AppMode = "approved" | "live" | "rehearsal";

export interface SceneActorSeed {
  id: ActorId;
  /** Stage name, e.g. Raghu. */
  name: string;
  bio: string;
  personality: string;
  gain: number;
  pan: number;
  mute: boolean;
  solo: boolean;
}

export interface ActorState extends SceneActorSeed {
  rate: number;
  density: number;
  role: string;
  processed: boolean;
  source: "approved" | "live" | "rehearsal" | "local-import";
  takeUrl?: string;
}

export interface IntroCue {
  actor: ActorId;
  text: string;
  en?: string;
  hi?: string;
  /** Quiet held before this voice, in seconds. */
  pause: number;
}

export interface StrikeLine {
  actor: ActorId;
  text: string;
  /** Native-script text sent to TTS; captions keep `text`. */
  speak?: string;
  /** Subtitle translations. */
  en?: string;
  hi?: string;
  /** Speaking speed for this line only, when the performer's usual one does not suit it. */
  pace?: number;
  /** Silence held before this line, in seconds. */
  pause?: number;
}

export interface MiscastLine {
  actor: ActorId;
  role: string;
  text: string;
  speak?: string;
}

export interface PlatformZeroScene {
  title: string;
  actors: SceneActorSeed[];
  intro: IntroCue[];
  strike: StrikeLine[];
  miscast: MiscastLine[];
}

export interface AuditionScript {
  id: string;
  actor: ActorId;
  text: string;
  kind: "foley" | "speech";
}

export interface TakeEntry {
  id: string;
  actor: ActorId;
  /** "night" lines belong to the Night Shift demo and "story" lines to The Last Train. Neither plays in Platform Zero. */
  kind: "foley" | "speech" | "dialogue" | "miscast" | "night" | "story";
  text?: string;
  role: string;
  url: string;
  clipHash: string;
  source: "sarvam-bulbul" | "local-human-import";
  model?: string;
  speaker?: string;
  language?: string;
  processing: "raw" | "processed";
  notes?: string;
}

export interface TakesManifest {
  approved: TakeEntry[];
}

export interface DirectorChange {
  id: ActorId;
  role?: string;
  gain?: number;
  pan?: number;
  rate?: number;
  density?: number;
  mute?: boolean;
  solo?: boolean;
  processed?: boolean;
}

export interface DirectorPatch {
  revision: number;
  genre: Genre;
  lighting?: LightingTheme;
  summary?: string;
  changes: DirectorChange[];
  /** What changes on the stage itself: guests, weather, sky, place, paint. */
  scene?: SceneOp[];
  origin?: "server-sarvam" | "local-preset" | "local-match";
  unsupportedNote?: string;
}

export interface PresetDefinition {
  id: Exclude<Genre, "default">;
  label: string;
  tagline: string;
  genre: Exclude<Genre, "default">;
  lighting: LightingTheme;
  command: string;
  changes: DirectorChange[];
}

export interface CaptionCue {
  id: string;
  at: number;
  duration: number;
  actor: ActorId;
  label: string;
  text: string;
  en?: string;
  hi?: string;
  act: ShowAct;
}

export interface TransportSnapshot {
  act: ShowAct;
  playing: boolean;
  paused: boolean;
  elapsed: number;
  revealed: boolean;
  splitProgress: number;
  enterCount: number;
  activeCaption: CaptionCue | null;
}

export interface VoiceEvaluation {
  id: string;
  /** An actor, or the name of a sound when kind is "sound". */
  actor: string;
  text?: string;
  /** A listener's judgement, 1 to 5. */
  rating?: number | null;
  kind: string;
  model: string;
  speaker: string;
  language: string;
  trial: number;
  latencyMs: number | null;
  durationSec: number | null;
  reviewStatus: "pending" | "approved" | "rejected" | "failed";
  error: string | null;
  notes: string;
}

export interface LabTrial {
  id: string;
  takeId: string;
  target: ActorId;
  choices: ActorId[];
  processing: "raw" | "processed";
  guess?: ActorId;
  correct?: boolean;
  timestamp: number;
}
