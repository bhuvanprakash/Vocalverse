import { addFinish, addRoom } from "./finish.ts";
import { resolveMix } from "./mix.ts";
import { laneOf, sampleTimes, travel, valueAt } from "../project/automation.ts";
import { xAt as standing } from "../project/events.ts";
import { projectEnd, type Clip, type Effect, type Param, type Performer, type Point, type Project } from "../project/schema.ts";

export type Buffers = { get(assetId: string): AudioBuffer | undefined };

const RAMP = 0.12;
const EDGE = 0.006;

/** Where the voice actually starts and ends; speech models pad clips with silence. */
export function voicedRange(data: Float32Array, sampleRate: number, floor = 0.012): { start: number; end: number } {
  let a = 0;
  let b = data.length - 1;
  while (a < b && Math.abs(data[a]) < floor) a += 1;
  while (b > a && Math.abs(data[b]) < floor) b -= 1;
  if (a >= b) return { start: 0, end: data.length / sampleRate };
  return { start: Math.max(0, a / sampleRate - 0.02), end: Math.min(data.length, b + 0.04 * sampleRate) / sampleRate };
}

/** Loop material whose tail is blended into its head, so repeats do not click. */
export function loopSamples(data: Float32Array, sampleRate: number, density: number): Float32Array {
  const { start, end } = voicedRange(data, sampleRate);
  const from = Math.floor(start * sampleRate);
  const len = Math.max(2, Math.floor(end * sampleRate) - from);
  const fade = Math.min(Math.floor(0.03 * sampleRate), Math.floor(len / 4));
  const body = len - fade;
  const rest = density < 1 ? Math.floor(body * (1 / density - 1)) : 0;
  const out = new Float32Array(body + rest);
  for (let i = 0; i < body; i += 1) out[i] = data[from + i];
  for (let i = 0; i < fade; i += 1) {
    const k = i / fade;
    const tail = data[from + body + i] * (1 - k);
    out[i] = out[i] * k + (rest ? 0 : tail);
    if (rest && i < rest) out[body + i] = tail;
  }
  return out;
}

const loops = new WeakMap<AudioBuffer, Map<number, AudioBuffer>>();
function loopBuffer(ctx: BaseAudioContext, buffer: AudioBuffer, density: number): AudioBuffer {
  const gap = Math.min(1, density);
  const byGap = loops.get(buffer) ?? new Map<number, AudioBuffer>();
  loops.set(buffer, byGap);
  let made = byGap.get(gap);
  if (!made) {
    const samples = loopSamples(buffer.getChannelData(0), buffer.sampleRate, gap);
    made = ctx.createBuffer(1, samples.length, buffer.sampleRate);
    made.getChannelData(0).set(samples);
    byGap.set(gap, made);
  }
  return made;
}

/** Fade envelope at `t` seconds into a clip. */
export function envelope(c: Pick<Clip, "duration" | "fadeIn" | "fadeOut" | "gain">, t: number): number {
  const fadeIn = Math.max(EDGE, c.fadeIn);
  const fadeOut = Math.max(EDGE, c.fadeOut);
  return c.gain * Math.max(0, Math.min(1, t / fadeIn, (c.duration - t) / fadeOut));
}

/** Merged spans where someone audible is speaking; beds dip under them. */
export function speechSpans(p: Project): [number, number][] {
  const audible = new Set(audibleGains(p).filter((g) => g.gain > 0).map((g) => g.id));
  const spans = p.clips
    .filter((c) => c.kind === "dialogue" && c.assetId && audible.has(c.performerId))
    .map((c): [number, number] => [c.start, c.start + c.duration])
    .sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const s of spans) {
    const last = out[out.length - 1];
    if (last && s[0] <= last[1] + 0.5) last[1] = Math.max(last[1], s[1]);
    else out.push([...s]);
  }
  return out;
}

export const audibleGains = (p: Project) =>
  resolveMix(p.performers.map((a) => ({ id: a.id, gain: a.gain, pan: 0, mute: a.mute, solo: a.solo })));

/** Follows an automation curve with short straight ramps: the same on a live context and an offline one. */
function follow(param: AudioParam, points: readonly Point[], from: number, to: number, at: number, map: (v: number) => number = (v) => v): void {
  const times = sampleTimes(points, from, to);
  times.forEach((t, i) => {
    const v = map(valueAt(points, t));
    if (i === 0) param.setValueAtTime(v, at);
    else param.linearRampToValueAtTime(v, at + (t - from));
  });
}

