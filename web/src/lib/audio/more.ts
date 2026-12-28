import { at, cut, dice, level, pipe, punch, ring, scatter, STAGES, steps, strike, thin } from "./become.ts";
import { fromKit, type Kit } from "./kit.ts";
import { hold, listen, type Heard } from "./listen.ts";
import { ease } from "./perform.ts";

const need = (d: Float32Array, sr: number, heard?: Heard | null): Heard => {
  const h = heard ?? listen(d, sr);
  if (!h) throw new Error("Nothing was heard in that recording.");
  return h;
};
/** A word on its own, faded at both ends, in a space of its own. */
const spoken = (d: Float32Array, sr: number, from: number, to: number, seconds: number) => {
  const word = cut(d, sr, { from, to }), out = new Float32Array(Math.floor(seconds * sr));
  word.forEach((x, i) => { if (i < out.length) out[i] = x * Math.min(1, i / 60, (word.length - i) / 500); });
  return out;
};
const soft = (d: Float32Array) => d.map((x) => 0.8 * Math.tanh(x / 0.8));
/** Every stage of every beat, all equally loud where a small speaker can hear them. */
const build = (sr: number, pairs: [Float32Array, Float32Array][], want: [number, number], count = STAGES) => {
  const hits: Float32Array[][] = Array.from({ length: count }, () => []), heard = (d: Float32Array, k: number) => soft(level(d, k, punch(thin(d, sr, 180), sr)));
  for (const [person, object] of pairs) steps(heard(person, want[0]), heard(object, want[1]), sr, count).forEach((h, s) => hits[s].push(soft(h)));
  return hits;
};
const breathOf = (d: Float32Array, sr: number, h: Heard) => h.breath.map((s) => level(cut(d, sr, s), 0.2));

export const horse = fromKit({
  id: "horse", name: "Horse", title: "This horse is a man saying खट खट.",
  about: "Each hoof is the click of his tongue on the ट, ringing the way a hollow hoof does on stone. No sound effects are used.",
  watch: "Watch him become a horse", take: "/takes/become-horse.wav", say: "खट खट, खट खट, खट खट!",
  pace: { label: "Speed", min: 1.6, max: 7, step: 0.1, start: 2.6, show: (v) => (v < 3 ? "walk" : v < 5 ? "trot" : "gallop") },
  room: 0.12, loud: () => 0.95, bed: () => 0,
  // At a gallop three hooves land close together and then all four are in the air.
  late: (n, m) => [0, -0.22, -0.44, -0.3][n % 4] * ease(4.2, 6, m.speed) * m.become,
  forge(d, sr, heard) {
    const h = need(d, sr, heard);
    return {
      sampleRate: sr, beds: [],
      hits: build(sr, [0, 1, 2, 3].map((n) => {
        const w = h.words[n % h.words.length], click = level(cut(d, sr, { from: w.from, to: w.from + 0.06 }), 0.2), size = Math.floor(0.42 * sr), hit = new Float32Array(size), near = [1, 1.13, 0.9, 1.06][n];
        for (let i = 0; i < 0.03 * sr; i += 1) hit[i] = at(click, i * 0.8) * strike(i / sr, 0.0006, 0.005);
        const hollow = ring(hit, sr, [[330 * near, 0.09, 3], [760 * near, 0.075, 4], [1310 * near, 0.05, 2.2], [2240 * near, 0.03, 1]]);
        // The stone under it: grit, a moment after the hoof.
        const grit = hollow.map((x, i) => x + hit[i] * 0.05 + at(click, i * 1.6) * strike(i / sr - 0.012, 0.003, 0.012) * 0.02);
        return [spoken(d, sr, w.from, w.to, 0.42), grit];
      }), [0.24, 0.22]),
    };
  },
  scene: { seconds: 26, calls: [], moment: (t) => ({ become: ease(3, 10, t), speed: 2.1 + 1.6 * ease(8, 13, t) + 2.7 * ease(13, 18, t), side: -0.5 * ease(4, 10, t) + 1.3 * ease(12, 25, t), away: ease(20, 26, t) }) },
});

