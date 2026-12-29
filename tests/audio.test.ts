import { roundOff } from "../web/src/lib/audio/engine.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildGraph, envelope, loopSamples, speechSpans, voicedRange } from "../web/src/lib/audio/graph.ts";
import { encodeWav, inspect } from "../web/src/lib/audio/render.ts";
import { planToProject, TEMPLATES } from "../web/src/lib/project/scene.ts";
import type { Project } from "../web/src/lib/project/schema.ts";
import { closedStage, REVEAL_SECONDS, stagingAt } from "../web/src/lib/stage/staging.ts";

/** Records what the graph asks Web Audio to do. */
function fakeContext() {
  const starts: { when: number; offset: number; stop?: number; loop: boolean; rate: number }[] = [];
  const param = (v = 0) => ({ value: v, setValueAtTime(n: number) { this.value = n; }, linearRampToValueAtTime() {}, setTargetAtTime(n: number) { this.value = n; } });
  const nodes: Record<string, unknown>[] = [];
  const node = (extra = {}) => { const n = { connect: (d: unknown) => d, disconnect() { n.gone = true; }, gone: false, ...extra }; nodes.push(n); return n; };
  const gains: { gain: ReturnType<typeof param> }[] = [];
  const ctx = {
    currentTime: 0,
    createGain: () => { const g = node({ gain: param(1) }) as never as { gain: ReturnType<typeof param> }; gains.push(g); return g; },
    createPanner: () => node({ positionX: param(), positionY: param(), positionZ: param() }),
    createBiquadFilter: () => node({ frequency: param(), Q: param() }),
    createDelay: () => node({ delayTime: param() }),
    createOscillator: () => node({ frequency: param(), start() {}, stop() {} }),
    createAnalyser: () => node({ fftSize: 0 }),
    createBuffer: (_: number, length: number, sampleRate: number) => { const d = new Float32Array(length); return { duration: length / sampleRate, sampleRate, getChannelData: () => d }; },
    createBufferSource: () => {
      const rec = { when: 0, offset: 0, loop: false, rate: 1 } as (typeof starts)[number];
      const playbackRate = param(1);
      const src = node({ playbackRate, start(when: number, offset: number) { Object.assign(rec, { when, offset, rate: playbackRate.value }); starts.push(rec); }, stop(t?: number) { rec.stop ??= t; } });
      Object.defineProperty(src, "loop", { set(v: boolean) { rec.loop = v; } });
      return src;
    },
  };
  return { ctx: ctx as unknown as BaseAudioContext, starts, nodes, gains };
}
const tone = (seconds: number, rate = 1000) => { const d = Float32Array.from({ length: seconds * rate }, (_, i) => Math.sin(i)); return { duration: seconds, sampleRate: rate, getChannelData: () => d } as unknown as AudioBuffer; };

function scene(): Project {
  const p = planToProject(TEMPLATES[0].plan);
  return { ...p, clips: p.clips.map((c) => ({ ...c, assetId: "a", duration: c.loop ? c.duration : 2 })) };
}
const build = (p: Project, o: { from?: number; to?: number } = {}, buffers = new Map([["a", tone(4)]])) => {
  const f = fakeContext();
  return { ...f, graph: buildGraph(f.ctx, p, buffers, { from: 0, at: 10, destination: {} as AudioNode, ...o }) };
};

test("every clip starts on the shared clock, and seeking lands mid-clip", () => {
  const p = scene();
  const { starts } = build(p);
  assert.equal(starts.length, p.clips.length);
  const line = p.clips.find((c) => !c.loop)!;
  assert.ok(starts.some((s) => Math.abs(s.when - (10 + line.start)) < 1e-9 && Math.abs(s.stop! - (10 + line.start + 2)) < 1e-9));
  const seeked = build(p, { from: line.start + 0.5 }).starts.find((s) => !s.loop)!;
  assert.equal(seeked.when, 10);
  assert.ok(Math.abs(seeked.offset - 0.5) < 1e-9);
});

