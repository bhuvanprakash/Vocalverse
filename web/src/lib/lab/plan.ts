import type { Experiment } from "./experiments.ts";

export type Job = Pick<Experiment, "category" | "text" | "model" | "speaker" | "language" | "settings"> & { item?: string };
export type Planned = Job & { trial: number; id?: string };

const keyOf = (e: Job) => JSON.stringify([e.text, e.speaker, e.model, e.language, e.settings.pitch, e.settings.pace, e.settings.loudness, e.settings.temperature]);

/** What a batch would really send. With `reuse`, finished recordings of the same request count towards the total. */
export function planJobs(jobs: readonly Job[], done: readonly Experiment[], trials = 1, reuse = false): { run: Planned[]; reused: Experiment[] } {
  const run: Planned[] = [];
  const reused: Experiment[] = [];
  const next = new Map<string, number>();
  const unique = new Map(jobs.map((j) => [keyOf(j) + (j.item ?? j.category), j]));
  for (const job of unique.values()) {
    const key = keyOf(job);
    const same = done.filter((e) => keyOf(e) === key);
    const ready = reuse ? same.filter((e) => e.ok).slice(0, trials) : [];
    reused.push(...ready);
    let trial = next.get(key) ?? Math.max(0, ...same.map((e) => e.trial));
    for (let i = ready.length; i < trials; i += 1) run.push({ ...job, trial: (trial += 1) });
    next.set(key, trial);
  }
  return { run, reused };
}

/** The same requests again, in the same rows. */
export const retryJobs = (list: readonly Experiment[]): Planned[] =>
  list.filter((e) => !e.ok).map(({ id, category, text, model, speaker, language, settings, trial, item }) => ({ id, category, text, model, speaker, language, settings, trial, item }));

/** Other attempts at exactly this request. */
export const attemptsOf = (e: Experiment, list: readonly Experiment[]) => list.filter((k) => k.id !== e.id && k.ok && keyOf(k) === keyOf(e));
