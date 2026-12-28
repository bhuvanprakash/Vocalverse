import { setLane } from "./automation.ts";
import { clamp, MAX_SECONDS, newId, projectEnd, type Clip, type Performer, type Project } from "./schema.ts";

/** What a phrase like "the previous line" points at. */
export interface Ref {
  who: string | null;
  kind: "dialogue" | "foley" | "any";
  pick: "selected" | "first" | "last" | "previous" | "next" | "all" | "after" | number;
}
/** What the person can see while they speak. */
export interface Pointer { clipId: string | null; playhead: number }

const len = (n: number) => `${n.toFixed(1)} s`;
const speedOf = (p: Project, c: Clip) => c.rate * (p.performers.find((a) => a.id === c.performerId)?.rate ?? 1);
export const label = (p: Project, c: Clip) => `${p.performers.find((a) => a.id === c.performerId)?.name ?? "?"} at ${len(c.start)}: “${c.text.slice(0, 30) || "imported sound"}”`;

/** Asked back to the person instead of guessing. */
export class Unclear extends Error {
  constructor(message: string, readonly options: { clipId: string; label: string }[] = []) {
    super(message);
  }
}

export function find(p: Project, ref: Ref, at: Pointer, resolve: (name: string) => Performer[]): Clip[] {
  const who = ref.who ? new Set(resolve(ref.who).map((a) => a.id)) : null;
  const theirs = p.clips.filter((c) => !who || who.has(c.performerId)).sort((a, b) => a.start - b.start);
  const kind = theirs.filter((c) => ref.kind === "any" || c.kind === ref.kind);
  // Somebody named decides, the noun does not: rain only has sounds, so "the rain's lines" are those.
  const pool = who && !kind.length ? theirs : kind;
  const noun = ref.kind === "dialogue" ? "line" : ref.kind === "foley" ? "sound" : "clip";
  const one = (c: Clip | undefined, miss: string): Clip[] => {
    if (!c) throw new Unclear(miss);
    return [c];
  };
  if (ref.pick === "selected") {
    const chosen = p.clips.find((c) => c.id === at.clipId);
    if (chosen && (!who || who.has(chosen.performerId))) return [chosen];
    if (pool.length === 1) return pool;
    if (!pool.length) throw new Unclear(`There is no ${noun} like that in this scene.`);
    throw new Unclear(`Which ${noun} do you mean?`, pool.slice(0, 8).map((c) => ({ clipId: c.id, label: label(p, c) })));
  }
  if (!pool.length) throw new Unclear(`There is no ${noun} like that in this scene.`);
  if (ref.pick === "first") return [pool[0]];
  if (ref.pick === "last") return [pool[pool.length - 1]];
  if (ref.pick === "all") return pool;
  const from = p.clips.find((c) => c.id === at.clipId)?.start ?? at.playhead;
  if (ref.pick === "after") {
    const later = pool.filter((c) => c.start >= from - 0.001);
    if (!later.length) throw new Unclear("Nothing starts after this point.");
    return later;
  }
  if (ref.pick === "previous") return one(pool.filter((c) => !c.loop && c.start < from - 0.001).pop(), `There is no ${noun} before this point.`);
  if (ref.pick === "next") return one(pool.find((c) => !c.loop && c.start > from + 0.001), `There is no ${noun} after this point.`);
  return one(pool[ref.pick], `There are only ${pool.length} ${noun}s like that.`);
}

const change = (p: Project, ids: ReadonlySet<string>, fn: (c: Clip) => Clip): Project => ({ ...p, clips: p.clips.map((c) => (ids.has(c.id) ? fn(c) : c)) });
const idsOf = (list: Clip[]) => new Set(list.map((c) => c.id));

/** Moves by seconds. The group stops together at zero, so the gaps inside it survive. */
export function shift(p: Project, clips: Clip[], by: number): Project {
  const room = Math.min(...clips.map((c) => c.start));
  const d = Math.max(by, -room);
  return change(p, idsOf(clips), (c) => ({ ...c, start: clamp(c.start + d, 0, MAX_SECONDS) }));
}

