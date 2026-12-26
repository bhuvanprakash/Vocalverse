import takes from "@content/takes.json";
import type { TakeEntry } from "../types";
import { addAsset } from "./assets";
import { lineVoice } from "./cast";
import { attachVoice, settleDialogue } from "./edit";
import { tidy, type Project } from "./schema";
import { addTake } from "./takes";

export const SHIFT_TAKES = (takes as { approved: TakeEntry[] }).approved.filter((t) => t.kind === "night");

/** Puts approved recordings on the lines they were made for. A line whose words or voice have changed since stays unvoiced. */
export async function withRecordings(project: Project): Promise<Project> {
  let p = project;
  for (const { id: clipId } of project.clips) {
    const clip = p.clips.find((c) => c.id === clipId)!;
    const who = p.performers.find((a) => a.id === clip.performerId)!;
    const take = (takes as { approved: TakeEntry[] }).approved.find((t) => [who.body ?? who.id, who.name].includes(t.actor) && t.text === clip.text);
    if (!take) continue;
    try {
      const res = await fetch(take.url);
      if (!res.ok) continue;
      const { speaker, ...settings } = lineVoice(who, clip);
      if (speaker !== take.speaker) continue;
      const { asset, voiced } = await addAsset(await res.blob(), { text: clip.text, speaker, model: take.model ?? "", language: take.language ?? who.language, latencyMs: null, source: "bulbul", settings });
      p = settleDialogue(attachVoice(addTake(p, clip.id, asset, voiced, { direction: clip.emotion ?? who.emotion, cached: true }).project, clip.id, asset, voiced));
    } catch {
      // The scene still opens; that line just has to be voiced.
    }
  }
  return tidy(p);
}
