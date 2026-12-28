import type { SubjectId } from "../audio/subjects.ts";
import { seededShuffle } from "./results.ts";

/** One sound, heard blind. `made` is hidden until it has been answered. */
export interface EngineTrial { id: string; target: SubjectId; choices: SubjectId[]; made: "voice" | "engine"; guess?: SubjectId; real?: number }

/** Every sound once, half as plain voices and half as what the engine made of them, in an order nobody can guess. */
export function dealEngine(ids: readonly SubjectId[], seed: number): EngineTrial[] {
  const half = new Set(seededShuffle([...ids], seed + 101).slice(0, Math.floor(ids.length / 2)));
  return seededShuffle([...ids], seed).map((target, i) => ({
    id: `${seed.toString(36)}-${i}`, target, made: half.has(target) ? "voice" : "engine",
    choices: seededShuffle([target, ...seededShuffle(ids.filter((k) => k !== target), seed + i * 31 + 7).slice(0, 3)], seed + i * 13),
  }));
}

export interface EngineScore { answered: number; correct: number; real: number | null }
export function scoreEngine(trials: readonly EngineTrial[]): Record<EngineTrial["made"], EngineScore> {
  const of = (made: EngineTrial["made"]): EngineScore => {
    const done = trials.filter((t) => t.made === made && t.guess && t.real);
    return { answered: done.length, correct: done.filter((t) => t.guess === t.target).length, real: done.length ? done.reduce((n, t) => n + t.real!, 0) / done.length : null };
  };
  return { voice: of("voice"), engine: of("engine") };
}

/** Keeps only whole answers, so a damaged file cannot spoil the numbers. */
export function readTrials(raw: unknown, ids: readonly SubjectId[]): EngineTrial[] {
  const known = (v: unknown): v is SubjectId => ids.includes(v as SubjectId);
  return (Array.isArray(raw) ? (raw as EngineTrial[]) : []).filter((t) => t && typeof t.id === "string" && known(t.target) && known(t.guess) && (t.made === "voice" || t.made === "engine") && Number.isInteger(t.real) && t.real! >= 1 && t.real! <= 5);
}
