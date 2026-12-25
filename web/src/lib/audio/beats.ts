import type { ActorId, ActorState } from "../types.ts";

/** How often each actor performs once the listener is directing (seconds). `phase` is their first entrance, timed to the reveal in stage/reveal.ts. */
export const BEATS: Record<ActorId, { every: number; phase: number }> = {
  rain: { every: 2.4, phase: 3.4 },
  clock: { every: 3, phase: 0.6 },
  steps: { every: 6, phase: 1.6 },
  wind: { every: 7, phase: 7.6 },
  train: { every: 5, phase: 1.9 },
  chai: { every: 11, phase: 8.6 },
  bell: { every: 13, phase: 9.6 },
  pigeon: { every: 9, phase: 6.4 },
  thunder: { every: 17, phase: 11 },
  announcer: { every: 19, phase: 5 },
};

/** Density packs beats closer, solo repeats at once, and nobody interrupts their own line. */
export function beatInterval(actor: Pick<ActorState, "id" | "density" | "solo">, spokenSec = 0): number {
  if (actor.solo) return Math.max(1, spokenSec + 0.5);
  return Math.max(BEATS[actor.id].every / actor.density, spokenSec + 0.15);
}

export function beatTimes(actor: Pick<ActorState, "id" | "density" | "solo">, windowSec: number): number[] {
  const step = beatInterval(actor);
  const out: number[] = [];
  for (let at = actor.solo ? 0 : BEATS[actor.id].phase; at < windowSec; at += step) out.push(at);
  return out;
}

/** Stage movement: the train crosses right to left, footsteps walk in from the left. */
export function introPan(id: ActorId, elapsed: number, pan: number): number {
  if (id === "train" && elapsed >= 8 && elapsed < 15) return 0.95 - 1.9 * Math.min(1, (elapsed - 8) / 3.5);
  if (id === "steps" && elapsed >= 2 && elapsed < 15) return -0.95 + 0.95 * Math.min(1, (elapsed - 2) / 2);
  return pan;
}
