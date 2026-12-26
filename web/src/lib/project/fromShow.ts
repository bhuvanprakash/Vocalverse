import { vocalEngine } from "@/lib/audio/engine";
import { PLATFORM_ZERO, transport, useShowStore } from "@/lib/store/show";
import { takeText } from "@/lib/audio/liveCast";
import { introPan } from "@/lib/audio/beats";
import type { ActorId } from "@/lib/types";
import { addAsset } from "./assets";
import { stationPerformer } from "./cast";
import { voicedRange } from "@/lib/audio/graph";
import { blankProject, newClip, projectEnd, type Asset, type Clip, type Project } from "./schema";
import { guessSeconds } from "./scene";
import { createProject } from "./store";

/** Turns the whole of Platform Zero, with the user's mix and the voices already generated, into an editable project. */
export async function saveShowAsProject(): Promise<string> {
  const show = useShowStore.getState();
  const assets: Record<string, Asset> = {};
  const stored = new Map<string, { asset: Asset; voiced: ReturnType<typeof voicedRange> }>();
  const store = async (key: string | undefined, text: string) => {
    if (!key) return null;
    const done = stored.get(key);
    if (done) return done;
    const blob = vocalEngine.sourceOf(key);
    if (!blob) return null;
    const got = await addAsset(blob, { text, speaker: "Platform Zero cast", model: show.mode, language: "hi-IN", latencyMs: null, source: "bulbul" });
    assets[got.asset.id] = got.asset;
    stored.set(key, got);
    return got;
  };

  const clips: Clip[] = [];
  for (const cue of transport.getCues()) {
    const strike = cue.act === "strike" ? PLATFORM_ZERO.strike[Number(cue.id.split("-")[1])] : null;
    const text = strike ? strike.speak ?? strike.text : takeText(cue.actor);
    const got = await store(strike ? cue.id : vocalEngine.takeFor(cue.actor), text);
    const intro = strike ? null : PLATFORM_ZERO.intro[Number(cue.id.split("-")[1])];
    const loop = intro?.action === "loop";
    clips.push(
      newClip(cue.actor, {
        kind: strike && !(cue.actor === "train" && clips.every((c) => c.kind === "foley")) ? "dialogue" : "foley", text, loop, start: cue.at, assetId: got?.asset.id ?? null,
        offset: loop ? 0 : got?.voiced.start ?? 0,
        duration: loop ? transport.hushAt - cue.at : got ? got.voiced.end - got.voiced.start : guessSeconds(text),
        moveToX: intro && (intro.action === "passLeft" || intro.action === "approach") ? introPan(cue.actor, cue.at + 4, 0) * 7 : null,
      })
    );
  }
  const performers = show.actors.map((a) => {
    const walks = a.id === "train" ? 7 : a.id === "steps" ? -7 : null;
    return { ...stationPerformer(a.id as ActorId), gain: a.gain, rate: a.rate, density: a.density, mute: a.mute, solo: a.solo, x: walks ?? Math.round(a.pan * 50) / 10 };
  });
  const project: Project = {
    ...blankProject("My Platform Zero"), environment: "station", brief: "The railway station where every sound is an actor.", genre: show.genre, lighting: show.lighting, performers, clips, assets,
  };
  project.markers = [{ id: "breakdown", at: transport.getCues().find((c) => c.act === "strike")?.at ?? 15, label: "The breakdown" }];
  if (!projectEnd(project)) throw new Error("There is nothing to save yet.");
  return createProject(project);
}
