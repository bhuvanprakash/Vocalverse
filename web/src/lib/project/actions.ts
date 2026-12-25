import { z } from "zod";
import { ACTOR_IDS, GENRES, type Genre } from "../types.ts";
import { GENRE_LIGHTING } from "../director/plan.ts";
import { pace, patchPerformer, removePerformer } from "./edit.ts";
import {
  clamp, EFFECTS, EMOTIONS, ENVIRONMENTS, LIGHTINGS, MAX_SECONDS, newClip, projectEnd, X, Z,
  type Effect, type Emotion, type Performer, type Project,
} from "./schema.ts";
import { makePerformer } from "./cast.ts";

const target = z.string().min(1).max(64);
const LANGS = ["en-IN", "hi-IN", "bn-IN", "gu-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN"] as const;
const x = z.number().min(X.min).max(X.max);
const at = z.number().min(0).max(MAX_SECONDS);
const line = z.string().trim().min(1).max(400);
const a = <T extends string, S extends z.ZodRawShape>(type: T, shape: S) => z.object({ type: z.literal(type), ...shape }).strict();

/** Everything a director (model or offline parser) may do. Anything else is rejected, never executed. */
export const ActionSchema = z.discriminatedUnion("type", [
  a("add_character", {
    name: z.string().min(1).max(60), object: z.string().max(60).default(""), personality: z.string().max(200).default(""),
    body: z.enum(ACTOR_IDS).nullable().default(null), text: line, kind: z.enum(["dialogue", "foley"]).default("dialogue"), at: at.optional(),
  }),
  a("remove_character", { target }),
  a("update_character", { target, name: z.string().min(1).max(60) }),
  a("set_emotion", { target, emotion: z.enum(EMOTIONS) }),
  a("set_personality", { target, personality: z.string().min(1).max(200) }),
  a("set_position", { target, x, z: z.number().min(Z.min).max(Z.max) }),
  a("move_character", { target, fromX: x, toX: x }),
  a("set_volume", { target, value: z.number().min(0).max(1) }),
  a("set_pan", { target, value: z.number().min(-1).max(1) }),
  a("set_playback_rate", { target, value: z.number().min(0.5).max(2) }),
  a("set_density", { target, value: z.number().min(0.25).max(4) }),
  a("set_effect", { target, effect: z.enum(EFFECTS) }),
  a("set_genre", { genre: z.enum(GENRES) }),
  a("set_language", { target, language: z.enum(LANGS) }),
  a("generate_dialogue", { target, text: line, at: at.optional() }),
  a("replace_dialogue", { target, text: line, index: z.number().int().min(0).max(199).default(0) }),
  a("generate_vocalization", { target, text: line, at: at.optional(), loop: z.boolean().default(false) }),
  a("mute_character", { target, value: z.boolean().default(true) }),
  a("solo_character", { target, value: z.boolean().default(true) }),
  a("schedule_action", { target, action: z.enum(["start", "stop"]), at }),
  a("change_lighting", { lighting: z.enum(LIGHTINGS) }),
  a("change_environment", { environment: z.enum(ENVIRONMENTS) }),
  a("restore_scene", {}),
]);
export type Action = z.infer<typeof ActionSchema>;

export const DirectionSchema = z
  .object({ summary: z.string().max(240), baseRevision: z.number().int().min(0), actions: z.array(ActionSchema).min(1).max(40) })
  .strict();
export type Direction = z.infer<typeof DirectionSchema> & { origin: "sarvam" | "offline" };

interface GenreLook {
  emotion: Emotion;
  effect: Effect;
  /** Pause between lines. Negative means people interrupt each other. */
  gap: number;
  /** Multiplies how far away everyone stands. */
  distance: number;
  bedDensity: number;
  bedGain: number;
}
export const GENRE_LOOK: Record<Genre, GenreLook> = {
  default: { emotion: "neutral", effect: "none", gap: 0.4, distance: 1, bedDensity: 1, bedGain: 1 },
  comedy: { emotion: "cheerful", effect: "none", gap: 0.12, distance: 0.8, bedDensity: 1, bedGain: 0.8 },
  horror: { emotion: "whispering", effect: "dark", gap: 1.8, distance: 1.7, bedDensity: 0.6, bedGain: 0.7 },
  drama: { emotion: "dramatic", effect: "hall", gap: 1.1, distance: 1, bedDensity: 1, bedGain: 0.7 },
  scifi: { emotion: "robotic", effect: "robot", gap: 0.5, distance: 1.1, bedDensity: 1.5, bedGain: 1 },
  detective: { emotion: "suspicious", effect: "radio", gap: 1, distance: 1.2, bedDensity: 0.5, bedGain: 0.6 },
  chaos: { emotion: "angry", effect: "none", gap: -0.35, distance: 0.7, bedDensity: 2.5, bedGain: 1 },
};

function setGenre(p: Project, genre: Genre): Project {
  const look = GENRE_LOOK[genre];
  let next: Project = { ...p, genre, lighting: GENRE_LIGHTING[genre] };
  p.performers.forEach((perf, i) => {
    const isBed = p.clips.some((c) => c.performerId === perf.id && c.loop);
    next = patchPerformer(next, perf.id, {
      emotion: look.emotion,
      effect: look.effect,
      z: clamp(-2 * look.distance - (genre === "horror" ? (i % 3) * 1.5 : 0), Z.min, Z.max),
      ...(genre === "horror" || genre === "chaos" ? { x: clamp((i % 2 ? 1 : -1) * (3 + (i % 3) * 1.6), X.min, X.max) } : {}),
      ...(isBed ? { density: look.bedDensity, gain: clamp(perf.gain * look.bedGain, 0.05, 1) } : {}),
    });
  });
  return pace(next, look.gap);
}

