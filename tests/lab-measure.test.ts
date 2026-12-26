import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bursts, expectedRepeats, measure, syllables } from "../web/src/lib/lab/measure.ts";
import { spectrogram } from "../web/src/lib/lab/fft.ts";
import { planJobs, retryJobs } from "../web/src/lib/lab/plan.ts";
import { feedbackMarkdown } from "../web/src/lib/lab/feedback.ts";
import { upgradeRun, type Experiment } from "../web/src/lib/lab/experiments.ts";

const RATE = 24_000;
/** A buzzy tone, closer to a voice than a sine. */
const tone = (hz: number, seconds: number, gain = 0.4) =>
  Float32Array.from({ length: Math.round(RATE * seconds) }, (_, i) => gain * [1, 2, 3, 4].reduce((s, k) => s + Math.sin((2 * Math.PI * hz * k * i) / RATE) / (2 * k), 0));
const join = (...parts: Float32Array[]) => Float32Array.from(parts.flatMap((p) => [...p]));
const quiet = (s: number) => new Float32Array(Math.round(RATE * s));

test("pitch is found within 2% from a low to a high voice, without octave errors", () => {
  for (const hz of [90, 140, 220, 330]) {
    const f0 = measure(tone(hz, 0.8), RATE).f0!;
    assert.ok(Math.abs(f0.median / hz - 1) < 0.02, `${hz} read as ${f0.median}`);
    assert.ok(f0.semitones < 0.5);
  }
  let s = 7;
  const noise = Float32Array.from({ length: RATE }, () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 0.6);
  assert.equal(measure(noise, RATE).f0, null, "noise has no pitch");
});

test("silence, pauses and clipping are counted, and an empty clip does not crash", () => {
  const m = measure(join(quiet(0.5), tone(200, 0.5), quiet(0.4), tone(200, 0.5), quiet(0.1)), RATE);
  assert.equal(m.pauses.length, 1);
  assert.ok(Math.abs(m.pauses[0].from - 1) < 0.03 && Math.abs(m.pauses[0].to - 1.4) < 0.03);
  assert.ok(Math.abs(m.silenceRatio - 0.5) < 0.03);
  assert.equal(m.clipped, 0);
  assert.ok(measure(tone(200, 0.2).map((v) => Math.max(-1, Math.min(1, v * 9))), RATE).clipped > 100);
  assert.equal(measure(quiet(0.3), RATE).f0, null);
  assert.equal(measure(new Float32Array(0), RATE).voiced, 0);
});

test("repeated syllables: count, evenness, and what the script asked for", () => {
  const beat = (gap: number, g = 0.4) => join(tone(180, 0.09, g), quiet(gap));
  const even = bursts(join(...Array.from({ length: 6 }, () => beat(0.12))), RATE);
  assert.equal(even.count, 6);
  assert.ok(even.spacing! < 0.05);
  const uneven = bursts(join(beat(0.1), beat(0.4), beat(0.1), beat(0.5, 0.15), beat(0.1)), RATE);
  assert.equal(uneven.count, 5);
  assert.ok(uneven.spacing! > 0.3 && uneven.level! > 0.15);
  assert.equal(expectedRepeats("टिप टिप टिप टिप।"), 4);
  assert.equal(expectedRepeats("गरम चाय"), 1);
  assert.deepEqual(["गरम चाय", "प्लेटफ़ॉर्म", "the late train", "PNR 4521"].map(syllables), [3, 3, 3, null]);
});

test("the spectrogram puts a tone in the right row", () => {
  const s = spectrogram(tone(1000, 0.5), RATE);
  const col = s.cells.slice(s.bins * 30, s.bins * 31);
  const at = col.indexOf(Math.max(...col));
  assert.ok(Math.abs((at / s.bins) * s.topHz - 1000) < 40);
});

const run = (o: Partial<Experiment>): Experiment => ({
  id: "1", category: "foley", text: "टिप टिप", model: "bulbul:v4-flash", speaker: "a", language: "hi-IN", settings: { pitch: 0, pace: 1, loudness: 1, temperature: 0.6 }, trial: 1, at: "2026-12-26T10:00:00Z",
  requestId: "req-9", ok: true, error: null, cached: false, retries: 0, latencyMs: 400, seconds: 1, rating: null, failure: null, notes: "", ...o,
});

test("a batch counts exactly what it sends, reuses finished work and retries in place", () => {
  const { id: _, trial: __, ...job } = run({});
  const done = [run({}), run({ id: "2", trial: 2, ok: false, error: "down" })];
  const fresh = planJobs([job, { ...job, text: "छप" }], done, 2, true);
  assert.equal(fresh.reused.length, 1);
  assert.deepEqual(fresh.run.map((j) => [j.text, j.trial]), [["टिप टिप", 3], ["छप", 1], ["छप", 2]]);
  assert.equal(planJobs([job, job], [], 1, true).run.length, 1, "the same request is never sent twice");
  assert.deepEqual(retryJobs(done).map((j) => [j.id, j.trial]), [["2", 2]]);
});

test("the Foley library is complete and unique", () => {
  const items = JSON.parse(readFileSync(new URL("../content/foley.json", import.meta.url), "utf8")) as { id: string; category: string; scripts: { text: string; language: string }[] }[];
  assert.equal(new Set(items.map((i) => i.id)).size, items.length);
  assert.equal(new Set(items.map((i) => i.category)).size, 6);
  assert.ok(items.every((i) => i.scripts.length >= 2 && i.scripts.every((s) => s.text.length <= 500 && ["hi-IN", "en-IN"].includes(s.language))));
});

test("a feedback report is reproducible, honest about repeats, and redacts", () => {
  const bad = run({ failure: "missing syllables", notes: "Second tip is gone", problem: { from: 0.4, to: 0.6, expected: "two tips", suggestion: "" } });
  const all = [bad, run({ id: "2", trial: 2, failure: "missing syllables" }), run({ id: "3", trial: 3 })];
  const open = feedbackMarkdown(bad, all, { text: false, notes: false, requestId: false });
  for (const part of ["टिप टिप", "0.40 s and 0.60 s", "req-9", "1 of 2 got the same label", "temperature 0.6", "two tips"]) assert.ok(open.includes(part), part);
  const shut = feedbackMarkdown(bad, [bad], { text: true, notes: true, requestId: true });
  for (const part of ["टिप टिप", "Second tip", "req-9", "two tips"]) assert.ok(!shut.includes(part), part);
  assert.match(shut, /Not repeated yet/);
  assert.equal(upgradeRun(run({ failure: "drops repeats" })).failure, "missing syllables");
});
