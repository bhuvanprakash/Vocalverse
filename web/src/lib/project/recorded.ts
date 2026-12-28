import takes from "@content/takes.json";
import type { TakeEntry } from "../types";
import { addAsset } from "./assets";
import { db } from "./db";
import { lineVoice } from "./cast";
import { attachVoice, settleDialogue } from "./edit";
import { tidy, type Asset, type Project } from "./schema";
import { addTake } from "./takes";

export const SHIFT_TAKES = (takes as { approved: TakeEntry[] }).approved.filter((t) => t.kind === "night");

/** An approved recording, kept in this browser under a fixed name so it is fetched once however often it is used. */
export async function loadTake(id: string): Promise<{ take: TakeEntry; asset: Asset; voiced: { start: number; end: number } }> {
  const take = (takes as { approved: TakeEntry[] }).approved.find((t) => t.id === id);
  if (!take) throw new Error(`There is no recording called ${id}.`);
  const { url, speaker, text } = take, key = `take-${id}`;
  if (!url || !speaker || !text) throw new Error(`The recording called ${id} is incomplete.`);
  let blob = await db.get<Blob>("audio", key).catch(() => undefined);
  if (!blob) {
    const res = await fetch(url);
    if (!res.ok) throw new Error("A recording did not load. Check your connection.");
    blob = await res.blob();
  }
  return { take, ...(await addAsset(blob, { text, speaker, model: take.model ?? "", language: take.language ?? "hi-IN", latencyMs: null, source: "bulbul" }, key)) };
}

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
