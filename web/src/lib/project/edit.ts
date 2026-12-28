import { clamp, MAX_SECONDS, newId, projectEnd, type Asset, type Clip, type Performer, type Project } from "./schema.ts";

/** Pure, non-destructive edits: source audio is never touched, only how a clip points at it. */
export const patchClip = (p: Project, id: string, change: Partial<Clip>): Project => ({
  ...p,
  clips: p.clips.map((c) => (c.id === id ? { ...c, ...change } : c)),
});

export function patchPerformer(p: Project, id: string, change: Partial<Performer>): Project {
  const before = p.performers.find((a) => a.id === id);
  if (!before) return p;
  // Speed changes how long the words take, so one-shot clips stretch with it instead of being cut off.
  const stretch = change.rate ? before.rate / change.rate : 1;
  const revoice =
    (change.voice && JSON.stringify(change.voice) !== JSON.stringify(before.voice)) ||
    (change.language && change.language !== before.language);
  // Moved off the table or the branch they were on, so they are on the floor again.
  if ((change.x !== undefined || change.z !== undefined) && change.up === undefined) change = { ...change, up: 0 };
  const moved = Boolean(change.emotion && change.emotion !== before.emotion);
  return {
    ...p,
    performers: p.performers.map((a) => (a.id === id ? { ...a, ...change } : a)),
    clips: p.clips.map((c) =>
      c.performerId !== id
        ? c
        : { ...c, duration: c.loop ? c.duration : Math.max(0.05, c.duration * stretch), stale: c.stale || Boolean((revoice || (moved && !c.emotion)) && c.assetId) }
    ),
  };
}

export function snap(t: number, points: readonly number[], tolerance: number): number {
  let best = t;
  let gap = tolerance;
  for (const p of points) {
    if (Math.abs(p - t) < gap) {
      gap = Math.abs(p - t);
      best = p;
    }
  }
  return Math.max(0, best);
}

export const snapPoints = (p: Project, except?: string): number[] => [
  0,
  ...p.markers.map((m) => m.at),
  ...p.clips.filter((c) => c.id !== except).flatMap((c) => [c.start, c.start + c.duration]),
];

const speed = (p: Project, c: Clip) => c.rate * (p.performers.find((a) => a.id === c.performerId)?.rate ?? 1);

/** Drag an edge. The left edge moves into the source; neither edge can pass the available audio. */
export function trimClip(p: Project, id: string, edge: "start" | "end", to: number): Project {
  const c = p.clips.find((k) => k.id === id);
  if (!c) return p;
  const rate = speed(p, c);
  const source = c.assetId ? p.assets[c.assetId]?.duration ?? Infinity : Infinity;
  const end = c.start + c.duration;
  if (edge === "start") {
    const earliest = c.loop ? 0 : Math.max(0, c.start - c.offset / rate);
    const start = clamp(to, earliest, end - 0.05);
    return patchClip(p, id, { start, duration: end - start, offset: c.loop ? c.offset : Math.max(0, c.offset + (start - c.start) * rate) });
  }
  const longest = c.loop ? MAX_SECONDS - c.start : (source - c.offset) / rate;
  return patchClip(p, id, { duration: clamp(to - c.start, 0.05, Math.max(0.05, longest)) });
}

export function splitClip(p: Project, id: string, at: number): Project {
  const c = p.clips.find((k) => k.id === id);
  if (!c || at <= c.start + 0.05 || at >= c.start + c.duration - 0.05) return p;
  const left = at - c.start;
  const right: Clip = {
    ...c, id: newId("clip"), performanceId: c.performanceId ?? c.id, start: at, duration: c.duration - left, fadeIn: 0.005,
    offset: c.loop ? c.offset : c.offset + left * speed(p, c),
  };
  return { ...p, clips: p.clips.flatMap((k) => (k.id === id ? [{ ...c, duration: left, fadeOut: 0.005 }, right] : [k])) };
}

export function duplicateClip(p: Project, id: string): Project {
  const c = p.clips.find((k) => k.id === id);
  if (!c) return p;
  return { ...p, clips: [...p.clips, { ...c, id: newId("clip"), performanceId: c.performanceId ?? c.id, locked: false, start: Math.min(MAX_SECONDS, c.start + c.duration) }] };
}

export const deleteClip = (p: Project, ...ids: string[]): Project => ({ ...p, clips: p.clips.filter((c) => !ids.includes(c.id)) });

