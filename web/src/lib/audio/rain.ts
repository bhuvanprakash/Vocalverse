import { at, cut, dice, level, punch, ring, scatter, STAGES, steps, thin } from "./become.ts";
import type { Heard } from "./listen.ts";
import { ease, placed, type Subject } from "./perform.ts";

/** Simran saying टिप टिप, टप टप, and the small pops and clicks her lips and tongue made doing it. In seconds. */
const MARKED = {
  words: [{ from: 0, to: 0.13 }, { from: 0.18, to: 0.35 }, { from: 0.4, to: 0.58 }, { from: 0.63, to: 0.81 }],
  pops: [{ from: 0.86, to: 0.91 }, { from: 0.96, to: 1.02 }, { from: 1.07, to: 1.12 }, { from: 1.17, to: 1.22 }],
  splash: [{ from: 1.27, to: 1.33 }, { from: 1.38, to: 1.42 }],
};
const fit = (h: Heard): typeof MARKED => ({
  words: [0, 1, 2, 3].map((k) => h.words[k % h.words.length]).map((w) => ({ from: w.from, to: Math.min(w.to, w.beat + 0.2) })),
  pops: h.words.slice(0, 6).map((w) => ({ from: w.from, to: w.from + 0.05 })), splash: h.breath,
});
const HIT = 0.45;
interface Forged { sampleRate: number; hits: Float32Array[][]; patter: [Float32Array, Float32Array]; pour: [Float32Array, Float32Array]; roof: Float32Array }

function forge(d: Float32Array, sr: number, heard?: Heard | null): Forged {
  const TAKE = heard ? fit(heard) : MARKED;
  const pops = TAKE.pops.map((s) => level(cut(d, sr, s), 0.2)), splash = TAKE.splash.map((s) => level(cut(d, sr, s), 0.2)), random = dice(7);
  /** A pop landing on something hard. It is over almost at once: a longer ring, or one that rises, is a stream and not rain. */
  const drop = (hz: number, seconds: number, n: number) => {
    const size = Math.floor(seconds * 6 * sr), src = pops[n % pops.length], struck = new Float32Array(size);
    for (let i = 0; i < Math.min(size, 0.012 * sr); i += 1) struck[i] = at(src, i * 1.4) * (1 - i / (0.012 * sr));
    const rung = level(ring(struck, sr, [[hz, seconds * 3, 1], [hz * 1.73, seconds * 1.5, 0.5]]), 0.2), tick = level(struck, 0.12);
    return rung.map((x, i) => x + tick[i]);
  };
  const big = Array.from({ length: 4 }, (_, n) => drop(1250 + n * 260, 0.012, n));
  const small = Array.from({ length: 28 }, (_, n) => drop(1900 * 4.2 ** random(), 0.0015 + 0.004 * random(), n));
  /** Thousands of them, no two alike, joined end to end. A few are close and most are not. */
  const fall = (each: number, seed: number) => {
    const n = 6 * sr, out = new Float32Array(n), roll = dice(seed);
    for (let k = 0; k < each * 6; k += 1) {
      const one = small[Math.floor(roll() * small.length)], o = Math.floor(roll() * n), loud = 0.04 / (0.03 + roll()), rate = 0.8 + roll() * 0.5;
      for (let i = 0; i * rate < one.length; i += 1) out[(o + i) % n] += at(one, i * rate) * loud;
    }
    return out;
  };
  /** Drops that land right beside you bend a little instead of breaking. */
  const soft = (d: Float32Array) => d.map((x) => 0.7 * Math.tanh(x / 0.7));
  const wash = (seed: number) => scatter(splash, sr, 6, [0.45, 1], seed), blend = (a: Float32Array, b: Float32Array, k: number) => level(a, 0.1).map((x, i) => x + (b[i] ?? 0) * 0.1 * k);
  const hits: Float32Array[][] = Array.from({ length: STAGES }, () => []);
  TAKE.words.forEach((s, n) => {
    const word = cut(d, sr, s), size = Math.floor(HIT * sr), person = new Float32Array(size), object = new Float32Array(size);
    word.forEach((x, i) => { person[i] = x * Math.min(1, i / 40, (word.length - i) / 300); });
    big[n].forEach((x, i) => { if (i < size) object[i] = x; });
    // The drop breaks into three smaller ones where it lands.
    [0.045, 0.07, 0.11].forEach((late, k) => small[(n * 5 + k * 3) % small.length].forEach((x, i) => { const o = i + Math.floor(late * sr); if (o < size) object[o] += x * 0.4; }));
    steps(level(person, 0.2, punch(person, sr)), level(object, 0.13, punch(object, sr)), sr).forEach((h, k) => hits[k].push(k ? soft(h) : h));
  });
  const pour = [1, 2].map((k) => soft(thin(blend(fall(650, 90 + k), wash(40 + k), 0.22), sr, 500))) as [Float32Array, Float32Array];
  return {
    sampleRate: sr, hits, pour, patter: [soft(level(fall(55, 21), 0.06)), soft(level(fall(55, 22), 0.06))],
    // The same rain on the tin over the platform.
    roof: soft(level(ring(fall(160, 33), sr, [[830, 0.014, 1], [1570, 0.012, 1], [2690, 0.01, 1], [4130, 0.008, 1]]), 0.05)),
  };
}

export const rain: Subject<Forged> = {
  id: "rain", actor: "rain", name: "Rain", title: "This rain is a woman saying टिप टिप.",
  about: "Every drop is the small pop her lips make at the end of टिप, thousands of times over. No sound effects are used.",
  watch: "Watch her become the rain", take: "/takes/become-rain.wav", say: "टिप टिप, टप टप, टिप टिप!",
  pace: { label: "How hard it rains", min: 1.4, max: 6, step: 0.1, start: 2.6, show: (v) => (v < 2.4 ? "drizzle" : v < 4 ? "steady" : "downpour") },
  forge,
  parts: (f) => [...f.hits.flat(), ...f.patter, ...f.pour, f.roof],
  on(ctx, out, f) {
    const p = placed(ctx, out, f.sampleRate, 0.14);
    const hits = f.hits.map((stage) => stage.map((h) => p.buffer(h))), patter = p.bed(p.buffer(...f.patter)), pour = p.bed(p.buffer(...f.pour)), roof = p.bed(p.buffer(f.roof));
    return {
      beat(when, m, n) {
        const place = m.become * (STAGES - 1), k = Math.min(STAGES - 2, Math.floor(place)), part = place - k, loud = 0.8 - 0.5 * ease(0.6, 1, m.become);
        p.play(hits[k][n % 4], when, loud * Math.cos((part * Math.PI) / 2));
        p.play(hits[k + 1][n % 4], when, loud * Math.sin((part * Math.PI) / 2), 1 + ((n * 7) % 5) * 0.07 * m.become);
      },
      set(when, m) {
        const hard = Math.min(1.5, m.speed / 3.4);
        patter.setTargetAtTime(ease(0.2, 0.7, m.become) * 0.9, when, 0.15);
        pour.setTargetAtTime(ease(0.5, 1, m.become) * hard * hard * 1.35, when, 0.2);
        roof.setTargetAtTime(ease(0.4, 0.9, m.become) * hard * 0.6, when, 0.2);
        p.place(when, m);
      },
      stop: p.stop,
    };
  },
  scene: {
    seconds: 28, calls: [],
    moment: (t) => ({ become: ease(3.5, 14, t), speed: 1.8 + 1.6 * ease(4, 14, t) + 1.6 * ease(14, 19, t), side: 0, away: ease(21, 28, t) }),
  },
};