export const fade = (p: Project, clips: Clip[], side: "in" | "out", seconds: number): Project =>
  change(p, idsOf(clips), (c) => (side === "in" ? { ...c, fadeIn: Math.min(seconds, c.duration) } : { ...c, fadeOut: Math.min(seconds, c.duration) }));

/** `times` is how often it is heard in total. Whatever came after moves back to make room. */
export function repeat(p: Project, c: Clip, times: number, gap = 0.1): Project {
  const extra = (c.duration + gap) * (times - 1);
  const end = c.start + c.duration;
  const moved = p.clips.map((k) => (k.id !== c.id && !k.loop && k.start >= end - 0.01 ? { ...k, start: k.start + extra } : k));
  const copies = Array.from({ length: times - 1 }, (_, i): Clip => ({ ...c, id: newId("clip"), performanceId: c.performanceId ?? c.id, start: c.start + (c.duration + gap) * (i + 1) }));
  return { ...p, clips: stretchBeds({ ...p, clips: moved }, projectEnd(p), extra).clips.concat(copies) };
}

/** Background that ran to the end of the scene still does. */
function stretchBeds(p: Project, oldEnd: number, by: number): Project {
  return { ...p, clips: p.clips.map((c) => (c.loop && c.start + c.duration >= oldEnd - 0.6 ? { ...c, duration: clamp(c.duration + by, 0.5, MAX_SECONDS) } : c)) };
}

export function insertSilence(p: Project, at: number, seconds: number): Project {
  const end = projectEnd(p);
  const next = { ...p, clips: p.clips.map((c) => (!c.loop && c.start >= at - 0.01 ? { ...c, start: c.start + seconds } : c)), markers: p.markers.map((m) => (m.at >= at ? { ...m, at: m.at + seconds } : m)) };
  return stretchBeds(next, end, seconds);
}

/** Deletes clips and pulls whatever follows back over the hole. Somebody still speaking inside it is never run over. */
export function rippleDelete(p: Project, ids: readonly string[]): Project {
  const gone = p.clips.filter((c) => ids.includes(c.id) && !c.loop), end = projectEnd(p);
  const left = { ...p, clips: p.clips.filter((c) => !ids.includes(c.id)) };
  if (!gone.length) return left;
  const to = Math.max(...gone.map((c) => c.start + c.duration));
  const from = Math.max(Math.min(...gone.map((c) => c.start)), ...left.clips.filter((c) => !c.loop && c.start < to - 0.01).map((c) => c.start + c.duration));
  const by = to - from;
  if (by <= 0) return left;
  const back = <T extends number>(t: T) => (t >= to - 0.01 ? t - by : t);
  return stretchBeds({ ...left, clips: left.clips.map((c) => (c.loop ? c : { ...c, start: back(c.start) })), markers: left.markers.map((m) => ({ ...m, at: back(m.at) })) }, end, -by);
}

/** Quiet between the end of everything spoken or played so far and the next entrance. Background does not count. */
export function pauses(p: Project): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  let end: number | null = null;
  for (const c of p.clips.filter((k) => !k.loop).sort((a, b) => a.start - b.start)) {
    if (end !== null && c.start > end + 0.01) out.push({ from: end, to: c.start });
    end = Math.max(end ?? 0, c.start + c.duration);
  }
  return out;
}