/** Three short echoes with a soft top, fed by whoever has some reverb send. */
function echoes(ctx: BaseAudioContext, input: AudioNode, output: AudioNode, level: number): void {
  const tone = ctx.createBiquadFilter();
  tone.type = "lowpass";
  tone.frequency.value = 2600;
  tone.Q.value = 0.7;
  const wet = ctx.createGain();
  wet.gain.value = level;
  input.connect(tone);
  for (const [time, feedback] of [[0.067, 0.42], [0.113, 0.36], [0.179, 0.3]]) {
    const delay = ctx.createDelay(0.5);
    delay.delayTime.value = time;
    const back = ctx.createGain();
    back.gain.value = feedback;
    tone.connect(delay).connect(back).connect(delay);
    delay.connect(wet);
  }
  wet.connect(output);
}

function effectChain(ctx: BaseAudioContext, effect: Effect, input: AudioNode, output: AudioNode, stops: ((t?: number) => void)[]): void {
  const filter = (type: BiquadFilterType, frequency: number, q = 0.7) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q;
    return f;
  };
  if (effect === "none") {
    input.connect(output);
  } else if (effect === "dark") {
    input.connect(filter("lowpass", 1400)).connect(output);
  } else if (effect === "radio") {
    input.connect(filter("highpass", 450)).connect(filter("lowpass", 2800, 1.2)).connect(output);
  } else if (effect === "hall") {
    input.connect(output);
    echoes(ctx, input, output, 0.32);
  } else {
    // Ring modulation: the oscillator only shapes the voice's gain, it is never heard on its own.
    const ring = ctx.createGain();
    ring.gain.value = 0;
    const osc = ctx.createOscillator();
    osc.frequency.value = 62;
    osc.connect(ring.gain);
    osc.start();
    stops.push(() => osc.stop());
    input.connect(ring).connect(output);
    const dry = ctx.createGain();
    dry.gain.value = 0.35;
    input.connect(dry).connect(output);
  }
}

/** Play one buffer through one effect: used for raw / processed comparison. */
export function connectEffect(ctx: BaseAudioContext, effect: Effect, input: AudioNode, output: AudioNode): () => void {
  const stops: (() => void)[] = [];
  effectChain(ctx, effect, input, output, stops);
  return () => stops.forEach((s) => s());
}

/** The meter of the whole mix, next to those of the performers. */
export const MASTER = "$master";

export interface Graph {
  analysers: Map<string, AnalyserNode>;
  missing: string[];
  /** Mix and position changes glide in without restarting playback. */
  update(p: Project): void;
  stop(): void;
}

/**
 * Schedules a project on any audio context. Live playback and WAV export both call this,
 * so what you hear is what you download.
 */
