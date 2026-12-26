import { z } from "zod";
import { ACTOR_IDS, GENRES } from "@/lib/types";
import { ALLOWED_ROLES } from "@/lib/director/plan";

const SceneBriefSchema = z.object({ things: z.array(z.string().max(60)).max(8), place: z.string().max(40), sky: z.string().max(20), weather: z.array(z.string().max(20)).max(3) }).strict();
export type SceneBrief = z.infer<typeof SceneBriefSchema>;

export const DirectRequestSchema = z
  .object({
    command: z.string().trim().min(1).max(800),
    revision: z.number().int().min(0).max(100000),
    genre: z.enum(GENRES).default("default"),
    mix: z
      .array(
        z
          .object({
            id: z.enum(ACTOR_IDS),
            role: z.enum(ALLOWED_ROLES),
            gain: z.number().min(0).max(1),
            pan: z.number().min(-1).max(1),
            rate: z.number().min(0.5).max(2),
            density: z.number().min(0.2).max(2),
            mute: z.boolean(),
            solo: z.boolean(),
          })
          .strict()
      )
      .max(10)
      .default([]),
    /** What is on the stage already, so "make it bigger" means something. */
    scene: SceneBriefSchema.optional(),
  })
  .strict();

export const DirectorChangeSchema = z
  .object({
    id: z.enum(ACTOR_IDS),
    role: z.enum(ALLOWED_ROLES).optional(),
    gain: z.number().min(0).max(1).optional(),
    pan: z.number().min(-1).max(1).optional(),
    rate: z.number().min(0.5).max(2).optional(),
    density: z.number().min(0.2).max(2).optional(),
    mute: z.boolean().optional(),
    solo: z.boolean().optional(),
    processed: z.boolean().optional(),
  })
  .strict();

export const DirectorPatchSchema = z
  .object({
    revision: z.number().int().min(0),
    genre: z.enum(GENRES),
    summary: z.string().max(180).optional(),
    changes: z.array(DirectorChangeSchema).max(10),
  })
  .strict();

export const LANGUAGES = ["en-IN", "hi-IN", "bn-IN", "gu-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN"] as const;

/** Ranges from Sarvam's text-to-speech reference; values outside them return HTTP 400. */
export const VoiceSettingsSchema = z
  .object({
    speaker: z.string().regex(/^[a-z0-9_]{2,60}$/),
    pitch: z.number().min(-0.5).max(0.5),
    pace: z.number().min(0.5).max(2),
    loudness: z.number().min(0.1).max(2.5),
    temperature: z.number().min(0.01).max(1).optional(),
  })
  .strict();

export const SpeechRequestSchema = z
  .object({
    text: z.string().trim().min(1).max(500),
    language: z.enum(LANGUAGES),
    actor: z.enum(ACTOR_IDS).optional(),
    voice: VoiceSettingsSchema.optional(),
    /** One line said faster or slower than its performer usually speaks. */
    pace: VoiceSettingsSchema.shape.pace.optional(),
    model: z.string().max(60).optional(),
    trial: z.number().int().min(0).max(100).optional(),
  })
  .strict()
  .refine((b) => b.actor || b.voice, "Give an actor or a voice.");
