import { z } from "zod";
import { ACTOR_IDS, GENRES } from "../types.ts";
import { GENRE_LIGHTING } from "../director/plan.ts";
import { clamp, blankProject, EMOTIONS, ENVIRONMENTS, newClip, X, Z, type Project } from "./schema.ts";
import { detectLanguage, makePerformer } from "./cast.ts";
import { guessSeconds } from "./guess.ts";
import { dress, guessSet, imagine, mentionsStation, WorldDraftSchema } from "./world.ts";

/** What Sarvam 105B may answer when asked for a scene. */
export const ScenePlanSchema = z.object({
  title: z.string().trim().min(1).max(80),
  /** Three sets have their own scenery. Anywhere else is "built" from `world`. */
  environment: z.enum(ENVIRONMENTS).catch("built"),
  world: WorldDraftSchema.nullish().catch(null),
  genre: z.enum(GENRES).catch("default"),
  performers: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(60),
        object: z.string().trim().max(60).default(""),
        body: z.enum(ACTOR_IDS).nullable().catch(null),
        personality: z.string().trim().max(200).default(""),
        emotion: z.enum(EMOTIONS).catch("neutral"),
        x: z.number().catch(0).transform((n) => clamp(n, X.min, X.max)),
        z: z.number().catch(-2).transform((n) => clamp(n, Z.min, Z.max)),
      })
    )
    .min(1)
    .max(8),
  timeline: z
    .array(
      z.object({
        performer: z.string().trim().min(1).max(60),
        kind: z.enum(["dialogue", "foley"]),
        text: z.string().trim().min(1).max(300),
        loop: z.boolean().default(false),
        pause: z.number().catch(0.4).transform((n) => clamp(n, 0, 4)).default(0.4),
      })
    )
    .min(1)
    .max(24),
});
export type ScenePlan = z.infer<typeof ScenePlanSchema>;

export { guessSeconds };

/** Makes sure a story gets its own place: the railway station is only for stories that happen at one. */
export function settle(plan: ScenePlan, brief: string): ScenePlan {
  if (plan.environment === "station" && !mentionsStation(brief)) plan = { ...plan, environment: "built" };
  if (plan.environment !== "built") return { ...plan, world: null };
  if (plan.world) return plan;
  const words = [brief, plan.title, ...plan.performers.map((p) => `${p.name} ${p.object}`), ...plan.timeline.map((t) => t.text)].join("\n");
  const set = guessSet(brief) ?? guessSet(words);
  return { ...plan, ...(set ? dress(set, words) : imagine(words, plan.title)) };
}

export function planToProject(plan: ScenePlan, brief = ""): Project {
  if (plan.environment === "built" && !plan.world) plan = settle(plan, brief);
  const performers = plan.performers.map((a, i) => makePerformer({ ...a, language: "hi-IN" }, i));
  const find = (name: string) =>
    performers.find((a) => a.name.toLowerCase() === name.toLowerCase()) ?? performers.find((a) => a.object.toLowerCase() === name.toLowerCase());
  let at = 0.5;
  const clips = plan.timeline.flatMap((t) => {
    const who = find(t.performer);
    if (!who) return [];
    if (t.loop) return [newClip(who.id, { kind: "foley", text: t.text, loop: true, start: 0, gain: 0.7, fadeIn: 0.6, fadeOut: 1 })];
    const start = at + t.pause;
    const duration = guessSeconds(t.text);
    at = start + duration;
    return [newClip(who.id, { kind: t.kind, text: t.text, start, duration })];
  });
  for (const c of clips) if (c.loop) c.duration = at + 1;
  for (const a of performers) {
    const line = clips.find((c) => c.performerId === a.id);
    if (line) a.language = detectLanguage(line.text);
  }
  return {
    ...blankProject(plan.title), brief, environment: plan.environment, world: plan.world ?? null, genre: plan.genre, lighting: GENRE_LIGHTING[plan.genre], performers, clips,
    log: brief ? [{ at: new Date().toISOString(), command: brief, summary: `Planned “${plan.title}”`, origin: "sarvam" }] : [],
  };
}

export { TEMPLATES } from "./templates.ts";
