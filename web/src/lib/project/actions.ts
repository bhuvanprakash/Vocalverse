import { z } from "zod";
import { ACTOR_IDS, GENRES, type Genre } from "../types.ts";
import { GENRE_LIGHTING } from "../director/plan.ts";
import { pace, patchPerformer, removePerformer } from "./edit.ts";
import { PLACES, dress, setOf } from "./world.ts";
import { approach, cutScene, environmental, fade, find, fitLength, insertSilence, passBehind, repeat, setPause, shift, trimEnd, Unclear, type Pointer } from "./timeline.ts";
import { hasCycle } from "./events.ts";
import { guessSeconds } from "./guess.ts";
import { planShots } from "./shots.ts";
import { sceneOf } from "./variations.ts";
import { LIMIT,
  clamp, EFFECTS, EMOTIONS, FILM_LOOKS, ROOM_IDS, SHOTS, LIGHTINGS, MAX_SECONDS, newClip, newId, projectEnd, X, Z,
  type Clip, type Effect, type Emotion, type EventAction, type Performer, type Project, type SceneEvent, type Trigger,
} from "./schema.ts";
import { makePerformer } from "./cast.ts";

const target = z.string().min(1).max(64);
const LANGS = ["en-IN", "hi-IN", "bn-IN", "gu-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN"] as const;
const x = z.number().min(X.min).max(X.max);
const at = z.number().min(0).max(MAX_SECONDS);
const line = z.string().trim().min(1).max(400);
const a = <T extends string, S extends z.ZodRawShape>(type: T, shape: S) => z.object({ type: z.literal(type), ...shape }).strict();

const seconds = z.number().min(0.05).max(120);
const clip = z
  .object({
    who: target.nullable().default(null),
    kind: z.enum(["dialogue", "foley", "any"]).default("any"),
    pick: z.union([z.enum(["selected", "first", "last", "previous", "next", "all", "after"]), z.number().int().min(0).max(199)]),
  })
  .strict();
const reaction = z.discriminatedUnion("do", [
  z.object({ do: z.literal("stop"), target, fade: z.number().min(0).max(10).default(0.4) }).strict(),
  z.object({ do: z.literal("volume"), target, value: z.number().min(0).max(1.5), over: z.number().min(0).max(30).default(1) }).strict(),
  z.object({ do: z.literal("density"), target, value: z.number().min(0.25).max(4), over: z.number().min(0).max(30).default(1) }).strict(),
  z.object({ do: z.literal("move"), target, x, over: z.number().min(0.1).max(30).default(2) }).strict(),
  z.object({ do: z.literal("say"), target, text: line, kind: z.enum(["dialogue", "foley"]).default("dialogue"), emotion: z.enum(EMOTIONS).nullable().default(null) }).strict(),
]);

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
  a("replace_dialogue", { target, text: line, index: z.number().int().min(0).max(199).optional() }),
  a("generate_vocalization", { target, text: line, at: at.optional(), loop: z.boolean().default(false) }),
  a("mute_character", { target, value: z.boolean().default(true) }),
  a("solo_character", { target, value: z.boolean().default(true) }),
  a("schedule_action", { target, action: z.enum(["start", "stop"]), at }),
  a("change_lighting", { lighting: z.enum(LIGHTINGS) }),
  a("change_environment", { environment: z.enum(["station", "street", "theatre"]) }),
  a("build_world", { place: z.enum(PLACES) }),
  a("restore_scene", {}),
  a("set_shot", { clip, shot: z.enum(SHOTS) }),
  a("plan_camera", {}),
  a("set_picture", { look: z.enum(FILM_LOOKS) }),
  a("set_sound", { room: z.enum(ROOM_IDS) }),
  a("shift_clip", { clip, seconds: z.number().min(-120).max(120) }),
  a("fade_clip", { clip, side: z.enum(["in", "out"]), seconds }),
  a("repeat_clip", { clip, times: z.number().int().min(2).max(12) }),
  a("remove_clip", { clip }),
  a("trim_clip", { clip, seconds }),
  a("say_instead", { clip, text: line }),
  a("set_delivery", { clip, emotion: z.enum(EMOTIONS) }),
  a("insert_silence", { at: z.union([at, z.literal("playhead")]), seconds }),
  a("set_pause", { which: z.enum(["longest", "after_selected"]), seconds: z.number().min(0).max(30) }),
  a("cut_ending", { seconds }),
  a("fit_length", { seconds: z.number().min(1).max(MAX_SECONDS) }),
  a("remove_environment", {}),
  a("approach", { target, side: z.enum(["left", "right"]) }),
  a("pass_behind", { target }),
  a("add_event", {
    name: z.string().trim().min(1).max(80),
    when: z.enum(["time", "starts", "ends", "arrives", "moves", "speaks", "after_event", "user"]),
    who: target.nullable().default(null), at: at.nullable().default(null), event: z.string().max(80).nullable().default(null),
    then: z.array(reaction).min(1).max(8),
  }),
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
/** A direction to the whole performer covers the lines that had a delivery of their own. */
const allLines = (p: Project, id: string): Project => ({ ...p, clips: p.clips.map((c) => (c.performerId === id && c.emotion ? { ...c, emotion: null, stale: Boolean(c.assetId) } : c)) });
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
    next = allLines(next, perf.id);
  });
  return pace(next, look.gap);
}

