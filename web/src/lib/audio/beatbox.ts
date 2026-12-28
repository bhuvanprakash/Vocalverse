import { blankProject, newClip, type Asset, type Performer, type Project } from "../project/schema.ts";
import type { ActorId } from "../types.ts";

export const STEPS = 16;

/** One word on one row: a slice of a recording, in seconds. */
export interface Sound { word: string; assetId: string; from: number; to: number; gain: number }
export interface Row { id: string; actor: ActorId; on: boolean[]; rate: number; mute: boolean; sound: Sound }
export interface Beat { tempo: number; swing: number; rows: Row[] }

/** Words cut out of approved Bulbul recordings at the pauses in them. */
export const WORDS: { id: string; actor: ActorId; take: string; word: string; from: number; to: number; gain: number; rate: number }[] = [
  { id: "bas", actor: "train", take: "night-3", word: "बस", from: 0.12, to: 0.5, gain: 1, rate: 0.68 },
  { id: "chai", actor: "chai", take: "night-8", word: "चाय!", from: 0.02, to: 0.63, gain: 0.9, rate: 1 },
  { id: "garam", actor: "chai", take: "night-8", word: "गरम", from: 0.92, to: 1.45, gain: 0.8, rate: 1 },
  { id: "chhuk", actor: "pigeon", take: "night-7", word: "छुक!", from: 0.78, to: 1.04, gain: 0.8, rate: 1.3 },
  { id: "gutar", actor: "pigeon", take: "night-7", word: "गुटर", from: 0, to: 0.51, gain: 0.8, rate: 1 },
  { id: "sorry", actor: "thunder", take: "miscast-0-thunder", word: "Sorry", from: 0, to: 0.58, gain: 0.8, rate: 1 },
  { id: "yatri", actor: "announcer", take: "announcer-2", word: "यात्रीगण", from: 0, to: 0.76, gain: 0.8, rate: 1 },
  { id: "take-two", actor: "pigeon", take: "miscast-2-pigeon", word: "टेक टू", from: 1.56, to: 2.38, gain: 0.75, rate: 1 },
];

/** x plays, anything else rests. Row order is that of WORDS. */
const PATTERNS: Record<string, { tempo: number; swing: number; rows: string[] }> = {
  "Chai break": { tempo: 92, swing: 0.3, rows: ["x.....x.x.......", "....x.......x...", "..........x...x.", "..x...x...x...x.", "................", "................", "x...............", "................"] },
  "Night train": { tempo: 118, swing: 0, rows: ["x...x...x...x...", "............x...", "................", "..xx..xx..xx..xx", "........x.......", "....x...........", "................", "................"] },
  "Pigeon solo": { tempo: 104, swing: 0.45, rows: ["x.......x.......", "................", "......x.........", "...x..x....x..x.", "x...x...x...x...", "................", "................", "............x..."] },
  "Late announcement": { tempo: 80, swing: 0.2, rows: ["x.........x.....", "......x.........", "................", "....x.......x...", "................", "..............x.", "x.......x.......", "................"] },
};
export const PATTERN_NAMES = Object.keys(PATTERNS);
export const pattern = (name: string) => {
  const p = PATTERNS[name];
  return { tempo: p.tempo, swing: p.swing, on: p.rows.map((r) => [...r].map((c) => c === "x")) };
};

export const barSeconds = (tempo: number) => (60 / tempo) * 4;
/** Swing holds back every second step by up to half a step. */
export const stepAt = (step: number, tempo: number, swing: number) => {
  const s = barSeconds(tempo) / STEPS;
  return step * s + (step % 2 ? swing * s * 0.5 : 0);
};

/** A random beat that still has a floor to it: something on the first count, chatter between. */
export const shuffled = (rows: number, random: () => number = Math.random): boolean[][] =>
  Array.from({ length: rows }, (_, r) => Array.from({ length: STEPS }, (_, i) => (r === 0 && i === 0) || random() < (r === 0 ? (i % 4 === 0 ? 0.6 : 0.08) : r > 4 ? 0.04 : i % 2 ? 0.1 : 0.22)));

/** The same beat as an ordinary project, so the Studio and the WAV export play it like anything else. */
export function beatProject(beat: Beat, bars: number, cast: Performer[], assets: Record<string, Asset>): Project {
  const rows = beat.rows.filter((r) => !r.mute && r.on.some(Boolean));
  const clips = rows.flatMap((r) => {
    const hits = Array.from({ length: bars }, (_, b) => r.on.flatMap((on, i) => (on ? [b * barSeconds(beat.tempo) + stepAt(i, beat.tempo, beat.swing)] : []))).flat();
    return hits.map((start, i) => {
      const whole = (r.sound.to - r.sound.from) / r.rate;
      // A row says one word at a time: the next hit cuts the last one off.
      const duration = Math.max(0.05, Math.min(whole, (hits[i + 1] ?? Infinity) - start));
      return newClip(r.actor, { kind: "foley", text: r.sound.word, assetId: r.sound.assetId, start, offset: r.sound.from, duration, rate: r.rate, gain: r.sound.gain, fadeIn: 0.005, fadeOut: 0.02 });
    });
  });
  const used = new Set(rows.map((r) => r.actor));
  return {
    ...blankProject("My beat"), environment: "station", performers: cast.filter((a) => used.has(a.id as ActorId)), clips,
    assets: Object.fromEntries([...new Set(rows.map((r) => r.sound.assetId))].flatMap((id) => (assets[id] ? [[id, assets[id]]] : []))),
  };
}
