import { fft } from "../lab/fft.ts";

/**
 * Turns a voice into the thing it is naming. There is no oscillator, no noise source and no sound file here:
 * every sample is cut, slowed, scattered or rung out of the recording. Silence in, silence out.
 */
export interface Slice { from: number; to: number }
export const STAGES = 7;

export const dice = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
  return (seed >>> 0) / 2 ** 32;
};
export const cut = (d: Float32Array, sr: number, s: Slice) => d.slice(Math.floor(s.from * sr), Math.floor(s.to * sr));
export const at = (d: Float32Array, i: number) => {
  const k = Math.floor(i);
  return k < 0 || k + 1 >= d.length ? 0 : d[k] + (d[k + 1] - d[k]) * (i - k);
};
const rms = (d: Float32Array) => Math.sqrt(d.reduce((s, x) => s + x * x, 0) / Math.max(1, d.length));
/** To one loudness. What is silent stays silent. */
export function level(d: Float32Array, want: number, of = rms(d)): Float32Array {
  const k = of > 1e-6 ? want / of : 0;
  return d.map((x) => x * k);
}
/** How loud the loudest 120 ms are: how loud a short sound seems. */
export function punch(d: Float32Array, sr: number): number {
  const w = Math.floor(0.12 * sr);
  let sum = 0, best = 0;
  for (let i = 0; i < d.length; i += 1) {
    sum += d[i] ** 2 - (i >= w ? d[i - w] ** 2 : 0);
    best = Math.max(best, sum);
  }
  return Math.sqrt(best / w);
}
export const strike = (t: number, attack: number, decay: number) => (t <= 0 ? 0 : (1 - Math.exp(-t / attack)) * Math.exp(-t / decay));

/** Without its lowest part, which small speakers cannot play anyway. */
export function thin(d: Float32Array, sr: number, hz: number): Float32Array {
  const k = Math.exp((-2 * Math.PI * hz) / sr);
  let out = d;
  for (let pass = 0; pass < 2; pass += 1) {
    let was = 0, y = 0;
    out = out.map((x) => { y = k * (y + x - was); was = x; return y; });
  }
  return out;
}

/** Steady noise from a moment of breath: thousands of grains of it, slowed down. Slower is deeper. It joins up with its own start, so it can loop. */
export function scatter(src: Float32Array[], sr: number, seconds: number, slow: [number, number], seed: number): Float32Array {
  const n = Math.floor(seconds * sr), grain = Math.floor(0.05 * sr), out = new Float32Array(n), random = dice(seed);
  for (let start = 0; start < n; start += grain >> 3) {
    const from = src[Math.floor(random() * src.length)], rate = slow[0] * (slow[1] / slow[0]) ** random(), sign = random() < 0.5 ? -1 : 1;
    const first = random() * Math.max(0, from.length - grain * rate - 1), shift = Math.floor(random() * (grain >> 3));
    for (let i = 0; i < grain; i += 1) {
      const o = (start + shift + i + n) % n;
      out[o] += sign * at(from, first + i * rate) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / grain));
    }
  }
  return level(out, 1);
}

/** A pipe closed at one end: the sound comes back upside down and a little duller each time. */
export function pipe(d: Float32Array, sr: number, hz: number, back: number): Float32Array {
  const lag = Math.round(sr / hz / 2), out = new Float32Array(d.length);
  let dull = 0;
  for (let i = 0; i < d.length; i += 1) {
    dull += ((i >= lag ? out[i - lag] : 0) - dull) * 0.35;
    out[i] = d[i] - back * dull;
  }
  return out;
}

/** A piece of metal, struck by whatever is put in. */
export function ring(d: Float32Array, sr: number, modes: [hz: number, seconds: number, gain: number][]): Float32Array {
  const out = new Float32Array(d.length);
  for (const [hz, seconds, gain] of modes) {
    const r = Math.exp(-6.9 / (seconds * sr)), a = 2 * r * Math.cos((2 * Math.PI * hz) / sr);
    let one = 0, two = 0;
    for (let i = 0; i < d.length; i += 1) {
      const y = d[i] * (1 - r) + a * one - r * r * two;
      two = one;
      one = y;
      out[i] += y * gain;
    }
  }
  return out;
}

/** Halfway between two sounds, frequency by frequency, so it is one sound changing and not two playing at once. */
export function between(a: Float32Array, b: Float32Array, m: number): Float32Array {
  const N = 512, hop = N / 4, n = Math.max(a.length, b.length), out = new Float32Array(n);
  const window = Float32Array.from({ length: N }, (_, i) => Math.sin((Math.PI * i) / N));
  for (let start = -N + hop; start < n; start += hop) {
    const [ar, ai, br, bi] = [0, 0, 0, 0].map(() => new Float32Array(N));
    for (let i = 0; i < N; i += 1) {
      ar[i] = (a[start + i] ?? 0) * window[i];
      br[i] = (b[start + i] ?? 0) * window[i];
    }
    fft(ar, ai);
    fft(br, bi);
    for (let k = 0; k < N; k += 1) {
      const x = Math.hypot(ar[k], ai[k]), y = Math.hypot(br[k], bi[k]);
      const size = x + y > 0 ? (x + 0.002) ** (1 - m) * (y + 0.002) ** m - 0.002 : 0;
      const re = (1 - m) * (ar[k] / (x || 1)) + m * (br[k] / (y || 1)), im = (1 - m) * (ai[k] / (x || 1)) + m * (bi[k] / (y || 1));
      const long = Math.hypot(re, im) || 1;
      ar[k] = (size * re) / long;
      ai[k] = (size * im) / long;
    }
    // Swapping the two parts runs the transform backwards.
    fft(ai, ar);
    for (let i = 0; i < N; i += 1) if (start + i >= 0 && start + i < n) out[start + i] += (ar[i] / N) * window[i] * 0.5;
  }
  return out;
}

/** From the person to the object in even steps, each as loud as its place between the two. */
export function steps(person: Float32Array, object: Float32Array, sr: number, count = STAGES): Float32Array[] {
  const from = punch(person, sr), to = punch(object, sr);
  return Array.from({ length: count }, (_, s) => {
    const m = s / (count - 1);
    if (m === 0) return person;
    if (m === 1) return object;
    const mixed = between(person, object, m);
    return level(mixed, from * (1 - m) + to * m, punch(mixed, sr));
  });
}