test("density layers a bed, exports stop at the region end, missing audio is reported", () => {
  const p = scene();
  const bed = p.clips.find((c) => c.loop)!;
  const heavy = { ...p, performers: p.performers.map((a) => (a.id === bed.performerId ? { ...a, density: 3 } : a)) };
  assert.equal(build(heavy).starts.filter((s) => s.loop).length, 3);
  assert.ok(build(p, { from: 1, to: 3 }).starts.every((s) => s.stop! <= 12 + 1e-9));
  assert.equal(build(p, {}, new Map()).graph.missing.length, p.clips.length);
});

test("mute and solo reach the track gain, live and without rescheduling", () => {
  const p = scene();
  const { graph, gains, starts } = build(p);
  const count = starts.length;
  const on = gains.filter((g) => g.gain.value > 0).length;
  graph.update({ ...p, performers: p.performers.map((a) => ({ ...a, mute: true })) });
  assert.equal(on - gains.filter((g) => g.gain.value > 0).length, p.performers.length);
  assert.equal(starts.length, count);
});

test("the output never passes full scale, and quiet sound is untouched", () => {
  for (const x of [0, 0.3, -0.7]) assert.equal(roundOff(x), x);
  for (const x of [0.9, 1.4, 4]) { assert.ok(roundOff(x) < 0.98 && roundOff(x) > 0.7); assert.equal(roundOff(-x), -roundOff(x)); }
});

test("stopping fades out, then releases every source", async () => {
  const { graph, nodes } = build(scene());
  graph.stop();
  await new Promise((done) => setTimeout(done, 120));
  assert.ok(nodes.filter((n) => "playbackRate" in n).every((n) => n.gone));
});

test("beds duck only under people who can be heard", () => {
  const p = scene();
  const spans = speechSpans(p);
  assert.ok(spans.length >= 1);
  spans.slice(1).forEach((s, i) => assert.ok(s[0] > spans[i][1]));
  assert.equal(speechSpans({ ...p, performers: p.performers.map((a) => ({ ...a, mute: true })) }).length, 0);
});

test("fades, loop seams and silence trimming", () => {
  const c = { duration: 2, fadeIn: 0.5, fadeOut: 0.5, gain: 1 };
  assert.deepEqual([0, 0.25, 1, 1.75, 2].map((t) => envelope(c, t)), [0, 0.5, 1, 0.5, 0]);
  const rate = 1000;
  const padded = new Float32Array(3000).map((_, i) => (i >= 1000 && i < 2000 ? 0.5 : 0));
  const r = voicedRange(padded, rate);
  assert.ok(r.start > 0.9 && r.start <= 1 && r.end >= 2 && r.end < 2.1);
  const loop = loopSamples(new Float32Array(1000).fill(0.5), rate, 1);
  assert.ok(Math.abs(loop[0] - loop[loop.length - 1]) < 0.01, "no click where the loop meets itself");
  assert.ok(loopSamples(new Float32Array(1000).fill(0.5), rate, 0.5).length > loop.length * 1.9, "low density leaves gaps");
});

test("WAV header and quality checks are right", () => {
  const audio = { sampleRate: 44100, channels: [new Float32Array([0, 0.5, -1.2]), new Float32Array([0, 0, 0])] };
  const v = new DataView(encodeWav(audio));
  assert.deepEqual([v.getUint32(0, false), v.getUint16(22, true), v.getUint32(24, true), v.getUint32(40, true)], [0x52494646, 2, 44100, 12]);
  assert.equal(v.getInt16(44 + 8, true), -32767);
  const check = inspect(audio);
  assert.equal(check.clippedSamples, 1);
  assert.equal(inspect({ sampleRate: 44100, channels: [new Float32Array(10)] }).silent, true);
});

test("the reveal is a pure function of show time and ends fully open", () => {
  const s = stagingAt(1.8, closedStage());
  assert.ok(s.spot === 1 && s.open > 0 && s.cloud === 0 && s.pigeon === 0);
  assert.ok(Object.values(stagingAt(REVEAL_SECONDS, closedStage())).every((v) => v === 1));
});