export function setPause(p: Project, which: "longest" | "after_selected", seconds: number, at: Pointer): Project {
  const all = pauses(p);
  if (!all.length) throw new Unclear("There are no pauses in this scene.");
  const chosen = p.clips.find((c) => c.id === at.clipId);
  if (which === "after_selected" && !chosen) throw new Unclear("Select the line before the pause first.");
  const gap = which === "longest" ? all.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a)) : all.find((g) => g.from >= chosen!.start + chosen!.duration - 0.01);
  if (!gap) throw new Unclear("Nothing follows that line.");
  const end = projectEnd(p);
  const by = seconds - (gap.to - gap.from);
  return stretchBeds({ ...p, clips: p.clips.map((c) => (!c.loop && c.start >= gap.to - 0.01 ? { ...c, start: c.start + by } : c)) }, end, by);
}

export const trimEnd = (p: Project, clips: Clip[], seconds: number): Project =>
  change(p, idsOf(clips), (c) => {
    if (seconds >= c.duration - 0.05) throw new Unclear(`That would remove all of ${label(p, c)}. Say “delete” if you want it gone.`);
    return { ...c, duration: c.duration - seconds };
  });

/** Everything after `to` goes. */
export function cutScene(p: Project, to: number): Project {
  return {
    ...p, loop: p.loop && p.loop.end > to ? null : p.loop, markers: p.markers.filter((m) => m.at <= to),
    clips: p.clips.flatMap((c) => (c.start >= to - 0.05 ? [] : [{ ...c, duration: Math.min(c.duration, to - c.start), fadeOut: c.start + c.duration > to ? Math.min(0.2, to - c.start) : c.fadeOut }])),
  };
}

/** Fits a scene to a length by shortening pauses first, then speeding everything up, and says when it cannot. */
export function fitLength(p: Project, seconds: number): Project {
  const end = projectEnd(p);
  if (!end) throw new Unclear("There is nothing in this scene yet.");
  if (seconds >= end) return seconds === end ? p : insertSilenceEvenly(p, seconds - end);
  const gaps = pauses(p);
  const quiet = gaps.reduce((s, g) => s + Math.max(0, g.to - g.from - 0.15), 0);
  const need = end - seconds;
  let next = p;
  if (quiet > 0) {
    const keep = 1 - Math.min(1, need / quiet);
    let saved = 0;
    const cuts = gaps.map((g) => ({ at: g.to, by: (saved += Math.max(0, g.to - g.from - 0.15) * (1 - keep)) }));
    next = { ...p, clips: p.clips.map((c) => (c.loop ? c : { ...c, start: c.start - ([...cuts].reverse().find((k) => c.start >= k.at - 0.01)?.by ?? 0) })) };
  }
  const now = projectEnd({ clips: next.clips.filter((c) => !c.loop) });
  const k = Math.max(1, now / seconds);
  if (k > 1.35) throw new Unclear(`${seconds} s is too short: without pauses the performances alone last ${len(now)}. Remove a line, or ask for at least ${Math.ceil(now / 1.35)} s.`);
  if (next.clips.some((c) => !c.loop && c.rate * k > 2)) throw new Unclear("Some lines already play at full speed, so the scene cannot get that short without cutting one.");
  return {
    ...next,
    clips: next.clips.map((c) => {
      if (!c.loop) return { ...c, start: c.start / k, duration: c.duration / k, rate: c.rate * k };
      const start = clamp(c.start, 0, seconds - 0.5);
      return { ...c, start, duration: Math.min(c.duration, seconds - start) };
    }),
  };
}
function insertSilenceEvenly(p: Project, extra: number): Project {
  const gaps = pauses(p);
  if (!gaps.length) return stretchBeds(p, projectEnd(p), extra);
  const each = extra / gaps.length;
  return stretchBeds({ ...p, clips: p.clips.map((c) => (c.loop ? c : { ...c, start: c.start + each * gaps.filter((g) => c.start >= g.to - 0.01).length })) }, projectEnd(p), extra);
}

const span = (list: Clip[]) => [Math.min(...list.map((c) => c.start)), Math.max(...list.map((c) => c.start + c.duration))] as const;

