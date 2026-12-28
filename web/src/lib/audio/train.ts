import { at, cut, level, pipe, punch, ring, scatter, STAGES, steps, strike } from "./become.ts";
import { hold, type Heard } from "./listen.ts";
import { ease, placed, type Subject } from "./perform.ts";

/** Ashok saying छुक छुक, स्स्स्स, धक and कूऊऊ, cut end to end. `beat` is where the vowel starts. In seconds. */
const TAKE = {
  words: [{ from: 0, to: 0.24, beat: 0.1 }, { from: 0.29, to: 0.58, beat: 0.42 }, { from: 0.63, to: 0.85, beat: 0.725 }, { from: 0.9, to: 1.18, beat: 1.01 }],
  breath: [{ from: 1.23, to: 1.35 }, { from: 1.4, to: 1.49 }, { from: 1.54, to: 1.61 }],
  hiss: { from: 1.66, to: 2.03 }, knock: { from: 2.08, to: 2.16 }, call: { from: 2.21, to: 6.36 },
};

const fit = (h: Heard): typeof TAKE => ({ words: h.words.slice(0, 4), breath: h.breath, hiss: h.breath[0], knock: h.knock, call: h.held });
const LEAD = 0.1;
const HIT = 0.6;
interface Forged {
  sampleRate: number;
  /** `hits[stage][n]`: the same beat, from the person (stage 0) to the train (last stage). */
  hits: Float32Array[][];
  call: { person: Float32Array; object: Float32Array };
  steam: [Float32Array, Float32Array];
  rumble: Float32Array;
  knock: Float32Array;
}

/** One beat of the engine: a burst of steam up a chimney, with the weight of the piston under it. */
function chuff(sr: number, word: Float32Array, beat: number, air: { low: Float32Array; mid: Float32Array; high: Float32Array }, n: number): Float32Array {
  const size = Math.floor(HIT * sr), out = new Float32Array(size), skip = Math.floor(n * 0.71 * sr), strong = n % 4 === 0 ? 1.25 : 1 - (n % 3) * 0.07;
  for (let i = 0; i < size; i += 1) {
    const t = i / sr - LEAD, o = i + skip;
    const blast = air.low[o] * strike(t, 0.006, 0.085 * strong) * 0.9 + air.mid[o] * strike(t, 0.004, 0.07) * 0.8 + air.high[o] * strike(t, 0.002, 0.045) * 0.42;
    const leak = air.mid[o] * strike(t, 0.03, 0.17) * 0.1 + air.high[o] * (t < 0 ? Math.exp(t / 0.03) * 0.03 : strike(t, 0.02, 0.2) * 0.05);
    const piston = at(word, (beat + 0.02) * sr + Math.max(0, t) * sr * 0.27) * strike(t, 0.004, 0.035) * 1.5;
    out[i] = blast + leak + piston;
  }
  return pipe(out, sr, 118 + (n % 4) * 5, 0.34).map((x) => Math.tanh(x * 0.55 * strong));
}

