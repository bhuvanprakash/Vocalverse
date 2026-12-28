import { loudness, master } from "./loudness.ts";
import { projectEnd, type Project } from "../project/schema.ts";
import { playable } from "../project/events.ts";
import { tailOf } from "./finish.ts";
import { buildGraph, type Buffers } from "./graph.ts";

const RATE = 44_100;

export interface Channels {
  sampleRate: number;
  channels: Float32Array[];
}

export interface AudioCheck {
  seconds: number;
  sampleRate: number;
  channels: number;
  peak: number;
  silent: boolean;
  clippedSamples: number;
  /** Integrated loudness, LUFS. */
  loudness?: number;
}

export function inspect({ channels, sampleRate }: Channels): AudioCheck {
  let peak = 0;
  let clipped = 0;
  for (const data of channels) {
    for (const v of data) {
      const a = Math.abs(v);
      if (a > peak) peak = a;
      if (a >= 1) clipped += 1;
    }
  }
  return { seconds: (channels[0]?.length ?? 0) / sampleRate, sampleRate, channels: channels.length, peak, silent: peak < 0.001, clippedSamples: clipped };
}

/** 16-bit PCM WAV. */
export function encodeWav({ channels, sampleRate }: Channels): ArrayBuffer {
  const frames = channels[0].length;
  const block = channels.length * 2;
  const out = new ArrayBuffer(44 + frames * block);
  const v = new DataView(out);
  const text = (at: number, s: string) => [...s].forEach((ch, i) => v.setUint8(at + i, ch.charCodeAt(0)));
  text(0, "RIFF");
  v.setUint32(4, 36 + frames * block, true);
  text(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, channels.length, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * block, true);
  v.setUint16(32, block, true);
  v.setUint16(34, 16, true);
  text(36, "data");
  v.setUint32(40, frames * block, true);
  let at = 44;
  for (let i = 0; i < frames; i += 1) {
    for (const ch of channels) {
      v.setInt16(at, Math.round(Math.max(-1, Math.min(1, ch[i])) * 32767), true);
      at += 2;
    }
  }
  return out;
}

export interface RenderResult {
  wav: Blob;
  audio: Channels;
  check: AudioCheck;
  missing: string[];
}

/** Renders through the same graph as live playback, faster than real time. */
export async function renderProject(
  source: Project,
  buffers: Buffers,
  o: { from?: number; to?: number; onProgress?: (done: number) => void; signal?: AbortSignal; /** LUFS to finish at. Left out, the mix keeps its own level. */ target?: number } = {}
): Promise<RenderResult> {
  const p = playable(source);
  const from = o.from ?? 0;
  const to = o.to ?? projectEnd(p);
  if (to - from < 0.05) throw new Error("There is nothing to export yet.");
  const ctx = new OfflineAudioContext(2, Math.ceil((to - from + (o.to ? 0 : 0.5 + tailOf(p.sound.room))) * RATE), RATE);
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 12;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.005;
  limiter.release.value = 0.12;
  limiter.connect(ctx.destination);
  const graph = buildGraph(ctx, p, buffers, { from, to, at: 0, destination: limiter });

  // Real progress: pause the renderer at checkpoints. Not resuming it is how a cancel stops the work.
  const cancelled = new Promise<never>((_, reject) => {
    o.signal?.addEventListener("abort", () => reject(new DOMException("Export cancelled.", "AbortError")), { once: true });
  });
  if (typeof ctx.suspend === "function") {
    const total = to - from;
    for (let i = 1; i < 20; i += 1) {
      void ctx.suspend((total * i) / 20).then(() => {
        if (o.signal?.aborted) return;
        o.onProgress?.(i / 20);
        void ctx.resume();
      }, () => {});
    }
  }
  const rendered = await (o.signal ? Promise.race([ctx.startRendering(), cancelled]) : ctx.startRendering());
  const audio: Channels = { sampleRate: RATE, channels: [rendered.getChannelData(0), rendered.getChannelData(1)] };
  const { peak } = inspect(audio);
  if (o.target !== undefined) master(audio, o.target);
  else if (peak > 0.98) for (const ch of audio.channels) for (let i = 0; i < ch.length; i += 1) ch[i] *= 0.98 / peak;
  o.onProgress?.(1);
  return { audio, wav: new Blob([encodeWav(audio)], { type: "audio/wav" }), check: { ...inspect(audio), loudness: loudness(audio) }, missing: graph.missing };
}

/** Everyone who is heard, each alone in a file. */
export async function renderParts(project: Project, buffers: Buffers, o: { to?: number; onProgress?: (done: number) => void; signal?: AbortSignal } = {}): Promise<{ parts: { name: string; result: RenderResult }[]; missing: number }> {
  const cast = project.performers.filter((p) => project.clips.some((c) => c.performerId === p.id && c.assetId)), parts: { name: string; result: RenderResult }[] = [];
  let missing = 0;
  for (const [i, p] of cast.entries()) {
    const solo = { ...project, performers: project.performers.map((q) => ({ ...q, solo: q.id === p.id, mute: q.id !== p.id })) };
    const result = await renderProject(solo, buffers, { to: o.to, onProgress: (v) => o.onProgress?.((i + v) / cast.length), signal: o.signal });
    missing += result.missing.length ? 1 : 0;
    if (!result.check.silent) parts.push({ name: p.name, result });
  }
  return { parts, missing };
}