/** Comes in from one side, far away, and arrives at the performer's own place. */
export function approach(p: Project, a: Performer, clips: Clip[], side: "left" | "right"): Project {
  const [from, to] = span(clips);
  const x = side === "left" ? -8 : 8;
  const next = setLane(p, a.id, "pan", [{ t: from, v: x, smooth: true }, { t: to, v: a.x, smooth: false }]);
  return setLane(next, a.id, "distance", [{ t: from, v: 12, smooth: true }, { t: to, v: Math.max(1, p.listener.z - a.z), smooth: false }]);
}

/** Crosses from left to right behind the listener's head. */
export function passBehind(p: Project, a: Performer, clips: Clip[]): Project {
  const [from, to] = span(clips);
  const mid = (from + to) / 2;
  const next = setLane(p, a.id, "pan", [{ t: from, v: -7, smooth: false }, { t: to, v: 7, smooth: false }]);
  return setLane(next, a.id, "distance", [{ t: from, v: 1.5, smooth: true }, { t: mid, v: -2.5, smooth: true }, { t: to, v: 1.5, smooth: false }]);
}

/** Loops, plus any performer who only ever makes sounds. */
export const environmental = (p: Project): Clip[] => p.clips.filter((c) => c.loop || (c.kind === "foley" && !p.clips.some((k) => k.performerId === c.performerId && k.kind === "dialogue")));

/** What an edit did, in numbers, for the preview. */
export function describeChange(a: Project, b: Project): string[] {
  const out: string[] = [];
  const was = new Map(a.clips.map((c) => [c.id, c]));
  const now = new Map(b.clips.map((c) => [c.id, c]));
  for (const c of a.clips) if (!now.has(c.id)) out.push(`Removes ${label(a, c)}`);
  for (const c of b.clips) {
    const o = was.get(c.id);
    if (!o) { out.push(`Adds ${label(b, c)}`); continue; }
    const bits: string[] = [];
    if (Math.abs(c.start - o.start) > 0.01) bits.push(`moves ${len(Math.abs(c.start - o.start))} ${c.start < o.start ? "earlier" : "later"}`);
    if (Math.abs(c.duration - o.duration) > 0.01) bits.push(`lasts ${len(c.duration)} instead of ${len(o.duration)}`);
    if (Math.abs(speedOf(b, c) - speedOf(a, o)) > 0.005) bits.push(`plays ${(speedOf(b, c) / speedOf(a, o)).toFixed(2)}× as fast`);
    if (c.fadeIn !== o.fadeIn) bits.push(`fades in over ${len(c.fadeIn)}`);
    if (c.fadeOut !== o.fadeOut && c.duration === o.duration) bits.push(`fades out over ${len(c.fadeOut)}`);
    if (c.shot !== o.shot) bits.push("gets another camera shot");
    if (c.text !== o.text) bits.push(`now says “${c.text.slice(0, 40)}”`);
    if (bits.length) out.push(`${label(a, o)} ${bits.join(", ")}`);
  }
  for (const l of b.automation) if (!a.automation.includes(l)) out.push(`Draws a ${l.param} curve for ${b.performers.find((k) => k.id === l.performerId)?.name}`);
  for (const p of a.performers) if (!b.performers.some((k) => k.id === p.id)) out.push(`Removes ${p.name} from the cast`);
  if (Math.abs(projectEnd(a) - projectEnd(b)) > 0.05) out.push(`The scene goes from ${len(projectEnd(a))} to ${len(projectEnd(b))}`);
  return out;
}

/** Losing something, or a change that spreads, is shown before it happens. */
export const isDestructive = (a: Project, b: Project): boolean =>
  a.clips.some((c) => !b.clips.some((k) => k.id === c.id)) || a.performers.some((c) => !b.performers.some((k) => k.id === c.id)) ||
  b.clips.some((c) => { const o = a.clips.find((k) => k.id === c.id); return o && !o.loop && c.duration < o.duration - 0.05 && Math.abs(c.duration * c.rate - o.duration * o.rate) > 0.05; });