/**
 * Applies a whole direction or nothing. `original` is the scene as it was first created, for "restore".
 * Performers and audio that the direction does not mention are returned untouched.
 */
export function applyActions(project: Project, direction: Pick<Direction, "actions" | "baseRevision">, original?: Project, pointer: Pointer = { clipId: null, playhead: 0 }): Project {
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
  const say = (perf: Performer, text: string, kind: "dialogue" | "foley", when?: number, loop = false, emotion: Emotion | null = null): Clip => {
    const end = projectEnd(p);
    const start = when ?? (loop ? 0 : end + 0.3);
    const made = newClip(perf.id, { text, kind, loop, start, emotion, duration: loop ? Math.max(4, end - start) : guessSeconds(text) });
    p = { ...p, clips: [...p.clips, made] };
    return made;
  };
  const those = (ref: z.infer<typeof clip>) => find(p, ref, pointer, resolve);

  /** What to wait for when something should happen after all of somebody's lines. */
  const spoke = new Map<string, string>();
  const addEvent = (act: Extract<Action, { type: "add_event" }>) => {
    if (act.when === "speaks") {
      // Make room for every line, and give it back afterwards.
      if (!act.who) throw new Unclear("Who should be speaking?");
      const who = resolve(act.who)[0];
      const own = p.clips.filter((c) => c.performerId === who.id && !c.loop).sort((l, r) => l.start - r.start);
      const spoken = own.filter((c) => c.kind === "dialogue");
      const lines = spoken.length ? spoken : own;
      if (!lines.length) throw new Unclear(`${who.name} has no lines yet.`);
      const back = act.then.flatMap((t) => (t.do === "volume" ? [{ ...t, value: 1 }] : []));
      if (back.length < act.then.length) throw new Unclear(`Only volume can follow ${who.name}'s lines. For anything else, say when it should happen.`);
      lines.forEach((c, i) => {
        const name = `${act.name} ${i + 1}`.slice(0, 74);
        addEvent({ ...act, name, when: "starts", at: c.start || null });
        addEvent({ ...act, name: `${name} over`, when: "ends", at: c.start + c.duration, then: back });
      });
      spoke.set(act.name.toLowerCase(), p.events[p.events.length - 1].id);
      return;
    }
    let trigger: Trigger;
    if (act.when === "user") trigger = { on: "user" };
    else if (act.when === "time") trigger = { on: "time", at: act.at ?? pointer.playhead };
    else if (act.when === "after_event") {
      const wanted = act.event?.toLowerCase() ?? "";
      const prior = p.events.find((e) => e.id === spoke.get(wanted) || e.name.toLowerCase() === wanted);
      if (!prior) throw new Unclear(`There is no event called “${act.event ?? ""}”.`);
      trigger = { on: "event", eventId: prior.id };
    } else {
      if (!act.who) throw new Unclear("Whose entrance should this wait for?");
      const who = resolve(act.who)[0];
      const own = p.clips.filter((c) => c.performerId === who.id).sort((l, r) => l.start - r.start);
      const walk = own.find((c) => c.moveToX !== null);
      if (!own.length) throw new Unclear(`${who.name} has nothing on the timeline to wait for.`);
      if (act.when === "moves") trigger = { on: "moves", performerId: who.id };
      else if (act.when === "arrives" && walk) trigger = { on: "region", performerId: who.id, from: clamp(walk.moveToX! - 0.6, X.min, X.max), to: clamp(walk.moveToX! + 0.6, X.min, X.max) };
      else {
        // A time says which of their lines is meant.
        const ends = act.when === "ends";
        const off = (c: Clip) => Math.abs((ends ? c.start + c.duration : c.start) - act.at!);
        const line = act.when !== "arrives" && act.at ? own.reduce((l, r) => (off(r) < off(l) ? r : l)) : ends ? own[own.length - 1] : own[0];
        trigger = { on: ends ? "clip_end" : "clip_start", clipId: line.id };
      }
    }
    // Spoken reactions happen one after another, so each later one waits for the one before it.
    const steps: EventAction[][] = [[]];
    for (const r of act.then) {
      const last = steps[steps.length - 1];
      if (r.do === "say") {
        const made = say(resolve(r.target)[0], r.text, r.kind, undefined, false, r.emotion);
        const cue: EventAction = { do: "play", clipId: made.id };
        if (last.some((k) => k.do === "play")) steps.push([cue]);
        else last.push(cue);
      } else for (const c of resolve(r.target)) {
        last.push(r.do === "stop" ? { do: "stop", performerId: c.id, fade: r.fade } : r.do === "volume" || r.do === "density" ? { do: r.do, performerId: c.id, value: r.value, over: r.over } : { do: "move", performerId: c.id, x: r.x, over: r.over });
      }
    }
    const made: SceneEvent[] = [];
    steps.forEach((doing, i) => made.push({
      id: newId("event"), name: (i ? `${act.name}, part ${i + 1}` : act.name).slice(0, 80), enabled: true, delay: i ? 0.3 : 0,
      trigger: i ? { on: "event", eventId: made[i - 1].id } : trigger, actions: doing.slice(0, 12),
    }));
    if (p.events.length + made.length > LIMIT.events) throw new Unclear(`A scene can hold ${LIMIT.events} events, and this would need more. Remove some first, or use a volume curve.`);
    p = { ...p, events: [...p.events, ...made] };
    if (hasCycle(p)) throw new Error("That event would end up waiting for itself.");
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
      case "set_emotion": each(act.target, () => ({ emotion: act.emotion, ...(act.emotion === "cheerful" ? { effect: "none" as const } : {}) })); for (const c of resolve(act.target)) p = allLines(p, c.id); break;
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
        // The index counts everything they perform, sounds too, exactly as the model was shown it.
        const clip = act.index === undefined ? own.find((k) => k.kind === "dialogue") ?? own[0] : own[act.index];
        if (!clip) throw new Error(`${c.name} has no line ${(act.index ?? 0) + 1} to replace.`);
        p = { ...p, clips: p.clips.map((k) => (k.id === clip.id ? (k.text === act.text ? k : { ...k, text: act.text, original: null, stale: Boolean(k.assetId) }) : k)) };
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
      case "change_environment": p = { ...p, environment: act.environment, world: null, setChanges: [] }; break;
      case "build_world": p = { ...p, ...dress(setOf(act.place), [p.name, p.brief, ...p.performers.map((a) => a.object)].join("\n")), setChanges: [] }; break;
      case "restore_scene":
        if (!original) throw new Error("There is no earlier version of this scene to restore.");
        // The scene goes back; takes, other versions and recordings stay.
        p = { ...p, ...sceneOf(original), assets: { ...original.assets, ...p.assets } };
        break;
      case "shift_clip": p = shift(p, those(act.clip), act.seconds); break;
      case "fade_clip": p = fade(p, those(act.clip), act.side, act.seconds); break;
      case "repeat_clip": p = repeat(p, those(act.clip)[0], act.times); break;
      case "trim_clip": p = trimEnd(p, those(act.clip), act.seconds); break;
      case "remove_clip": {
        const gone = new Set(those(act.clip).map((c) => c.id));
        p = { ...p, clips: p.clips.filter((c) => !gone.has(c.id)) };
        break;
      }
      case "say_instead": {
        const hit = those(act.clip)[0];
        p = { ...p, clips: p.clips.map((c) => (c.id === hit.id ? { ...c, text: act.text, original: null, stale: Boolean(c.assetId) } : c)) };
        break;
      }
      case "set_delivery": {
        const ids = new Set(those(act.clip).map((c) => c.id));
        p = { ...p, clips: p.clips.map((c) => (ids.has(c.id) ? { ...c, emotion: act.emotion, stale: Boolean(c.assetId) } : c)) };
        break;
      }
      case "insert_silence": p = insertSilence(p, act.at === "playhead" ? pointer.playhead : act.at, act.seconds); break;
      case "set_pause": p = setPause(p, act.which, act.seconds, pointer); break;
      case "cut_ending": {
        const end = projectEnd(p);
        if (act.seconds >= end - 0.5) throw new Unclear("That would remove the whole scene.");
        p = cutScene(p, end - act.seconds);
        break;
      }
      case "fit_length": p = fitLength(p, act.seconds); break;
      case "remove_environment": {
        const gone = new Set(environmental(p).map((c) => c.id));
        if (!gone.size) throw new Unclear("There are no environmental sounds to remove.");
        p = { ...p, clips: p.clips.filter((c) => !gone.has(c.id)) };
        break;
      }
      case "approach":
      case "pass_behind": {
        const c = resolve(act.target)[0];
        const own = p.clips.filter((k) => k.performerId === c.id);
        if (!own.length) throw new Unclear(`${c.name} makes no sound yet, so there is nothing to hear moving.`);
        p = act.type === "approach" ? approach(p, c, own, act.side) : passBehind(p, c, own);
        break;
      }
      case "set_shot": {
        const ids = new Set(those(act.clip).filter((c) => !c.loop).map((c) => c.id));
        if (!ids.size) throw new Unclear("A background sound has no moment of its own for the camera to go to.");
        p = { ...p, clips: p.clips.map((c) => (ids.has(c.id) ? { ...c, shot: act.shot } : c)) };
        break;
      }
      case "plan_camera": p = planShots(p); break;
      case "set_picture": p = { ...p, picture: { ...p.picture, look: act.look, strength: 1 } }; break;
      case "set_sound": p = { ...p, sound: { ...p.sound, room: act.room } }; break;
      case "add_event": addEvent(act); break;
    }
  }
  return { ...p, revision: project.revision + 1 };
}
