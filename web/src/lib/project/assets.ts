import { voicedRange } from "@/lib/audio/graph";
import { vocalEngine } from "@/lib/audio/engine";
import type { VoiceSettings } from "@/lib/types";
import { db } from "./db";
import { fromBase64 } from "./files";
import { newId, type Asset } from "./schema";
import { api } from "@/lib/api";

const buffers = new Map<string, AudioBuffer>();
const peakCache = new Map<string, Float32Array>();
const loading = new Map<string, Promise<AudioBuffer | null>>();

export const assetBuffers = { get: (id: string) => buffers.get(id) };

// Decoding on an offline context works before any click and gives buffers at the export rate.
const decode = async (blob: Blob) => new OfflineAudioContext(1, 1, 44_100).decodeAudioData(await blob.arrayBuffer());

export function loadAsset(id: string): Promise<AudioBuffer | null> {
  const ready = buffers.get(id);
  if (ready) return Promise.resolve(ready);
  let job = loading.get(id);
  if (!job) {
    job = db
      .get<Blob>("audio", id)
      .then(async (blob) => {
        if (!blob) return null;
        const buf = await decode(blob);
        buffers.set(id, buf);
        return buf;
      })
      .finally(() => loading.delete(id));
    loading.set(id, job);
  }
  return job;
}

/** Decodes three at a time so opening a large project does not stall audio. */
export async function loadAssets(ids: Iterable<string>): Promise<string[]> {
  const queue = [...new Set(ids)];
  const missing: string[] = [];
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      for (let id = queue.shift(); id; id = queue.shift()) if (!(await loadAsset(id).catch(() => null))) missing.push(id);
    })
  );
  return missing;
}

/** Loudest sample in each of `n` slices of the real audio. */
export function peaks(id: string, n = 400): Float32Array | null {
  const cached = peakCache.get(id);
  if (cached) return cached;
  const buf = buffers.get(id);
  if (!buf) return null;
  const data = buf.getChannelData(0);
  const out = new Float32Array(n);
  const step = data.length / n;
  for (let i = 0; i < n; i += 1) {
    let max = 0;
    for (let j = Math.floor(i * step); j < (i + 1) * step && j < data.length; j += 1) max = Math.max(max, Math.abs(data[j]));
    out[i] = max;
  }
  peakCache.set(id, out);
  return out;
}

export async function addAsset(blob: Blob, meta: Omit<Asset, "id" | "duration" | "createdAt" | "settings" | "requestId"> & Partial<Pick<Asset, "settings" | "requestId">>, id = newId("audio")) {
  const buf = await decode(blob).catch(() => {
    throw new Error("That audio could not be decoded.");
  });
  await db.put("audio", blob, id);
  buffers.set(id, buf);
  const asset: Asset = { settings: null, requestId: null, ...meta, id, duration: buf.duration, createdAt: new Date().toISOString() };
  return { asset, voiced: voicedRange(buf.getChannelData(0), buf.sampleRate) };
}

export interface Spoken {
  blob: Blob;
  requestId: string | null;
  model: string;
  speaker: string;
  latencyMs: number;
  cached: boolean;
  retries: number;
  /** Exactly what was asked for, to keep with the recording. */
  settings: NonNullable<Asset["settings"]>;
}

export async function requestSpeech(
  body: { text: string; language: string; voice: VoiceSettings; model?: string; trial?: number },
  signal?: AbortSignal
): Promise<Spoken> {
  const res = await api("/api/speech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const json = (await res.json().catch(() => ({}))) as Partial<Spoken> & { audioBase64?: string; error?: string };
  if (!res.ok || !json.audioBase64) throw new Error(json.error ?? `Speech failed (HTTP ${res.status}).`);
  const { speaker: _, ...settings } = body.voice;
  return {
    settings, blob: fromBase64(json.audioBase64), requestId: json.requestId ?? null, model: json.model ?? "", speaker: json.speaker ?? body.voice.speaker,
    latencyMs: json.latencyMs ?? 0, cached: Boolean(json.cached), retries: json.retries ?? 0,
  };
}

/** Average level and peak of the voiced part, for loudness matching. */
export function levelOf(buffer: AudioBuffer, from = 0, seconds = buffer.duration): { rms: number; peak: number } {
  const data = buffer.getChannelData(0);
  const a = Math.floor(from * buffer.sampleRate);
  const b = Math.min(data.length, Math.ceil((from + seconds) * buffer.sampleRate));
  let sum = 0;
  let peak = 0;
  for (let i = a; i < b; i += 1) {
    sum += data[i] * data[i];
    peak = Math.max(peak, Math.abs(data[i]));
  }
  return { rms: Math.sqrt(sum / Math.max(1, b - a)), peak };
}

let previewStop: (() => void) | null = null;
export const stopPreview = () => previewStop?.();

/** Plays one stored clip on the shared audio context, optionally through an effect. */
export async function previewBuffer(
  buffer: AudioBuffer,
  connect?: (ctx: BaseAudioContext, input: AudioNode, out: AudioNode) => () => void,
  o: { gain?: number; from?: number; seconds?: number; loop?: boolean; onStart?: (clock: () => number) => void } = {}
): Promise<void> {
  previewStop?.();
  if (!(await vocalEngine.unlock()) || !vocalEngine.output) throw new Error("Sound is blocked. Click the page and try again.");
  const out = vocalEngine.output;
  const src = out.context.createBufferSource();
  src.buffer = buffer;
  const level = out.context.createGain();
  level.gain.value = o.gain ?? 1;
  level.connect(out);
  const undo = connect?.(out.context, src, level);
  if (!connect) src.connect(level);
  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      src.disconnect();
      level.disconnect();
      undo?.();
      previewStop = null;
      resolve();
    };
    previewStop = () => {
      src.stop();
      finish();
    };
    src.onended = finish;
    const from = o.from ?? 0;
    const seconds = o.seconds ?? buffer.duration - from;
    if (o.loop) Object.assign(src, { loop: true, loopStart: from, loopEnd: from + seconds });
    const t0 = out.context.currentTime;
    if (o.loop) src.start(0, from);
    else src.start(0, from, o.seconds);
    o.onStart?.(() => from + (o.loop ? (out.context.currentTime - t0) % seconds : Math.min(seconds, out.context.currentTime - t0)));
  });
}
