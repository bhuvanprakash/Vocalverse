import { laneOf } from "./automation.ts";
import { projectEnd, type Clip, type Performer, type Project } from "./schema.ts";

/** What stands between a voice in front of a microphone and the sound of rain. Each one can be taken away. */
export const STEPS = ["layering", "speed", "treatment", "reverb", "space"] as const;
export type Step = (typeof STEPS)[number];
export const STEP_NAME: Record<Step, string> = { layering: "Layering", speed: "Speed", treatment: "Filtering", reverb: "Reverb", space: "Place on stage" };
const TREATMENT = { radio: "Band-passed between 450 Hz and 2.8 kHz, like a station loudspeaker", dark: "Low-passed at 1.4 kHz, as if behind a wall", robot: "Ring-modulated at 62 Hz, mixed with 35% of the plain voice" } as const;
const metres = (n: number) => `${Math.abs(n).toFixed(1)} m`;

/** The steps really applied to this clip, with their real numbers. A step that does nothing is not listed. */
export function stepsOf(p: Project, clipId: string): { step: Step; what: string }[] {
  const c = p.clips.find((k) => k.id === clipId), a = p.performers.find((k) => k.id === c?.performerId);
  if (!c || !a) return [];
  const lane = (param: Parameters<typeof laneOf>[2]) => laneOf(p, a.id, param)?.points;
  const out: { step: Step; what: string }[] = [];
  const thick = lane("density"), layers = thick ? Math.ceil(Math.max(...thick.map((q) => q.v))) : Math.round(a.density);
  if (c.loop && layers > 1) out.push({ step: "layering", what: `${layers} copies of the same recording, each starting 37% further into the loop and each up to ${3 * (layers - 1)}% faster or slower, spread across the stage` });
  else if (c.loop && a.density < 1) out.push({ step: "layering", what: `Thinned out: ${Math.round((1 / a.density - 1) * 100)}% more silence between repeats` });
  const rate = c.rate * a.rate;
  if (lane("rate")) out.push({ step: "speed", what: "Speed rides a curve, and pitch goes with it" });
  else if (Math.abs(rate - 1) > 0.005) out.push({ step: "speed", what: `Played at ${rate.toFixed(2)}×, so the pitch goes ${rate > 1 ? "up" : "down"} with it` });
  if (a.effect !== "none" && a.effect !== "hall") out.push({ step: "treatment", what: TREATMENT[a.effect] });
  else if (lane("filter")) out.push({ step: "treatment", what: "A low-pass filter follows a curve" });
  if (a.effect === "hall") out.push({ step: "reverb", what: "Echoes at 67, 113 and 179 ms, mixed in at 32%" });
  else if (lane("reverb")) out.push({ step: "reverb", what: "Reverb follows a curve" });
  const x = a.x - p.listener.x, away = p.listener.z - a.z;
  if (c.moveToX !== null || lane("pan") || lane("distance")) out.push({ step: "space", what: "Moves across the stage, in binaural 3D around the listener" });
  else if (Math.abs(x) > 0.1 || away > 3) out.push({ step: "space", what: `${Math.abs(x) < 0.1 ? "Straight ahead" : `${metres(x)} to the ${x < 0 ? "left" : "right"}`} and ${metres(away)} ${away < 0 ? "behind you" : "in front"}, in binaural 3D` });
  return out;
}

/** The same project with some of one clip's steps taken away. Every other performer stays exactly as they are. */
export function without(p: Project, clipId: string, off: ReadonlySet<Step>): Project {
  const clip = p.clips.find((k) => k.id === clipId);
  if (!clip || !off.size) return p;
  const drop = new Set<string>([...(off.has("layering") ? ["density"] : []), ...(off.has("speed") ? ["rate"] : []), ...(off.has("treatment") ? ["filter"] : []), ...(off.has("reverb") ? ["reverb"] : []), ...(off.has("space") ? ["pan", "distance"] : [])]);
  const plain = (a: Performer): Performer => ({
    ...a, ...(off.has("layering") ? { density: 1 } : {}), ...(off.has("speed") ? { rate: 1 } : {}), ...(off.has("space") ? { x: p.listener.x, z: p.listener.z - 3 } : {}),
    effect: off.has(a.effect === "hall" ? "reverb" : "treatment") ? "none" : a.effect,
  });
  const rate = clip.rate * (p.performers.find((a) => a.id === clip.performerId)?.rate ?? 1);
  const bare = (c: Clip): Clip => ({ ...c, ...(off.has("speed") ? { rate: 1, duration: c.loop ? c.duration : c.duration * rate } : {}), ...(off.has("space") ? { moveToX: null } : {}) });
  return {
    ...p, performers: p.performers.map((a) => (a.id === clip.performerId ? plain(a) : a)), clips: p.clips.map((c) => (c.id === clipId ? bare(c) : c)),
    automation: p.automation.filter((l) => l.performerId !== clip.performerId || !drop.has(l.param)),
  };
}
/** This clip by itself, still treated and placed. Nobody speaks over it, so nothing is ducked. */
export const alone = (p: Project, clipId: string): Project => {
  const c = p.clips.find((k) => k.id === clipId);
  return { ...p, clips: c ? [{ ...c, fadeIn: Math.min(c.fadeIn, 0.05) }] : [], performers: p.performers.map((a) => (a.id === c?.performerId ? { ...a, mute: false, solo: false } : a)), events: [], setChanges: [], loop: null };
};
/** At most eight seconds from where it starts: enough to hear, quick to make. */
export const windowOf = (p: Project, clipId: string) => {
  const c = p.clips.find((k) => k.id === clipId);
  return { from: c?.start ?? 0, to: Math.min(projectEnd(p), (c?.start ?? 0) + Math.min(8, c?.duration ?? 0)) };
};