/** Copies a group to right after itself, keeping the timing inside it. */
export function duplicateClips(p: Project, ids: readonly string[]): Project {
  const own = p.clips.filter((c) => ids.includes(c.id));
  if (own.length < 2) return own[0] ? duplicateClip(p, own[0].id) : p;
  const by = Math.max(...own.map((c) => c.start + c.duration)) - Math.min(...own.map((c) => c.start));
  return { ...p, clips: [...p.clips, ...own.map((c) => ({ ...c, id: newId("clip"), performanceId: c.performanceId ?? c.id, locked: false, start: c.start + by }))] };
}

/** Moving a clip to another performer keeps its audio but marks it for re-voicing in the new voice. */
export function moveClip(p: Project, id: string, start: number, performerId?: string): Project {
  const c = p.clips.find((k) => k.id === id);
  if (!c) return p;
  const next = performerId && p.performers.some((a) => a.id === performerId) ? performerId : c.performerId;
  return patchClip(p, id, { start: clamp(start, 0, MAX_SECONDS), performerId: next, stale: c.stale || (next !== c.performerId && Boolean(c.assetId)) });
}

export const removePerformer = (p: Project, id: string): Project => ({
  ...p,
  performers: p.performers.filter((a) => a.id !== id),
  clips: p.clips.filter((c) => c.performerId !== id),
  automation: p.automation.filter((l) => l.performerId !== id),
});

/** Push later lines back so nobody talks over anybody, keeping every pause that was already there. */
export function settleDialogue(p: Project, gap = 0.3): Project {
  const lines = p.clips.filter((c) => c.kind === "dialogue").sort((a, b) => a.start - b.start);
  const starts = new Map<string, number>();
  let free = 0;
  for (const c of lines) {
    const start = Math.max(c.start, free);
    starts.set(c.id, start);
    free = start + c.duration + gap;
  }
  const beds = p.clips.filter((c) => c.loop);
  const before = projectEnd(p);
  const next = { ...p, clips: p.clips.map((c) => (starts.has(c.id) ? { ...c, start: starts.get(c.id)! } : c)) };
  const grew = projectEnd(next) - before;
  // Beds that ran to the end of the scene still do.
  return grew <= 0 ? next : {
    ...next,
    clips: next.clips.map((c) => (beds.some((b) => b.id === c.id) && c.start + c.duration >= before - 0.5 ? { ...c, duration: c.duration + grew } : c)),
  };
}

/** Re-space dialogue with a fixed pause: long for dread, short for farce. */
export function pace(p: Project, gap: number): Project {
  let prevEnd: number | null = null;
  const starts = new Map<string, number>();
  for (const c of p.clips.filter((k) => k.kind === "dialogue").sort((a, b) => a.start - b.start)) {
    const start: number = prevEnd === null ? c.start : Math.max(0, prevEnd + gap);
    starts.set(c.id, start);
    prevEnd = start + c.duration;
  }
  const end = Math.max(prevEnd ?? 0, 0);
  return {
    ...p,
    clips: p.clips.map((c) =>
      starts.has(c.id) ? { ...c, start: starts.get(c.id)! } : c.loop && c.start + c.duration < end ? { ...c, duration: end - c.start } : c
    ),
  };
}

/**
 * Puts finished audio on a clip. The line takes its real length, everything after it moves by the
 * difference so pauses survive, and beds stretch or shrink with the scene.
 */
export function attachVoice(p: Project, clipId: string, asset: Asset, voiced: { start: number; end: number }): Project {
  const c = p.clips.find((k) => k.id === clipId);
  if (!c) return p;
  const assets = { ...p.assets, [asset.id]: asset };
  if (c.loop) return { ...patchClip(p, clipId, { assetId: asset.id, stale: false, offset: 0 }), assets };
  const duration = Math.max(0.05, (voiced.end - voiced.start) / speed(p, c));
  const oldEnd = c.start + c.duration;
  const shift = c.kind === "dialogue" ? duration - c.duration : 0;
  const before = projectEnd(p);
  const next = p.clips.map((k) => {
    if (k.id === clipId) return { ...k, assetId: asset.id, stale: false, offset: voiced.start, duration };
    if (!k.loop && k.start >= oldEnd - 0.01) return { ...k, start: clamp(k.start + shift, 0, MAX_SECONDS) };
    return k;
  });
  const end = next.reduce((e, k) => (k.loop ? e : Math.max(e, k.start + k.duration)), 0);
  return {
    ...p,
    assets,
    clips: next.map((k) => (k.loop && k.start + k.duration >= before - 0.6 && end > k.start + 1 ? { ...k, duration: end + 0.5 - k.start } : k)),
  };
}
