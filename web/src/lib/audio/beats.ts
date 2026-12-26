import type { ActorId, ActorState } from "../types.ts";

/** How often each actor wants to speak once the listener is directing (seconds). `phase` is their first entrance: the train, the booth and the pigeon on their beats of the reveal, everybody else after it. */
export const BEATS: Record<ActorId, { every: number; phase: number }> = {
  train: { every: 7, phase: 1.9 },
  announcer: { every: 16, phase: 5 },
  pigeon: { every: 9, phase: 7 },
  rain: { every: 6, phase: 9 },
  chai: { every: 10, phase: 10 },
  wind: { every: 14, phase: 13 },
  thunder: { every: 17, phase: 16 },
  clock: { every: 12, phase: 19 },
  bell: { every: 15, phase: 22 },
  steps: { every: 14, phase: 25 },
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
