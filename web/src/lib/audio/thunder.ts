import { at, cut, dice, level, punch, scatter, steps, strike, thin } from "./become.ts";
import type { Heard } from "./listen.ts";
import { ease, placed, type Subject } from "./perform.ts";

/** Mukul saying गड़ गड़ धड़ाम, then Ashok rolling घरररर and cracking कड़. In seconds; `bang` is where धड़ाम lands. */
const MARKED = { phrase: { from: 0, to: 2.1 }, bang: 1.34, roll: { from: 2.15, to: 4.35 }, crack: { from: 4.4, to: 4.58 } };
/** The loudest word is the bang, with whatever was said just before it. */
const fit = (h: Heard): typeof MARKED => {
  const from = Math.max(h.words[0].from, h.loudest.beat - 1.34);
  return { phrase: { from, to: Math.min(from + 2.1, h.loudest.to + 0.4) }, bang: h.loudest.beat - from, roll: h.held, crack: { from: h.knock.from, to: h.knock.from + 0.18 } };
};
const COUNT = 5;
const LONG = 7.5;
interface Forged { sampleRate: number; strikes: Float32Array[][]; far: Float32Array }

function forge(d: Float32Array, sr: number, heard?: Heard | null): Forged {
  const TAKE = heard ? fit(heard) : MARKED;
  const phrase = level(cut(d, sr, TAKE.phrase), 0.2), roll = level(cut(d, sr, TAKE.roll), 0.2), crack = level(cut(d, sr, TAKE.crack), 0.2);
  const deep = scatter([phrase, roll], sr, LONG, [0.05, 0.17], 5), body = scatter([roll], sr, LONG, [0.16, 0.5], 9), tear = scatter([crack], sr, LONG, [0.5, 1], 13);
  const person = new Float32Array(Math.floor(LONG * sr));
  phrase.forEach((x, i) => { person[i] = x * Math.min(1, i / 60, (phrase.length - i) / 800); });
  // How his tongue flutters on the र. Slowed down, it is how the sky does.
  const flutter = new Float32Array(roll.length);
  let slow = 0;
  roll.forEach((x, i) => { slow += (Math.abs(x) - slow) * 0.008; flutter[i] = slow; });
  const most = Math.max(...flutter) || 1;
  // As loud as it is on a small speaker, which plays nothing of the deepest part. Peaks bend instead of breaking.
  const audible = (d: Float32Array, want: number, deepest: number) => {
    const high = thin(d, sr, 260), k = want / (punch(high, sr) || 1);
    return d.map((x, i) => Math.tanh((high[i] + (x - high[i]) * deepest) * k));
  };
  const strikes: Float32Array[][] = Array.from({ length: COUNT }, () => []);
  for (const seed of [3, 17]) {
    const random = dice(seed), out = new Float32Array(person.length);
    // Lightning is miles long, so its far end is heard later: one bang, then a crowd of late ones.
    const claps = [[0, 1.1, 0.3], [0.13, 0.7, 0.22]].concat(Array.from({ length: 8 }, (_, k) => [0.4 + k * 0.42 + random() * 0.35, (0.75 - k * 0.07) * (0.6 + random() * 0.6), 0.35 + random() * 0.55]));
    const snaps = Array.from({ length: 26 }, (_, k) => ({ t: -0.09 + 0.3 * (k / 26) ** 1.6 + random() * 0.012, rate: 0.5 + random() * 1.1, gain: (0.4 + random()) * (1 - k / 34) }));
    let one = 0, two = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / sr - TAKE.bang;
      const swell = claps.reduce((s, [when, gain, long]) => s + gain * strike(t - when, when ? 0.05 : 0.004, long), 0);
      const shake = 0.35 + (0.9 * at(flutter, (Math.max(0, t) * 0.42 * sr) % (roll.length - 2))) / most;
      const before = t < 0 ? 0.12 * Math.min(1, i / sr) : 0;
      let y = deep[i] * (swell + before) * 1.05 * shake + body[i] * swell * 1.1 * shake * Math.exp(-Math.max(0, t) / 3.2) + tear[i] * strike(t, 0.002, 0.11) * 1.1;
      for (const s of snaps) { const from = (t - s.t) * sr * s.rate; if (from >= 0 && from < 0.03 * sr) y += at(crack, from) * s.gain * 2.4 * (1 - from / (0.03 * sr)); }
      // Air takes the top off what has come furthest.
      const open = Math.min(0.75, 0.09 + 0.66 * Math.exp(-Math.max(0, t) / 0.8));
      one += (y - one) * open;
      two += (one - two) * Math.min(1, open * 1.6);
      out[i] = Math.tanh(two * 0.8) * Math.min(1, (LONG - i / sr) / 1.2);
    }
    steps(audible(person, 0.38, 0.22), audible(out, 0.42, 0.3), sr, COUNT).forEach((h, k) => strikes[k].push(h));
  }
  return { sampleRate: sr, strikes, far: level(scatter([roll, phrase], sr, 6, [0.04, 0.1], 29), 0.08) };
}

export const thunder: Subject<Forged> = {
  id: "thunder", actor: "thunder", name: "Thunder", title: "This thunder is a man saying गड़ गड़ धड़ाम.",
  about: "One Bulbul voice says it and another rolls the घरररर inside it. No sound effects are used.",
  watch: "Watch him become thunder", take: "/takes/become-thunder.wav", call: "Strike now", say: "गड़ गड़ धड़ाम, घर्रर्रर्र!",
  pace: { label: "How often", min: 0.1, max: 0.32, step: 0.01, start: 0.17, show: (v) => `every ${Math.round(1 / v)} seconds` },
  forge,
  parts: (f) => [...f.strikes.flat(), f.far],
  on(ctx, out, f) {
    const p = placed(ctx, out, f.sampleRate, 0.3), strikes = f.strikes.map((stage) => stage.map((s) => p.buffer(s))), far = p.bed(p.buffer(f.far));
    // A strike is long, so all its stages run together and the slider fades between them while it rolls.
    let rolling: { until: number; gains: AudioParam[] }[] = [], count = 0;
    const share = (k: number, become: number) => { const off = Math.abs(become * (COUNT - 1) - k); return off >= 1 ? 0 : Math.cos((off * Math.PI) / 2); };
    const bang = (when: number, become: number) => {
      const gains = strikes.map((stage) => p.play(stage[count % 2], when, 0.02)!);
      gains.forEach((g, k) => g.setValueAtTime(share(k, become), when));
      rolling = [...rolling.filter((r) => r.until > when), { until: when + LONG, gains }];
      count += 1;
    };
    return {
      beat: (when, m) => bang(when, m.become),
      call: (when, m) => bang(when, m.become),
      set(when, m) {
        for (const r of rolling) r.gains.forEach((g, k) => g.setTargetAtTime(share(k, m.become), when, 0.06));
        far.setTargetAtTime(0.35 * ease(0.4, 1, m.become), when, 0.3);
        p.place(when, m);
      },
      stop: p.stop,
    };
  },
  scene: { seconds: 31, calls: [], moment: (t) => ({ become: ease(3, 15.5, t), speed: 0.17, side: 0.25 * ease(16, 26, t), away: 0.55 * ease(20, 27, t) }) },
};
