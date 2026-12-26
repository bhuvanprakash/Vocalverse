import { laneOf, rampTo, valueAt } from "./automation.ts";
import { MAX_SECONDS, type Clip, type EventAction, type Project, type SceneEvent } from "./schema.ts";

/** When each event happens. `at` is null when it never does, and `why` says so in words. */
export interface Resolved { event: SceneEvent; at: number | null; why: string }
/** Seconds at which the listener set off events that wait for them. */
export type Fired = Readonly<Record<string, number>>;

/** Where a performer is at a time, from their walk or their pan curve. */
export function xAt(p: Project, performerId: string, t: number): number {
  const a = p.performers.find((k) => k.id === performerId);
  if (!a) return 0;
  const lane = laneOf(p, performerId, "pan");
  if (lane) return valueAt(lane.points, t);
  // Whoever walks somewhere stays there until they walk again.
  return p.clips.filter((k) => k.performerId === performerId && k.moveToX !== null && t >= k.start).sort((b, c) => b.start - c.start)
    .reduce((x, k) => x + (k.moveToX! - x) * Math.min(1, (t - k.start) / k.duration), a.x);
}

/** Seconds a speaker keeps the stage after their line, so the camera does not swing away in a short pause. */
const HOLD = 1.2;
/** Nobody has a voice yet, so playing the scene is a read-through: the words, the moves and the camera, without sound. */
export const unvoiced = (p: Project) => !p.clips.some((c) => c.assetId);
/** The line being heard at a time: the latest that has a recording. Background loops never count, and speech beats a sound. `read` counts lines without a recording too. */
export function lineAt(p: Project, t: number, read = false): Clip | null {
  const solo = p.performers.some((a) => a.solo);
  const heard = new Set(p.performers.filter((a) => (solo ? a.solo : !a.mute)).map((a) => a.id));
  let best: { clip: Clip; rank: number } | null = null;
  for (const c of p.clips) {
    if (c.loop || (!c.assetId && !read) || !heard.has(c.performerId) || t < c.start || t >= c.start + c.duration + HOLD) continue;
    const rank = t >= c.start + c.duration ? 0 : c.kind === "foley" ? 1 : 2;
    if (!best || rank > best.rank || (rank === best.rank && c.start >= best.clip.start)) best = { clip: c, rank };
  }
  return best?.clip ?? null;
}
export const speakerAt = (p: Project, t: number, read = false): string | null => lineAt(p, t, read)?.performerId ?? null;

/** Seconds the camera sets off before a voice starts, so it has arrived by then. */
const LEAD = 0.75;
/** Who to look at: whoever is speaking, then whoever is about to, then whoever just finished. */
export function focusAt(p: Project, t: number, read = false): string | null {
  const now = speakerAt(p, t, read);
  const talking = now && p.clips.some((c) => c.performerId === now && !c.loop && (c.assetId || read) && t >= c.start && t < c.start + c.duration);
  return talking ? now : speakerAt(p, t + LEAD, read) ?? now;
}

function movement(p: Project, performerId: string): [number, number] | null {
  const lane = laneOf(p, performerId, "pan");
  if (lane) {
    const i = lane.points.findIndex((q, k) => k > 0 && q.v !== lane.points[k - 1].v);
    return i > 0 ? [lane.points[i - 1].t, lane.points[lane.points.length - 1].t] : null;
  }
  const walks = p.clips.filter((c) => c.performerId === performerId && c.moveToX !== null).sort((a, b) => a.start - b.start);
  return walks.length ? [walks[0].start, Math.max(...walks.map((c) => c.start + c.duration))] : null;
}

/**
 * Works out the whole sequence before anything plays, so it is the same on every playback and in every export.
 * An event waiting on itself, however long the chain, is refused rather than looped.
 */
