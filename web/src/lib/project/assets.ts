import { voicedRange } from "@/lib/audio/graph";
import { vocalEngine } from "@/lib/audio/engine";
import type { VoiceSettings } from "@/lib/types";
import { db } from "./db";
import { fromBase64 } from "./files";
import { newId, type Asset } from "./schema";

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

export async function addAsset(blob: Blob, meta: Omit<Asset, "id" | "duration" | "createdAt">, id = newId("audio")) {
  const buf = await decode(blob).catch(() => {
    throw new Error("That audio could not be decoded.");
  });
  await db.put("audio", blob, id);
  buffers.set(id, buf);
  const asset: Asset = { ...meta, id, duration: buf.duration, createdAt: new Date().toISOString() };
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
}

export async function requestSpeech(
  body: { text: string; language: string; voice: VoiceSettings; model?: string; trial?: number },
  signal?: AbortSignal
): Promise<Spoken> {
  const res = await fetch("/api/speech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const json = (await res.json().catch(() => ({}))) as Partial<Spoken> & { audioBase64?: string; error?: string };
  if (!res.ok || !json.audioBase64) throw new Error(json.error ?? `Speech failed (HTTP ${res.status}).`);
  return {
    blob: fromBase64(json.audioBase64), requestId: json.requestId ?? null, model: json.model ?? "", speaker: json.speaker ?? body.voice.speaker,
    latencyMs: json.latencyMs ?? 0, cached: Boolean(json.cached), retries: json.retries ?? 0,
  };
}

let previewStop: (() => void) | null = null;
export const stopPreview = () => previewStop?.();

/** Plays one stored clip on the shared audio context, optionally through an effect. */
export async function previewBuffer(buffer: AudioBuffer, connect?: (ctx: BaseAudioContext, input: AudioNode, out: AudioNode) => () => void): Promise<void> {
  previewStop?.();
  if (!(await vocalEngine.unlock()) || !vocalEngine.output) throw new Error("Sound is blocked. Click the page and try again.");
  const out = vocalEngine.output;
  const src = out.context.createBufferSource();
  src.buffer = buffer;
  const undo = connect?.(out.context, src, out);
  if (!connect) src.connect(out);
  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      src.disconnect();
      undo?.();
      previewStop = null;
      resolve();
    };
    previewStop = () => {
      src.stop();
      finish();
    };
    src.onended = finish;
    src.start();
  });
}