function forge(d: Float32Array, sr: number, heard?: Heard | null): Forged {
  const r = heard ? fit(heard) : TAKE;
  const breath = r.breath.map((s) => level(cut(d, sr, s), 0.2)), hiss = [level(cut(d, sr, r.hiss), 0.2)];
  const air = { low: scatter(breath, sr, 4, [0.045, 0.16], 11), mid: scatter(breath, sr, 4, [0.18, 0.5], 23), high: scatter([...breath, ...hiss], sr, 4, [0.7, 1], 37) };
  const count = 4;
  const hits: Float32Array[][] = Array.from({ length: STAGES }, () => []);
  for (let n = 0; n < count; n += 1) {
    const w = r.words[n % r.words.length], word = level(cut(d, sr, w), 0.2), beat = w.beat - w.from;
    const person = new Float32Array(Math.floor(HIT * sr)), late = Math.floor((LEAD - beat) * sr), end = word.length;
    word.forEach((x, i) => { if (i + late >= 0 && i + late < person.length) person[i + late] = x * Math.min(1, i / 60, (end - i) / 400); });
    const puff = chuff(sr, word, beat, air, n), object = level(puff, 0.26 * (n === 0 ? 1.2 : 1 - (n % 3) * 0.08), punch(puff, sr));
    const spoken = level(person, 0.22, punch(person, sr));
    steps(spoken, object, sr).forEach((h, s) => hits[s].push(h));
  }
  const sung = level(hold(cut(d, sr, r.call), Math.floor(4 * sr)), 0.2);
  const long = Math.floor(2.3 * sr), swell = (t: number, T: number) => Math.min(1, t / 0.07) * Math.min(1, Math.max(0, T - t) / 0.35);
  const person = Float32Array.from({ length: long }, (_, i) => at(sung, i) * swell(i / sr, long / sr));
  // Three whistles in one casting: each is the same call at its own size, scooping up as the steam arrives.
  const object = new Float32Array(long);
  [[1, 1], [1.26, 0.8], [1.5, 0.7]].forEach(([size, gain], v) => {
    let pos = v * 0.11 * sr;
    for (let i = 0; i < long; i += 1) {
      const t = i / sr;
      pos += size * (1 - 0.09 * Math.exp(-t / 0.06) - 0.05 * Math.max(0, t - 1.95));
      object[i] += at(sung, pos) * gain;
    }
  });
  for (let i = 0; i < long; i += 1) object[i] = Math.tanh((object[i] + air.high[i] * 0.035 + air.mid[i] * 0.03) * 1.6) * swell(i / sr, long / sr);
  // Two knocks close together, on iron: a wheel crossing a joint in the rail.
  const tap = level(cut(d, sr, r.knock), 0.3), knock = new Float32Array(Math.floor(0.5 * sr));
  for (const [when, gain] of [[0, 1], [0.13, 0.7]]) for (let i = 0; i < 0.05 * sr; i += 1) knock[i + Math.floor(when * sr)] += at(tap, i * 0.55) * gain * strike(i / sr, 0.001, 0.012);
  const iron = ring(knock, sr, [[92, 0.07, 4], [311, 0.09, 4], [742, 0.13, 2], [1630, 0.1, 1], [2890, 0.07, 0.5]]);
  return {
    sampleRate: sr, hits,
    call: { person: level(person, 0.13), object: level(object, 0.13) },
    steam: [level(scatter(hiss, sr, 5, [0.5, 1], 51), 0.1), level(scatter(hiss, sr, 5, [0.5, 1], 67), 0.1)],
    rumble: level(pipe(scatter(breath, sr, 5, [0.012, 0.05], 83), sr, 47, 0.5), 0.1),
    knock: level(iron, 0.16, punch(iron, sr)),
  };
}

export const train: Subject<Forged> = {
  id: "train", actor: "train", name: "Train", title: "This train is a man saying छुक छुक.",
  about: "The steam, wheels and whistle are all cut from one Bulbul voice. No sound effects are used.",
  watch: "Watch him become a train", take: "/takes/become-train.wav", call: "Whistle", say: "छुक छुक, छुक छुक, स्स्स्स, कूऊऊ!",
  pace: { label: "Speed", min: 1.4, max: 6.5, step: 0.1, start: 2.4, show: (v) => `${v.toFixed(1)} beats a second` },
  forge,
  parts: (f) => [...f.hits.flat(), f.call.person, f.call.object, ...f.steam, f.rumble, f.knock],
  on(ctx, out, f) {
    const p = placed(ctx, out, f.sampleRate, 0.22);
    const hits = f.hits.map((stage) => stage.map((h) => p.buffer(h))), knock = p.buffer(f.knock), calls = [p.buffer(f.call.person), p.buffer(f.call.object)];
    const steam = p.bed(p.buffer(...f.steam)), rumble = p.bed(p.buffer(f.rumble));
    return {
      beat(when, m, n) {
        const place = m.become * (STAGES - 1), k = Math.min(STAGES - 2, Math.floor(place)), part = place - k;
        // Fast engines puff more lightly, or the beats would pile up.
        const loud = Math.min(1, (3.4 / m.speed) ** 0.35 * 0.95);
        p.play(hits[k][n % hits[k].length], when - LEAD, loud * Math.cos((part * Math.PI) / 2));
        p.play(hits[k + 1][n % hits[k].length], when - LEAD, loud * Math.sin((part * Math.PI) / 2));
        if (n % 4 === 2) p.play(knock, when + 0.31 / m.speed, 0.55 * ease(0.45, 1, m.become), 0.96 + (n % 3) * 0.04);
      },
      call(when, m) {
        p.play(calls[0], when, 0.9 * Math.cos((m.become * Math.PI) / 2));
        p.play(calls[1], when, 0.9 * Math.sin((m.become * Math.PI) / 2));
      },
      set(when, m) {
        steam.setTargetAtTime(0.09 * ease(0.3, 1, m.become), when, 0.08);
        rumble.setTargetAtTime(0.32 * ease(0.3, 1, m.become), when, 0.08);
        p.place(when, m);
      },
      stop: p.stop,
    };
  },
  scene: {
    seconds: 30, calls: [10.2, 17.5],
    moment: (t) => ({ become: ease(4, 13, t), speed: 1.9 + 0.9 * ease(4, 13, t) + 3.4 * ease(13, 25, t), side: -0.15 + 0.95 * ease(19, 28, t), away: ease(20, 30, t) }),
  },
};
