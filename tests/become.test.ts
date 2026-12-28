import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { forgeFrom } from "../web/src/lib/audio/performance.ts";
import { listen } from "../web/src/lib/audio/listen.ts";
import { dealEngine, readTrials, scoreEngine } from "../web/src/lib/lab/engineTest.ts";
import { SOLO, SUBJECTS } from "../web/src/lib/audio/subjects.ts";
import { train } from "../web/src/lib/audio/train.ts";

const read = (take: string) => {
  const file = readFileSync(new URL(`../web/public${take}`, import.meta.url));
  return { rate: file.readUInt32LE(24), voice: Float32Array.from({ length: (file.length - 44) >> 1 }, (_, i) => file.readInt16LE(44 + i * 2) / 32768) };
};
/** 1 for a sung note, near 0 for steam. */
const voiced = (h: Float32Array, rate: number) => {
  let best = 0;
  const from = Math.floor(0.11 * rate);
  for (let lag = 40; lag < 300; lag += 1) {
    let ab = 0, a = 0, b = 0;
    for (let i = from; i < from + 1500; i += 1) { ab += h[i] * h[i + lag]; a += h[i] ** 2; b += h[i + lag] ** 2; }
    best = Math.max(best, ab / Math.sqrt(a * b));
  }
  return best;
};

for (const s of SOLO) {
  test(`${s.id}: everything comes out of the voice, so silence in is silence out`, () => {
    const { voice, rate } = read(s.take);
    expect(s.parts(s.forge(new Float32Array(voice.length), rate, listen(voice, rate))).every((p) => p.every((x) => x === 0))).toBe(true);
    const parts = s.parts(s.forge(voice, rate));
    expect(parts.every((p) => p.some((x) => x !== 0) && p.every((x) => Math.abs(x) < 2))).toBe(true);
  }, 30_000);
  test(`${s.id}: the scene starts as a person and ends as the thing`, () => {
    expect(s.scene.moment(0)).toMatchObject({ become: 0, away: 0 });
    expect(s.scene.moment(s.scene.seconds).become).toBe(1);
  });
}

test("the storm brings its three people in one after another", () => {
  const { scene } = SUBJECTS.find((s) => s.id === "storm")!;
  const early = scene.moment(10).each!, late = scene.moment(scene.seconds).each!;
  expect(early.rain!).toBeGreaterThan(early.thunder!);
  expect(early.train).toBe(0);
  expect([late.rain, late.thunder, late.train]).toEqual([1, 1, 1]);
});

test("words, breath and long notes are found without being marked", () => {
  const { voice, rate } = read("/takes/train-2.wav"), h = listen(voice, rate)!;
  expect(h.words).toHaveLength(4);
  expect(h.breath.length).toBeGreaterThan(2);
  for (const w of h.words) { expect(w.beat).toBeGreaterThanOrEqual(w.from); expect(w.to).toBeGreaterThan(w.beat); }
  expect(listen(new Float32Array(rate), rate)).toBeNull();
  // A quiet room is not a voice.
  expect(() => forgeFrom(train as never, new Float32Array(rate * 3).map((_, i) => Math.sin(i * i) * 0.002))).toThrow(/No clear voice/);
});

for (const take of ["train-2", "chai-2", "pigeon-2"]) test(`the voice in ${take} can play any part`, () => {
  const { voice } = read(`/takes/${take}.wav`);
  for (const s of SOLO) {
    const parts = s.parts(forgeFrom(s, voice));
    expect(parts.every((p) => p.every((x) => Number.isFinite(x) && Math.abs(x) < 2.5))).toBe(true);
  }
}, 30_000);

test("the listening test is balanced, and only whole answers count", () => {
  const ids = SOLO.map((s) => s.id), t = dealEngine(ids, 42);
  expect(t.map((k) => k.target).sort()).toEqual([...ids].sort());
  expect(t.filter((k) => k.made === "engine")).toHaveLength(4);
  for (const k of t) { expect(new Set(k.choices).size).toBe(4); expect(k.choices).toContain(k.target); }
  const done = t.map((k) => ({ ...k, guess: k.made === "engine" ? k.target : k.choices.find((c) => c !== k.target)!, real: k.made === "engine" ? 4 : 2 }));
  expect(scoreEngine(done)).toEqual({ engine: { answered: 4, correct: 4, real: 4 }, voice: { answered: 4, correct: 0, real: 2 } });
  expect(readTrials([...done, t[0], { ...done[0], real: 9 }, null, "x"], ids)).toHaveLength(8);
});

test("the voice leaves the train step by step", () => {
  const { voice, rate } = read(train.take), f = train.forge(voice, rate);
  const mean = f.hits.map((stage) => stage.reduce((n, h) => n + voiced(h, rate), 0) / stage.length);
  expect(mean[0]).toBeGreaterThan(0.75);
  expect(mean.at(-1)!).toBeLessThan(0.45);
  for (let i = 1; i < mean.length; i += 1) expect(mean[i]).toBeLessThan(mean[i - 1] + 0.05);
});