export const heart = fromKit({
  id: "heart", name: "Heartbeat", title: "This heartbeat is a man saying धक धक.",
  about: "His धक, slowed until the vowel turns into the push of a chest. No sound effects are used.",
  watch: "Watch him become a heart", take: "/takes/become-heart.wav", say: "धक धक, धक धक, धक धक!",
  pace: { label: "Pulse", min: 1.8, max: 5.4, step: 0.1, start: 2.2, show: (v) => `${Math.round(v * 30)} beats a minute` },
  room: 0.05, loud: () => 1, bed: (m) => 0.5 * ease(0.4, 1, m.become),
  // Two sounds to a beat, close together, then the rest.
  late: (n, m) => (n % 2 ? -0.38 * m.become : 0),
  forge(d, sr, heard) {
    const h = need(d, sr, heard);
    return {
      sampleRate: sr,
      hits: build(sr, [0, 1].map((n) => {
        const w = h.words[n % h.words.length], word = level(cut(d, sr, { from: w.beat, to: w.to }), 0.2), size = Math.floor(0.42 * sr), out = new Float32Array(size);
        const slow = n ? 0.46 : 0.33;
        for (let i = 0; i < size; i += 1) { const t = i / sr; out[i] = Math.tanh(at(word, i * slow * (1 - 0.25 * Math.min(1, t / 0.12))) * strike(t, 0.007, n ? 0.045 : 0.075) * 5); }
        let one = 0, two = 0;
        const chest = out.map((x) => { one += (x - one) * 0.13; two += (one - two) * 0.13; return two; });
        return [spoken(d, sr, w.from, w.to, 0.42), pipe(chest, sr, 74, 0.25)];
      }), [0.24, 0.2]),
      // Blood going past the ear.
      beds: [[level(scatter(breathOf(d, sr, h), sr, 5, [0.05, 0.14], 9), 0.035)]],
    };
  },
  scene: { seconds: 26, calls: [], moment: (t) => ({ become: ease(3, 10, t), speed: 2.1 + 2.6 * ease(12, 20, t), side: 0, away: 0.8 * ease(23, 26, t) }) },
});

/** A long sound with a shape of its own, a few seconds from end to end. */
const LONG = 4.2;
const passing = (t: number, up: number, down: number) => ease(0, up, t) * (1 - ease(LONG - down, LONG, t));