/**
 * Applies a whole direction or nothing. `original` is the scene as it was first created, for "restore".
 * Performers and audio that the direction does not mention are returned untouched.
 */
export function applyActions(project: Project, direction: Pick<Direction, "actions" | "baseRevision">, original?: Project): Project {
  if (direction.baseRevision !== project.revision) throw new Error("The scene changed while the director was thinking. Try again.");
  // Genre first, so "scary, but keep the train cheerful" ends with a cheerful train whatever order the model chose.
  const actions = [...direction.actions].sort((l, r) => Number(r.type === "set_genre") - Number(l.type === "set_genre"));
  let p = project;
  const resolve = (name: string): Performer[] => {
    if (name === "all") return p.performers;
    const key = name.toLowerCase();
    const hit = p.performers.filter((c) => c.id === name || c.name.toLowerCase() === key || c.object.toLowerCase() === key || c.body === key);
    if (!hit.length) throw new Error(`There is no "${name}" in this scene.`);
    return hit;
  };
  const each = (name: string, change: (c: Performer) => Partial<Performer>) => {
    for (const c of resolve(name)) p = patchPerformer(p, c.id, change(c));
  };
  const say = (perf: Performer, text: string, kind: "dialogue" | "foley", when?: number, loop = false) => {
    const end = projectEnd(p);
    const start = when ?? (loop ? 0 : end + 0.3);
    p = { ...p, clips: [...p.clips, newClip(perf.id, { text, kind, loop, start, duration: loop ? Math.max(4, end - start) : Math.max(1, text.length / 13) })] };
  };

  for (const act of actions) {
    switch (act.type) {
      case "add_character": {
        const perf = makePerformer({ name: act.name, object: act.object, personality: act.personality, body: act.body }, p.performers.length);
        if (p.performers.length >= 16) throw new Error("A scene can hold 16 performers.");
        p = { ...p, performers: [...p.performers, perf] };
        say(perf, act.text, act.kind, act.at);
        break;
      }
      case "remove_character": for (const c of resolve(act.target)) p = removePerformer(p, c.id); break;
      case "update_character": each(act.target, () => ({ name: act.name })); break;
      case "set_emotion": each(act.target, () => ({ emotion: act.emotion, ...(act.emotion === "cheerful" ? { effect: "none" as const } : {}) })); break;
      case "set_personality": each(act.target, () => ({ personality: act.personality })); break;
      case "set_position": each(act.target, () => ({ x: act.x, z: act.z })); break;
      case "set_pan": each(act.target, () => ({ x: act.value * X.max })); break;
      case "move_character":
        for (const c of resolve(act.target)) {
          p = patchPerformer(p, c.id, { x: act.fromX });
          p = { ...p, clips: p.clips.map((k) => (k.performerId === c.id ? { ...k, moveToX: act.toX } : k)) };
        }
        break;
      case "set_volume": each(act.target, () => ({ gain: act.value, mute: false })); break;
      case "set_playback_rate": each(act.target, () => ({ rate: act.value })); break;
      case "set_density": each(act.target, () => ({ density: act.value })); break;
      case "set_effect": each(act.target, () => ({ effect: act.effect })); break;
      case "set_genre": p = setGenre(p, act.genre); break;
      case "set_language": each(act.target, () => ({ language: act.language })); if (act.target === "all") p = { ...p, language: act.language }; break;
      case "generate_dialogue": say(resolve(act.target)[0], act.text, "dialogue", act.at); break;
      case "generate_vocalization": say(resolve(act.target)[0], act.text, "foley", act.at, act.loop); break;
      case "replace_dialogue": {
        const c = resolve(act.target)[0];
        const own = p.clips.filter((k) => k.performerId === c.id).sort((l, r) => l.start - r.start);
        const clip = own.filter((k) => k.kind === "dialogue")[act.index] ?? own[act.index];
        if (!clip) throw new Error(`${c.name} has no line ${act.index + 1} to replace.`);
        p = { ...p, clips: p.clips.map((k) => (k.id === clip.id ? { ...k, text: act.text, original: null, stale: Boolean(k.assetId) } : k)) };
        break;
      }
      case "mute_character": each(act.target, () => ({ mute: act.value, ...(act.value ? { solo: false } : {}) })); break;
      case "solo_character": each(act.target, () => ({ solo: act.value, ...(act.value ? { mute: false } : {}) })); break;
      case "schedule_action": {
        const ids = new Set(resolve(act.target).map((c) => c.id));
        p = {
          ...p,
          clips: p.clips.flatMap((k) => {
            if (!ids.has(k.performerId)) return [k];
            const end = k.start + k.duration;
            if (act.action === "stop") return k.start >= act.at ? [] : [{ ...k, duration: Math.max(0.05, Math.min(end, act.at) - k.start), fadeOut: Math.max(k.fadeOut, 0.4) }];
            return [{ ...k, start: Math.max(k.start, act.at), duration: k.loop ? Math.max(0.5, end - Math.max(k.start, act.at)) : k.duration }];
          }),
        };
        break;
      }
      case "change_lighting": p = { ...p, lighting: act.lighting }; break;
      case "change_environment": p = { ...p, environment: act.environment }; break;
      case "restore_scene":
        if (!original) throw new Error("There is no earlier version of this scene to restore.");
        p = { ...original, id: p.id, name: p.name, assets: { ...original.assets, ...p.assets }, log: p.log, createdAt: p.createdAt };
        break;
    }
  }
  return { ...p, revision: project.revision + 1 };
}
