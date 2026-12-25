import { z } from "zod";
import { ACTOR_IDS, GENRES } from "../types.ts";
import { GENRE_LIGHTING } from "../director/plan.ts";
import { clamp, blankProject, EMOTIONS, ENVIRONMENTS, newClip, X, Z, type Project } from "./schema.ts";
import { detectLanguage, makePerformer } from "./cast.ts";

/** What Sarvam 105B may answer when asked for a scene. */
export const ScenePlanSchema = z.object({
  title: z.string().trim().min(1).max(80),
  /** Only three sets exist. Anywhere else is played symbolically in the theatre. */
  environment: z.enum(ENVIRONMENTS).catch("theatre"),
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

/** Rough spoken length until the real clip arrives. */
export const guessSeconds = (text: string) => Math.max(1, Math.round((text.length / 13) * 10) / 10);

export function planToProject(plan: ScenePlan, brief = ""): Project {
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
    ...blankProject(plan.title), brief, environment: plan.environment, genre: plan.genre, lighting: GENRE_LIGHTING[plan.genre], performers, clips,
    log: brief ? [{ at: new Date().toISOString(), command: brief, summary: `Planned “${plan.title}”`, origin: "sarvam" }] : [],
  };
}

export { TEMPLATES } from "./templates.ts";