export const wind = fromKit({
  id: "wind", actor: "wind", name: "Wind", title: "This wind is a woman saying हूऊऊ.",
  about: "The gusts are the breath before her हू, and the whistle in them follows her own note. No sound effects are used.",
  watch: "Watch her become the wind", take: "/takes/become-wind.wav", say: "हूऊऊऊ, हूऊऊऊ!",
  pace: { label: "How strong", min: 0.25, max: 0.7, step: 0.01, start: 0.36, show: (v) => (v < 0.38 ? "breeze" : v < 0.55 ? "windy" : "gale") },
  room: 0.2, loud: (m) => 0.7 + 0.6 * m.speed, bed: (m) => ease(0.2, 1, m.become) * (0.35 + 1.5 * m.speed),
  forge(d, sr, heard) {
    const h = need(d, sr, heard), breath = breathOf(d, sr, h), size = Math.floor(LONG * sr), air = scatter(breath, sr, LONG + 2, [0.12, 0.5], 5), top = scatter(breath, sr, LONG + 2, [0.6, 1], 8);
    const pairs = [0, 1, 2].map((n): [Float32Array, Float32Array] => {
      const w = h.words[n % h.words.length], long = Math.min(1.1, Math.max(0.5, h.held.to - h.held.from)), note = level(hold(cut(d, sr, h.held), size), 0.2), out = new Float32Array(size);
      // Two narrow gaps that the wind finds, their notes sliding as it rises and falls.
      const s = [[0, 0], [0, 0]];
      for (let i = 0; i < size; i += 1) {
        const t = i / sr, gust = passing(t, 1.5, 1.9) * (0.75 + 0.25 * Math.sin(t * (2.1 + n * 0.7) + n)), x = air[(i + n * 7000) % air.length];
        let y = x * gust * 0.7 + top[(i + n * 9000) % top.length] * gust ** 2 * 0.12 + at(note, i * 0.5) * gust ** 2 * 0.06;
        [[430 + n * 60, 1], [890 + n * 90, 0.5]].forEach(([hz, g], k) => {
          const r = 0.9965, a = 2 * r * Math.cos((2 * Math.PI * hz * (0.75 + 0.5 * gust)) / sr), v = x * (1 - r) * 5 + a * s[k][0] - r * r * s[k][1];
          s[k][1] = s[k][0]; s[k][0] = v;
          y += v * g * gust;
        });
        out[i] = y;
      }
      return [spoken(d, sr, w.from, Math.min(w.from + long, w.beat + long), LONG), out];
    });
    return { sampleRate: sr, hits: build(sr, pairs, [0.26, 0.22], 5), beds: [[level(scatter(breath, sr, 6, [0.08, 0.34], 41), 0.05), level(scatter(breath, sr, 6, [0.08, 0.34], 47), 0.05)]] };
  },
  scene: { seconds: 28, calls: [], moment: (t) => ({ become: ease(3, 13, t), speed: 0.34 + 0.3 * ease(12, 20, t), side: 0.55 * Math.sin(t * 0.5) * ease(6, 12, t), away: 0.8 * ease(23, 28, t) }) },
});

export const sea = fromKit({
  id: "sea", name: "Sea", title: "This sea is a man saying स्स्स्स.",
  about: "Every wave is his one hiss, slowed down for the weight of the water and left as it was for the foam. No sound effects are used.",
  watch: "Watch him become the sea", take: "/takes/become-sea.wav", say: "श्श्श्शूऊऊ, श्श्श्श्श!",
  pace: { label: "Waves", min: 0.2, max: 0.5, step: 0.01, start: 0.28, show: (v) => `one every ${(1 / v).toFixed(1)} seconds` },
  room: 0.06, loud: () => 1, bed: (m) => ease(0.2, 1, m.become),
  forge(d, sr, heard) {
    const h = need(d, sr, heard), breath = breathOf(d, sr, h), size = Math.floor(LONG * sr);
    const deep = scatter(breath, sr, LONG + 2, [0.03, 0.12], 3), body = scatter(breath, sr, LONG + 2, [0.15, 0.45], 6), foam = scatter(breath, sr, LONG + 2, [0.6, 1], 12), roll = dice(4);
    const fizz = foam.map((x, i) => x * (0.5 + 0.9 * Math.abs(at(body, i * 0.05))));
    const pairs = [0, 1, 2].map((n): [Float32Array, Float32Array] => {
      const w = h.words[0], from = Math.min(h.breath[0].from, w.from), o = Math.floor(roll() * sr), breaks = 1.35 + n * 0.12;
      const out = Float32Array.from({ length: size }, (_, i) => {
        // It gathers, falls over, and then runs back down the sand.
        const t = i / sr, gather = ease(0, breaks, t) * (1 - ease(breaks, breaks + 0.9, t)), fall = strike(t - breaks + 0.1, 0.09, 0.55), back = ease(breaks, breaks + 0.5, t) * (1 - ease(breaks + 0.8, LONG, t));
        return deep[i + o] * (gather * 0.5 + fall * 0.9) + body[i + o] * (gather * 0.3 + fall * 0.8 + back * 0.12) + fizz[i + o] * (fall * 0.35 + back * 0.32);
      });
      return [spoken(d, sr, from, Math.min(from + 1.1, d.length / sr), LONG), out];
    });
    return { sampleRate: sr, hits: build(sr, pairs, [0.24, 0.24], 5), beds: [[level(scatter(breath, sr, 6, [0.06, 0.3], 71), 0.022), level(scatter(breath, sr, 6, [0.06, 0.3], 77), 0.022)]] };
  },
  scene: { seconds: 28, calls: [], moment: (t) => ({ become: ease(3, 13, t), speed: 0.32, side: 0, away: 0.7 * ease(23, 28, t) }) },
});