export function buildGraph(
  ctx: BaseAudioContext,
  p: Project,
  buffers: Buffers,
  o: { from: number; to?: number; at: number; destination: AudioNode; analyse?: boolean }
): Graph {
  const to = o.to ?? projectEnd(p);
  const master = ctx.createGain();
  master.gain.value = p.master;
  master.connect(o.destination);
  // Everybody meets here, in one room, before the last touch and the master volume.
  const bus = ctx.createGain(), dry = ctx.createGain();
  addFinish(ctx, p.sound.finish, bus, master);
  dry.connect(bus);
  addRoom(ctx, p.sound.room, p.sound.amount, dry, bus);
  const DUCK = 1 - p.sound.duck;
  const tracks = new Map<string, GainNode>();
  const inputs = new Map<string, GainNode>();
  const analysers = new Map<string, AnalyserNode>();
  if (o.analyse) {
    const all = ctx.createAnalyser();
    all.fftSize = 256;
    master.connect(all);
    analysers.set(MASTER, all);
  }
  const still: { performerId: string; spread: number; panner: PannerNode; acrossOnly?: boolean; depthOnly?: boolean }[] = [];
  const sources: AudioBufferSourceNode[] = [];
  const stops: (() => void)[] = [];
  const missing: string[] = [];
  const gains = new Map(audibleGains(p).map((g) => [g.id, g.gain]));
  const lane = (id: string, param: Param) => laneOf(p, id, param)?.points;
  let hall: GainNode | null = null;

  for (const perf of p.performers) {
    const input = ctx.createGain();
    const track = ctx.createGain();
    track.gain.value = gains.get(perf.id) ?? 0;
    // Curves sit between the treatment and the fader, so mute, solo and volume still work on top of them.
    let curved: AudioNode = track;
    const volume = lane(perf.id, "volume");
    if (volume) {
      const ride = ctx.createGain();
      follow(ride.gain, volume, o.from, to, o.at);
      ride.connect(curved);
      curved = ride;
    }
    const cutoff = lane(perf.id, "filter");
    if (cutoff) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.Q.value = 0.7;
      follow(f.frequency, cutoff, o.from, to, o.at);
      f.connect(curved);
      curved = f;
    }
    effectChain(ctx, perf.effect, input, curved, stops);
    const send = lane(perf.id, "reverb");
    if (send) {
      if (!hall) {
        hall = ctx.createGain();
        echoes(ctx, hall, bus, 0.6);
      }
      const amount = ctx.createGain();
      follow(amount.gain, send, o.from, to, o.at);
      track.connect(amount).connect(hall);
    }
    if (o.analyse) {
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      track.connect(analyser);
      analysers.set(perf.id, analyser);
    }
    track.connect(dry);
    inputs.set(perf.id, input);
    tracks.set(perf.id, track);
  }

  const spans = speechSpans(p);
  const byId = new Map(p.performers.map((a) => [a.id, a]));

  for (const c of p.clips) {
    const perf = byId.get(c.performerId);
    const input = inputs.get(c.performerId);
    const end = Math.min(to, c.start + c.duration);
    const begin = Math.max(o.from, c.start);
    if (!perf || !input || end - begin < 0.002) continue;
    const buffer = c.assetId ? buffers.get(c.assetId) : undefined;
    if (!buffer) {
      missing.push(c.id);
      continue;
    }
    const thick = c.loop ? lane(perf.id, "density") : undefined;
    const layers = !c.loop ? 1 : Math.max(1, thick ? Math.ceil(Math.max(...thick.map((q) => q.v))) : Math.round(perf.density));
    for (let k = 0; k < layers; k += 1) playLayer(c, perf, buffer, input, begin, end, k, layers);
  }

  function playLayer(c: Clip, perf: Performer, buffer: AudioBuffer, input: AudioNode, begin: number, end: number, k: number, layers: number): void {
    const when = o.at + (begin - o.from);
    const stopAt = o.at + (end - o.from);
    const into = begin - c.start;
    const rate = c.rate * perf.rate * (1 + (k % 2 ? -1 : 1) * 0.03 * k);

    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    // Layers thicken the bed; the square root keeps the overall level steady.
    const thick = c.loop ? lane(perf.id, "density") : undefined;
    const level = thick ? 1 : 1 / Math.sqrt(layers);
    const env = (t: number) => envelope(c, t) * level;
    gain.gain.setValueAtTime(env(into), when);
    const points = [Math.max(EDGE, c.fadeIn), c.duration - Math.max(EDGE, c.fadeOut), c.duration];
    for (const t of points) if (t > into && c.start + t <= end + 1e-6) gain.gain.linearRampToValueAtTime(env(t), when + (t - into));
    if (end < c.start + c.duration - 0.01) {
      gain.gain.setValueAtTime(env(end - c.start - EDGE), stopAt - EDGE);
      gain.gain.linearRampToValueAtTime(0, stopAt);
    }

    let last: AudioNode = gain;
    if (thick) {
      // A layer joins as the density passes its number, so a thickening bed never jumps.
      const join = ctx.createGain();
      const amount = (d: number) => Math.max(0, Math.min(1, k === 0 ? Math.max(d, 0.25) : d - k)) / Math.sqrt(Math.max(1, d));
      follow(join.gain, thick, begin, end, when, amount);
      gain.connect(join);
      last = join;
    }

    const duck = ctx.createGain();
    if (c.kind === "foley") {
      duck.gain.setValueAtTime(spans.some(([s, e]) => begin >= s && begin < e) ? DUCK : 1, when);
      for (const [s, e] of spans) {
        if (s > begin && s < end) {
          duck.gain.setValueAtTime(1, Math.max(when, o.at + s - o.from - RAMP));
          duck.gain.linearRampToValueAtTime(DUCK, o.at + s - o.from);
        }
        if (e > begin && e < end) {
          duck.gain.setValueAtTime(DUCK, o.at + e - o.from);
          duck.gain.linearRampToValueAtTime(1, o.at + e - o.from + RAMP * 2);
        }
      }
    }

    const panner = ctx.createPanner();
    panner.panningModel = "HRTF";
    panner.distanceModel = "inverse";
    panner.refDistance = 3;
    panner.rolloffFactor = 1.2;
    const spread = k === 0 ? 0 : (k % 2 ? 1 : -1) * 1.4 * Math.ceil(k / 2);
    panner.positionY.value = 0;
    const depth = lane(perf.id, "distance");
    const across = lane(perf.id, "pan");
    if (depth) follow(panner.positionZ, depth, begin, end, when, (v) => -v);
    else panner.positionZ.value = perf.z - p.listener.z;
    if (across) {
      follow(panner.positionX, across, begin, end, when, (v) => v + spread - p.listener.x);
      if (!depth) still.push({ performerId: perf.id, spread, panner, depthOnly: true });
    } else if (c.moveToX === null) {
      panner.positionX.value = standing(p, perf.id, c.start) + spread - p.listener.x;
      still.push({ performerId: perf.id, spread, panner, acrossOnly: Boolean(depth) });
    } else {
      const from = standing(p, perf.id, c.start), xAt = (t: number) => from + (c.moveToX! - from) * (t / c.duration) + spread - p.listener.x;
      panner.positionX.setValueAtTime(xAt(into), when);
      panner.positionX.linearRampToValueAtTime(xAt(end - c.start), stopAt);
      // Doppler-style shift: slightly sharp approaching, slightly flat leaving.
      const bend = Math.min(0.07, (Math.abs(c.moveToX - from) / c.duration) * 0.02);
      const rateAt = (t: number) => rate * (1 + bend * (1 - (2 * t) / c.duration));
      src.playbackRate.setValueAtTime(rateAt(into), when);
      src.playbackRate.linearRampToValueAtTime(rateAt(end - c.start), stopAt);
    }
    const pace = lane(perf.id, "rate");
    // Source seconds already played before this point, which a speed curve makes uneven.
    const used = pace ? rate * travel(pace, c.start, begin) : into * rate;
    if (pace) {
      src.playbackRate.cancelScheduledValues(0);
      follow(src.playbackRate, pace, begin, end, when, (v) => v * rate);
    } else if (across || c.moveToX === null) src.playbackRate.value = rate;

    src.connect(gain);
    last.connect(duck).connect(panner).connect(input);
    if (c.loop) {
      src.buffer = loopBuffer(ctx, buffer, perf.density);
      src.loop = true;
      const phase = (used + k * 0.37 * src.buffer.duration) % src.buffer.duration;
      src.start(when, phase);
      src.stop(stopAt);
    } else {
      src.buffer = buffer;
      src.start(when, Math.min(buffer.duration, c.offset + used));
      src.stop(stopAt);
    }
    sources.push(src);
  }

  return {
    analysers,
    missing,
    update(next) {
      const now = ctx.currentTime;
      master.gain.setTargetAtTime(next.master, now, 0.03);
      for (const g of audibleGains(next)) tracks.get(g.id)?.gain.setTargetAtTime(g.gain, now, 0.03);
      for (const { performerId, spread, panner, acrossOnly, depthOnly } of still) {
        const perf = next.performers.find((a) => a.id === performerId);
        if (!perf) continue;
        if (!depthOnly) panner.positionX.setTargetAtTime(perf.x + spread - next.listener.x, now, 0.05);
        if (!acrossOnly) panner.positionZ.setTargetAtTime(perf.z - next.listener.z, now, 0.05);
      }
    },
    stop() {
      // Let down over a few milliseconds: cutting a wave in the middle clicks.
      const t = ctx.currentTime;
      master.gain.setTargetAtTime(0, t, 0.006);
      for (const s of sources) {
        try {
          s.stop(t + 0.05);
        } catch {
          // Already ended.
        }
      }
      setTimeout(() => {
        for (const s of sources) s.disconnect();
        stops.forEach((s) => s());
        master.disconnect();
      }, 80);
    },
  };
}
