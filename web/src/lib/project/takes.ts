import { clamp, LIMIT, MAX_SECONDS, newId, projectEnd, type Asset, type Clip, type Emotion, type Project, type Take } from "./schema.ts";

export const familyOf = (c: Clip) => c.performanceId ?? c.id;
const speed = (p: Project, c: Clip, rate = c.rate) => rate * (p.performers.find((a) => a.id === c.performerId)?.rate ?? 1);
const emotionOf = (p: Project, c: Clip): Emotion => c.emotion ?? p.performers.find((a) => a.id === c.performerId)?.emotion ?? "neutral";

function makeTake(c: Clip, asset: Asset, o: { from: number; duration: number; direction: Emotion; parent: string | null; provenance: Take["provenance"] }): Take {
  return {
    id: newId("take"), characterId: c.performerId, performanceId: familyOf(c), parentTakeId: o.parent, assetId: asset.id, script: asset.source === "import" ? c.text : asset.text.slice(0, LIMIT.text),
    direction: o.direction, model: asset.model, speaker: asset.speaker, language: asset.language, from: o.from, duration: o.duration, createdAt: asset.createdAt,
    generationSettings: asset.settings, provenance: o.provenance, rating: null,
  };
}

/** Recordings kept before takes existed get a history entry the first time it matters. */
export function keepCurrent(p: Project, clipId: string): Project {
  const c = p.clips.find((k) => k.id === clipId);
  const asset = c?.assetId ? p.assets[c.assetId] : undefined;
  if (!c || !asset || p.takes.some((t) => t.performanceId === familyOf(c) && t.assetId === asset.id)) return p;
  const take = makeTake(c, asset, {
    from: c.loop ? 0 : c.offset, duration: c.loop ? asset.duration : Math.min(asset.duration, c.duration * speed(p, c)),
    direction: emotionOf(p, c), parent: null, provenance: asset.source === "import" ? "import" : "bulbul",
  });
  return { ...p, takes: [...p.takes, take] };
}

/** Oldest first. The first one is the original performance. */
export const takesOf = (p: Project, c: Clip): Take[] => p.takes.filter((t) => t.performanceId === familyOf(c));
/** There is no separate "active" flag to fall out of step: the active take is the audio on the timeline. */
export const activeTake = (p: Project, c: Clip): Take | undefined => takesOf(p, c).find((t) => t.assetId === c.assetId);

/** Records a new performance without putting it on the timeline. Existing takes are never touched. */
export function addTake(p: Project, clipId: string, asset: Asset, voiced: { start: number; end: number }, o: { direction: Emotion; cached?: boolean }): { project: Project; take: Take } {
  const kept = keepCurrent(p, clipId);
  const c = kept.clips.find((k) => k.id === clipId);
  if (!c) throw new Error("That line is no longer in the scene.");
  const take = makeTake(c, asset, {
    from: c.loop ? 0 : voiced.start, duration: c.loop ? asset.duration : Math.max(0.05, voiced.end - voiced.start), direction: o.direction,
    parent: activeTake(kept, c)?.id ?? null, provenance: o.cached ? "cached" : "bulbul",
  });
  return { project: { ...kept, assets: { ...kept.assets, [asset.id]: asset }, takes: [...kept.takes, take] }, take };
}

export const TIMINGS = [
  { value: "shift", label: "Take its real length, move what follows" },
  { value: "fit", label: "Take its real length, move nothing" },
  { value: "keep", label: "Stay inside the current slot" },
] as const;
export type Timing = (typeof TIMINGS)[number]["value"];

/** Makes a take the active one. Says in `notes` anything the listener would otherwise have to discover. */
export function acceptTake(p: Project, clipId: string, takeId: string, timing: Timing): { project: Project; notes: string[] } {
  const c = p.clips.find((k) => k.id === clipId);
  const take = p.takes.find((t) => t.id === takeId);
  if (!c || !take || take.performanceId !== familyOf(c) || !p.assets[take.assetId]) throw new Error("That take does not belong to this line.");
  const notes: string[] = [];
  const base = c.baseRate ?? c.rate;
  const performer = p.performers.find((a) => a.id === c.performerId);
  const next: Clip = {
    ...c, assetId: take.assetId, stale: false, text: take.provenance === "import" ? c.text : take.script, original: take.script === c.text ? c.original : null,
    emotion: take.direction === performer?.emotion ? null : take.direction, rate: base, baseRate: null, offset: take.from,
  };
  if (c.loop) return { project: { ...p, clips: p.clips.map((k) => (k.id === c.id ? next : k)) }, notes };

  const real = Math.max(0.05, take.duration / speed(p, c, base));
  next.duration = Math.min(MAX_SECONDS, real);
  if (timing === "keep" && real > c.duration + 0.02) {
    const rate = Math.min(2, base * (real / c.duration));
    next.rate = rate;
    next.baseRate = base;
    next.duration = Math.max(0.05, take.duration / speed(p, c, rate));
    notes.push(`Plays ${(rate / base).toFixed(2)}× faster to stay in its ${c.duration.toFixed(1)} s slot, so the pitch rises.`);
    if (next.duration > c.duration + 0.05) notes.push(`Even at full speed it runs ${(next.duration - c.duration).toFixed(1)} s past the slot. Nothing was cut.`);
  } else if (timing === "keep" && real < c.duration - 0.05) notes.push(`${(c.duration - real).toFixed(1)} s of quiet is left after it.`);

  const oldEnd = c.start + c.duration;
  const delta = next.duration - c.duration;
  const before = projectEnd(p);
  const clips = p.clips.map((k) => {
    if (k.id === c.id) return next;
    if (timing === "shift" && !k.loop && k.start >= oldEnd - 0.01) return { ...k, start: clamp(k.start + delta, 0, MAX_SECONDS) };
    // Background that ran to the end of the scene still does.
    if (timing === "shift" && k.loop && k.start + k.duration >= before - 0.6) return { ...k, duration: Math.max(0.5, k.duration + delta) };
    return k;
  });
  const hit = clips.find((k) => k.id !== c.id && k.kind === "dialogue" && !k.loop && k.start > next.start && k.start < next.start + next.duration - 0.05);
  if (hit && c.kind === "dialogue") notes.push(`Overlaps the next line by ${(next.start + next.duration - hit.start).toFixed(1)} s.`);
  return { project: { ...p, clips }, notes };
}

export const rateTake = (p: Project, takeId: string, rating: number | null): Project => ({ ...p, takes: p.takes.map((t) => (t.id === takeId ? { ...t, rating } : t)) });

/** Gain that brings two recordings to the same average level. Never pushes a peak past full scale. */
export function matchGain(a: { rms: number; peak: number }, b: { rms: number; peak: number }): [number, number] {
  if (a.rms < 1e-5 || b.rms < 1e-5) return [1, 1];
  const target = Math.min(Math.sqrt(a.rms * b.rms), (0.98 * a.rms) / a.peak, (0.98 * b.rms) / b.peak);
  return [target / a.rms, target / b.rms];
}
