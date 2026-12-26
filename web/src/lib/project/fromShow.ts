import { vocalEngine } from "@/lib/audio/engine";
import { PLATFORM_ZERO, transport, useShowStore } from "@/lib/store/show";
import { takeText, textOf } from "@/lib/audio/liveCast";
import takes from "@content/takes.json";
import type { ActorId, TakeEntry } from "@/lib/types";
import { addAsset } from "./assets";
import { makePerformer, stationPerformer } from "./cast";
import { guestKey, lineOf } from "@/lib/audio/guests";
import type { SceneState } from "@/lib/director/scene";
import { worldFor, type World } from "./world";
import { voicedRange } from "@/lib/audio/graph";
import { blankProject, newClip, projectEnd, type Asset, type Clip, type Project } from "./schema";
import { guessSeconds } from "./scene";
import { createProject } from "./store";

type Stored = { asset: Asset; voiced: ReturnType<typeof voicedRange> };
type Keep = (key: string, text: string) => Promise<Stored | null>;
const meta = (text: string) => ({ text, speaker: "Platform Zero cast", model: useShowStore.getState().mode, language: "hi-IN", latencyMs: null, source: "bulbul" as const });

/** The show with the user's mix and the voices already loaded, as a project. `keep` decides where the audio lives. */
async function showAs(keep: Keep, also?: ActorId): Promise<Project> {
  const show = useShowStore.getState();
  const assets: Record<string, Asset> = {};
  const stored = new Map<string, Stored>();
  const store = async (key: string | undefined, text: string) => {
    if (!key) return null;
    const done = stored.get(key);
    if (done) return done;
    const got = await keep(key, text);
    if (!got) return null;
    assets[got.asset.id] = got.asset;
    stored.set(key, got);
    return got;
  };

  const clips: Clip[] = [];
  for (const cue of transport.getCues()) {
    const strike = cue.act === "strike" ? PLATFORM_ZERO.strike[Number(cue.id.split("-")[1])] : null;
    const text = strike ? strike.speak ?? strike.text : takeText(cue.actor);
    const got = await store(strike ? cue.id : vocalEngine.takeFor(cue.actor), text);
    clips.push(newClip(cue.actor, { kind: cue.actor === "pigeon" && !strike ? "foley" : "dialogue", text, start: cue.at, assetId: got?.asset.id ?? null, offset: got?.voiced.start ?? 0, duration: got ? got.voiced.end - got.voiced.start : guessSeconds(text) }));
  }
  // Somebody with no part in the script can still be looked at.
  const spare = also && !clips.some((c) => c.performerId === also) ? vocalEngine.takeFor(also) : undefined;
  if (also && spare) {
    const text = textOf(spare) ?? takeText(also), got = await store(spare, text);
    if (got) clips.push(newClip(also, { kind: "foley", text, start: 0, assetId: got.asset.id, offset: got.voiced.start, duration: got.voiced.end - got.voiced.start }));
  }
  const performers = show.actors.map((a) => ({ ...stationPerformer(a.id as ActorId), gain: a.gain, rate: a.rate, density: a.density, mute: a.mute, solo: a.solo, x: Math.round(a.pan * 50) / 10 }));
  // Whoever the director brought on comes along, with their line and the voice it was said in.
  const guests = show.scene.guests.map((g, i) => makePerformer({ name: g.name, object: g.kind, personality: "A guest at Platform Zero", ...(g.color && { color: g.color }), x: [1.5, -1.5, 3.1, -3.1, 4.6, -4.6, 0, 2.3][i], z: 1.6 }, i));
  let after = clips.reduce((n, c) => Math.max(n, c.start + c.duration), 0) + 0.5;
  for (const [i, g] of show.scene.guests.entries()) {
    const { text } = lineOf(g), got = await store(guestKey(g), text), seconds = got ? got.voiced.end - got.voiced.start : guessSeconds(text);
    clips.push(newClip(guests[i].id, { kind: "dialogue", text, start: after, assetId: got?.asset.id ?? null, offset: got?.voiced.start ?? 0, duration: seconds }));
    after += seconds + 0.4;
  }
  const project: Project = {
    ...blankProject("My Platform Zero"), environment: "station", brief: "The railway station where every sound is an actor.", genre: show.genre, lighting: show.lighting, ...placed(show.scene), performers: [...performers, ...guests], clips, assets,
  };
  project.markers = [{ id: "breakdown", at: transport.getCues().find((c) => c.act === "strike")?.at ?? 15, label: "The breakdown" }];
  return project;
}

/** The studio's own set for wherever the station had been taken. */
const placed = ({ place, sky, weather }: SceneState): Partial<Project> => {
  if (!place) return {};
  const world = worldFor(place === "moon" ? "space" : place), air = weather.filter((w): w is World["air"][number] => w !== "bubbles");
  return { environment: "built", world: { ...world, sky: sky ?? world.sky, air: air.length ? air : world.air } };
};

/** Saves the show in this browser and opens the way into the studio. */
export async function saveShowAsProject(): Promise<string> {
  const project = await showAs(async (key, text) => { const blob = vocalEngine.sourceOf(key); return blob ? addAsset(blob, meta(text)) : null; });
  if (!projectEnd(project)) throw new Error("There is nothing to save yet.");
  return createProject(project);
}

/** One performer of the show, ready for "Reveal the voice". Nothing is stored. */
export async function revealFromShow(actor: string): Promise<{ project: Project; clipId: string } | null> {
  const project = await showAs(async (key, text) => {
    const buf = vocalEngine.bufferOf(key);
    if (!buf) return null;
    const take = (takes as { approved: TakeEntry[] }).approved.find((t) => t.actor === actor && t.text === text);
    return { voiced: voicedRange(buf.getChannelData(0), buf.sampleRate), asset: { ...meta(text), ...(take ? { speaker: take.speaker, model: take.model ?? "", language: take.language ?? "hi-IN" } : {}), id: key, duration: buf.duration, createdAt: "", settings: null, requestId: null } };
  }, actor as ActorId);
  const clip = project.clips.find((c) => c.performerId === actor && c.assetId);
  return clip ? { project, clipId: clip.id } : null;
}
