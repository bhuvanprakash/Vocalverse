import type { Slice } from "./become.ts";

export interface Word extends Slice { /** Where the vowel starts. */ beat: number }
/** What there is to work with in a recording. Everything in seconds, longest or loudest first where it matters. */
export interface Heard {
  words: Word[];
  /** Breath and hiss: स्स्स, the छ of छुक. */
  breath: Slice[];
  /** The longest note. */
  held: Slice;
  /** The sharpest start of a sound. */
  knock: Slice;
  loudest: Word;
}
const STEP = 0.01;

/** Finds the words, the breath and the long notes in any voice, so nobody has to mark them by hand. Null when there is nothing to hear. */
export function listen(d: Float32Array, sr: number): Heard | null {
  const size = Math.round(STEP * sr), n = Math.floor(d.length / size), loud = new Float32Array(n), rough = new Float32Array(n);
  for (let f = 0; f < n; f += 1) {
    let sum = 0, turn = 0;
    for (let i = f * size + 1; i < (f + 1) * size; i += 1) { sum += d[i] ** 2; turn += (d[i] - d[i - 1]) ** 2; }
    loud[f] = Math.sqrt(sum / size);
    // How much of it is high up, on the same scale at every sample rate.
    rough[f] = sum ? (turn / sum) * (sr / 22050) ** 2 : 0;
  }
  const sorted = [...loud].sort((a, b) => a - b), floor = sorted[Math.floor(n * 0.05)] ?? 0, top = sorted[Math.floor(n * 0.97)] ?? 0;
  if (n < 20 || top < 0.008) return null;
  const gate = Math.min(top * 0.35, Math.max(top * 0.08, floor * 2.5)), faint = Math.min(top * 0.2, Math.max(top * 0.03, floor * 2));
  const kind = Array.from(loud, (x, f) => (x > faint && rough[f] > 0.4 ? "breath" : x > gate ? "voice" : ""));
  const runs = (want: string, least: number, gap: number) => {
    const out: Slice[] = [];
    let from = -1, last = -1;
    for (let f = 0; f <= n + gap; f += 1) {
      if (kind[f] === want) { if (from < 0) from = f; last = f; }
      else if (from >= 0 && f - last > gap) { if (last + 1 - from >= least) out.push({ from: from * STEP, to: (last + 1) * STEP }); from = -1; }
    }
    return out;
  };
  const long = (s: Slice) => s.to - s.from, longest = (a: Slice, b: Slice) => long(b) - long(a);
  const vowels = runs("voice", 4, 2), breath = runs("breath", 3, 1).sort(longest);
  if (!vowels.length) return null;
  const words = vowels.map((v): Word => {
    // The consonant belongs to the vowel it runs into.
    let f = Math.round(v.from / STEP);
    while (f > 0 && v.from - f * STEP < 0.14 && kind[f - 1] === "breath") f -= 1;
    return { from: Math.max(0, f * STEP - 0.01), beat: v.from, to: Math.min(d.length / sr, Math.min(v.to + 0.05, v.from + 0.42)) };
  });
  const power = (w: Word) => { let best = 0; for (let f = Math.round(w.beat / STEP); f < w.to / STEP; f += 1) best = Math.max(best, loud[f] ?? 0); return best; };
  let sharp = 0, rise = 0;
  for (let f = 0; f + 2 < n; f += 1) if (loud[f + 2] - loud[f] > rise) { rise = loud[f + 2] - loud[f]; sharp = f; }
  const starts = words.map((w) => ({ from: w.from, to: w.from + 0.05 }));
  return {
    words, breath: breath.length ? breath.slice(0, 4) : starts.slice(0, 3), held: [...vowels].sort(longest)[0],
    knock: { from: sharp * STEP, to: Math.min(d.length / sr, sharp * STEP + 0.09) }, loudest: [...words].sort((a, b) => power(b) - power(a))[0],
  };
}

/** A note made as long as it needs to be, by walking back and forth along the middle of it. */
export function hold(d: Float32Array, size: number): Float32Array {
  if (d.length >= size || d.length < 8) return d;
  const a = Math.floor(d.length * 0.25), span = Math.floor(d.length * 0.5);
  return Float32Array.from({ length: size }, (_, i) => {
    if (i < a + span) return d[i];
    const k = (i - a) % (2 * span);
    return d[a + (k < span ? k : 2 * span - 1 - k)];
  });
}
