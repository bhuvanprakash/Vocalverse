import { makePerformer } from "../project/cast.ts";
import { blankProject, newClip, type Project } from "../project/schema.ts";
import type { Experiment } from "./experiments.ts";

/** One recording from the Lab, treated the way a scene treats a background: three layers, a hall, off to one side. */
export function asBackground(e: Experiment): { project: Project; clipId: string } {
  const a = makePerformer({ name: "the background", x: -3, z: -4, density: 3, effect: "hall" });
  const clip = newClip(a.id, { kind: "foley", loop: true, text: e.text, assetId: e.id, duration: 8, fadeIn: 0.05, fadeOut: 0.5 });
  const asset = { id: e.id, text: e.text, speaker: e.speaker, model: e.model, language: e.language, duration: e.seconds ?? 0, latencyMs: e.latencyMs, source: "bulbul" as const, createdAt: e.at, settings: null, requestId: null };
  return { clipId: clip.id, project: { ...blankProject("Lab"), performers: [a], clips: [clip], assets: { [e.id]: asset } } };
}
