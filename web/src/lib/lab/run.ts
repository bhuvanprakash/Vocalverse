import { addAsset, requestSpeech } from "@/lib/project/assets";
import { db } from "@/lib/project/db";
import { newId } from "@/lib/project/schema";
import type { Planned } from "./plan.ts";
import type { Experiment } from "./experiments.ts";

/** One request at a time, so latency measures the service and not our own queue. */
export async function runPlan(jobs: readonly Planned[], signal: AbortSignal, onDone: (done: number) => Promise<void> | void): Promise<string> {
  let failures = 0;
  for (const [i, job] of jobs.entries()) {
    if (signal.aborted) return "";
    const { id: old, ...rest } = job;
    const id = old ?? newId("exp");
    const entry: Experiment = {
      ...rest, id, at: new Date().toISOString(), requestId: null, ok: false, error: null, cached: false, retries: 0, latencyMs: null, seconds: null, rating: null, failure: null, notes: "",
    };
    try {
      const said = await requestSpeech({ text: job.text, language: job.language, model: job.model, voice: { speaker: job.speaker, ...job.settings }, trial: job.trial }, signal);
      const { asset } = await addAsset(said.blob, { text: job.text, speaker: job.speaker, model: said.model || job.model, language: job.language, latencyMs: said.latencyMs, source: "bulbul", settings: said.settings, requestId: said.requestId }, id);
      Object.assign(entry, { ok: true, requestId: said.requestId, cached: said.cached, retries: said.retries, latencyMs: said.latencyMs, seconds: asset.duration });
      failures = 0;
    } catch (err) {
      if (signal.aborted) return "";
      entry.error = err instanceof Error ? err.message : "failed";
      entry.failure = "API failure";
      failures += 1;
    }
    await db.put("experiments", entry);
    await onDone(i + 1);
    // Three in a row is the service or the budget, not the script.
    if (failures === 3) return `Stopped after three failed requests in a row: ${entry.error} ${jobs.length - i - 1} were not sent.`;
  }
  return "";
}
