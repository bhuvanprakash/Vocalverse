import { z } from "zod";
import { ACTOR_IDS, GENRES } from "@/lib/types";
import { ALLOWED_ROLES } from "@/lib/director/plan";

export const DirectRequestSchema = z
  .object({
    command: z.string().trim().min(1).max(320),
    revision: z.number().int().min(0).max(100000),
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

export const SpeechRequestSchema = z
  .object({
    text: z.string().trim().min(1).max(240),
    actor: z.enum(ACTOR_IDS),
    language: z.string().min(2).max(10).optional(),
  })
  .strict();