export const cooker = fromKit({
  id: "cooker", name: "Pressure cooker", title: "This pressure cooker is a man saying सीईईई.",
  about: "His स्स्स is the steam, and his सीईई, sped up, is the whistle that means the dal is ready. No sound effects are used.",
  watch: "Watch him become a cooker", take: "/takes/become-cooker.wav", call: "Whistle", say: "स्स्स्स, सीईईईई!",
  pace: { label: "Heat", min: 2, max: 9, step: 0.1, start: 4, show: (v) => (v < 4 ? "low" : v < 7 ? "medium" : "high") },
  room: 0.12, loud: (m) => 0.55 - 0.15 * m.become, bed: (m, i) => ease(0.2, 0.9, m.become) * (i ? 0.5 : 0.25 + m.speed * 0.14),
  forge(d, sr, heard): Kit {
    const h = need(d, sr, heard), breath = breathOf(d, sr, h), random = dice(8), size = Math.floor(0.3 * sr);
    const pairs = Array.from({ length: 4 }, (_, n): [Float32Array, Float32Array] => {
      // The weight on top rattling, twice, not evenly.
      const w = h.words[n % h.words.length], tap = level(cut(d, sr, h.knock), 0.2), hit = new Float32Array(size), gap = 0.05 + random() * 0.05;
      for (const [when, gain] of [[0, 1], [gap, 0.6]]) for (let i = 0; i < 0.02 * sr; i += 1) hit[i + Math.floor(when * sr)] += at(tap, i * 1.2) * gain * strike(i / sr, 0.0005, 0.004);
      return [spoken(d, sr, w.from, Math.min(w.to, w.beat + 0.22), 0.3), ring(hit, sr, [[1720 + n * 40, 0.06, 1], [3110 + n * 60, 0.05, 1], [4870, 0.03, 0.6]])];
    });
    const long = Math.floor(2.6 * sr), sung = level(hold(cut(d, sr, h.held), Math.floor(9 * sr)), 0.2), jet = scatter(breath, sr, 3, [0.7, 1], 15), T = 2.6;
    const person = Float32Array.from({ length: long }, (_, i) => at(sung, i) * Math.min(1, i / 900) * (1 - ease(1.2, 1.7, i / sr)));
    let pos = 0;
    const whistle = Float32Array.from({ length: long }, (_, i) => {
      const t = i / sr, open = ease(0, 0.35, t) * (1 - ease(T - 0.7, T, t));
      pos += 2.6 * (0.8 + 0.2 * ease(0, 0.4, t) - 0.25 * ease(T - 0.6, T, t));
      return Math.tanh((at(sung, pos % (sung.length - 2)) * 0.9 * open + jet[i] * 0.55 * open) * 1.8);
    });
    return {
      sampleRate: sr, hits: build(sr, pairs, [0.2, 0.1]), call: [soft(level(person, 0.15)), soft(level(thin(whistle, sr, 420), 0.16))],
      beds: [[level(scatter(breath, sr, 5, [0.6, 1], 51), 0.05), level(scatter(breath, sr, 5, [0.6, 1], 57), 0.05)], [level(ring(scatter(breath, sr, 5, [0.05, 0.2], 61), sr, [[210, 0.03, 1], [430, 0.02, 1]]), 0.05)]],
    };
  },
  scene: { seconds: 26, calls: [1.6, 11.5, 16, 20.5], moment: (t) => ({ become: ease(3.5, 10.5, t), speed: 2.4 + 5 * ease(8, 20, t), side: 0, away: 0.8 * ease(23.4, 26, t) }) },
});
