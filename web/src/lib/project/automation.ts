import type { Lane, Param, Point, Project } from "./schema.ts";
import { X } from "./schema.ts";

export interface ParamInfo { label: string; min: number; max: number; rest: number; step: number; log?: boolean; show: (v: number) => string }
/** `rest` is the value that changes nothing. Pan and distance have none: they take over from the performer's place on stage. */
export const PARAM_INFO: Record<Param, ParamInfo> = {
  volume: { label: "Volume", min: 0, max: 1.5, rest: 1, step: 0.05, show: (v) => `${Math.round(v * 100)}%` },
  pan: { label: "Left to right", min: X.min, max: X.max, rest: 0, step: 0.5, show: (v) => (Math.abs(v) < 0.05 ? "centre" : `${Math.abs(v).toFixed(1)} m ${v < 0 ? "left" : "right"}`) },
  distance: { label: "Distance", min: -6, max: 14, rest: 4, step: 0.5, show: (v) => `${Math.abs(v).toFixed(1)} m ${v < 0 ? "behind you" : "in front"}` },
  rate: { label: "Playback speed", min: 0.5, max: 2, rest: 1, step: 0.05, show: (v) => `${v.toFixed(2)}×` },
  reverb: { label: "Reverb send", min: 0, max: 1, rest: 0, step: 0.05, show: (v) => `${Math.round(v * 100)}%` },
  filter: { label: "Low-pass filter", min: 200, max: 18_000, rest: 18_000, step: 100, log: true, show: (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz`) },
  density: { label: "Bed density", min: 0.25, max: 4, rest: 1, step: 0.25, show: (v) => `${v.toFixed(2)}×` },
};

export const laneOf = (p: Pick<Project, "automation">, performerId: string, param: Param) =>
  p.automation.find((l) => l.performerId === performerId && l.param === param);

const ease = (k: number) => k * k * (3 - 2 * k);

/** The one evaluation. Playback, export and the drawn curve all read this. Points must be in time order. */
export function valueAt(points: readonly Point[], t: number): number {
  const first = points[0];
  if (t <= first.t) return first.v;
  for (let i = 1; i < points.length; i += 1) {
    const b = points[i];
    if (t > b.t) continue;
    const a = points[i - 1];
    if (b.t === a.t) return b.v;
    const k = (t - a.t) / (b.t - a.t);
    return a.v + (b.v - a.v) * (a.smooth ? ease(k) : k);
  }
  return points[points.length - 1].v;
}

/** Times where a curve has to be sampled so that straight ramps between them follow it. */
export function sampleTimes(points: readonly Point[], from: number, to: number): number[] {
  const out = new Set([from, to]);
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    out.add(a.t);
    if (b && a.smooth) for (let k = 1; k < 16; k += 1) out.add(a.t + ((b.t - a.t) * k) / 16);
  }
  return [...out].filter((t) => t >= from && t <= to).sort((l, r) => l - r);
}

/** Seconds of source audio used between two times when the speed follows a curve. */
export function travel(points: readonly Point[], from: number, to: number): number {
  const times = sampleTimes(points, from, to);
  let sum = 0;
  for (let i = 1; i < times.length; i += 1) sum += ((valueAt(points, times[i - 1]) + valueAt(points, times[i])) / 2) * (times[i] - times[i - 1]);
  return sum;
}

const order = (points: Point[]) => [...points].sort((a, b) => a.t - b.t);

export function setLane(p: Project, performerId: string, param: Param, points: Point[]): Project {
  const { min, max } = PARAM_INFO[param];
  const rest = p.automation.filter((l) => l.performerId !== performerId || l.param !== param);
  const clean = order(points.map((q) => ({ ...q, t: Math.max(0, q.t), v: Math.min(max, Math.max(min, q.v)) }))).slice(0, 64);
  return { ...p, automation: clean.length ? [...rest, { performerId, param, points: clean } satisfies Lane] : rest };
}

/** Adds a move from the current value to `v`, leaving earlier points alone and dropping those it passes over. */
export function rampTo(p: Project, performerId: string, param: Param, at: number, over: number, v: number, start: number): Project {
  const old = laneOf(p, performerId, param)?.points ?? [];
  const now = old.length ? valueAt(old, at) : start;
  const later = old.filter((q) => q.t > at + over);
  return setLane(p, performerId, param, [
    ...old.filter((q) => q.t < at), { t: at, v: now, smooth: false }, { t: at + Math.max(0.02, over), v, smooth: false }, ...later,
  ]);
}