export function resolveEvents(p: Project, fired: Fired = {}): Resolved[] {
  const done = new Map<string, Resolved>();
  const visiting = new Set<string>();
  const starts = new Map(p.clips.map((c) => [c.id, c]));
  const name = (id: string) => p.performers.find((a) => a.id === id)?.name ?? "a missing performer";

  // A clip that an event plays starts when that event says, not where it sits on the timeline.
  const cueOf = (clipId: string) => p.events.find((e) => e.enabled && e.actions.some((a) => a.do === "play" && a.clipId === clipId));
  const clipTime = (clipId: string, edge: "start" | "end"): { at: number | null; why: string } => {
    const c = starts.get(clipId);
    if (!c) return { at: null, why: "The line it waits for was deleted." };
    const cue = cueOf(clipId);
    const from = cue ? resolve(cue) : null;
    if (from && from.at === null) return { at: null, why: `It waits for “${cue!.name}”. ${from.why}` };
    return { at: (from?.at ?? c.start) + (edge === "end" ? c.duration : 0), why: `${edge === "end" ? "after" : "with"} ${name(c.performerId)}: “${c.text.slice(0, 40) || "sound"}”` };
  };

  function trigger(e: SceneEvent): { at: number | null; why: string } {
    const t = e.trigger;
    switch (t.on) {
      case "time": return { at: t.at, why: `at ${t.at.toFixed(1)} s` };
      case "clip_start": return clipTime(t.clipId, "start");
      case "clip_end": return clipTime(t.clipId, "end");
      case "moves": {
        const m = movement(p, t.performerId);
        return m ? { at: m[0], why: `when ${name(t.performerId)} starts moving` } : { at: null, why: `${name(t.performerId)} never moves.` };
      }
      case "region": {
        const [lo, hi] = [Math.min(t.from, t.to), Math.max(t.from, t.to)];
        const m = movement(p, t.performerId) ?? [0, 0];
        for (let s = m[0]; s <= m[1] + 1e-6; s += 0.05) {
          const x = xAt(p, t.performerId, s);
          if (x >= lo && x <= hi) return { at: s, why: `when ${name(t.performerId)} reaches that spot` };
        }
        return { at: null, why: `${name(t.performerId)} never gets there.` };
      }
      case "event": {
        const other = p.events.find((k) => k.id === t.eventId);
        if (!other) return { at: null, why: "The event it waits for was deleted." };
        const r = resolve(other);
        return r.at === null ? { at: null, why: `It waits for “${other.name}”. ${r.why}` } : { at: r.at + spanOf(other), why: `after “${other.name}”` };
      }
      case "user": return fired[e.id] === undefined ? { at: null, why: "Waits for you to press its button." } : { at: fired[e.id], why: "when you pressed its button" };
    }
  }
  /** How long an event takes before the next one may follow it. */
  function spanOf(e: SceneEvent): number {
    return Math.max(0, ...e.actions.map((a) => (a.do === "play" ? starts.get(a.clipId)?.duration ?? 0 : a.do === "stop" ? a.fade : a.over)));
  }
  function resolve(e: SceneEvent): Resolved {
    const known = done.get(e.id);
    if (known) return known;
    if (!e.enabled) return remember({ event: e, at: null, why: "Switched off." });
    if (visiting.has(e.id)) return { event: e, at: null, why: "It would wait for itself." };
    visiting.add(e.id);
    const { at, why } = trigger(e);
    visiting.delete(e.id);
    const when = at === null ? null : at + e.delay;
    return remember({ event: e, at: when !== null && when > MAX_SECONDS ? null : when, why: when !== null && when > MAX_SECONDS ? "It falls after the end of the scene." : why });
  }
  const remember = (r: Resolved) => {
    done.set(r.event.id, r);
    return r;
  };
  return p.events.map(resolve).sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity));
}

/** True when an event would, through any chain, end up waiting for itself. */
export function hasCycle(p: Project): boolean {
  const waits = (e: SceneEvent): SceneEvent[] => {
    const t = e.trigger;
    if (t.on === "event") return p.events.filter((k) => k.id === t.eventId);
    if (t.on === "clip_start" || t.on === "clip_end") return p.events.filter((k) => k.actions.some((a) => a.do === "play" && a.clipId === t.clipId));
    return [];
  };
  const state = new Map<string, 1 | 2>();
  const visit = (e: SceneEvent): boolean => {
    if (state.get(e.id) === 1) return true;
    if (state.get(e.id) === 2) return false;
    state.set(e.id, 1);
    const loop = waits(e).some(visit);
    state.set(e.id, 2);
    return loop;
  };
  return p.events.some(visit);
}

function act(p: Project, a: EventAction, at: number): Project {
  if (a.do === "play") return { ...p, clips: p.clips.map((c) => (c.id === a.clipId ? { ...c, start: Math.min(MAX_SECONDS, at) } : c)) };
  if (a.do === "stop") {
    const end = at + a.fade;
    return {
      ...p,
      clips: p.clips.flatMap((c) => {
        if (c.performerId !== a.performerId || c.start + c.duration <= at) return [c];
        // Background that would start later is stopped too; a later spoken line is a new entrance.
        if (c.start >= at) return c.loop ? [] : [c];
        return [{ ...c, duration: Math.max(0.05, Math.min(c.duration, end - c.start)), fadeOut: Math.max(a.fade, 0.02) }];
      }),
    };
  }
  if (a.do === "volume") return rampTo(p, a.performerId, "volume", at, a.over, a.value, 1);
  if (a.do === "density") {
    const own = p.performers.find((k) => k.id === a.performerId)?.density ?? 1;
    return rampTo(p, a.performerId, "density", at, a.over, own * a.value, own);
  }
  return rampTo(p, a.performerId, "pan", at, a.over, a.x, xAt(p, a.performerId, at));
}

/** The scene as it will sound with its events carried out. The saved project itself is not changed. */
export function playable(p: Project, fired: Fired = {}): Project {
  if (!p.events.length) return p;
  const held = new Set<string>();
  let out = p;
  for (const r of resolveEvents(p, fired)) {
    if (r.at === null) {
      // A cued line whose cue never comes is not heard, even though it sits on the timeline.
      if (r.event.enabled) for (const a of r.event.actions) if (a.do === "play") held.add(a.clipId);
      continue;
    }
    for (const a of r.event.actions) out = act(out, a, r.at);
  }
  return held.size ? { ...out, clips: out.clips.filter((c) => !held.has(c.id)) } : out;
}
