import type { Spectrogram } from "./fft.ts";
import type { Bursts, Measured } from "./measure.ts";

export type Reading = Measured & { bursts: Bursts };

/** Long clips take a while to analyse, so it happens off the main thread. */
let worker: Worker | null = null;
let next = 0;
const waiting = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>();

function ask<T>(kind: "measure" | "spectrogram", buf: AudioBuffer): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL("./analysis.worker.ts", import.meta.url));
    worker.onmessage = (e: MessageEvent<{ id: number; result: never }>) => {
      waiting.get(e.data.id)?.resolve(e.data.result);
      waiting.delete(e.data.id);
    };
    worker.onerror = () => {
      for (const w of waiting.values()) w.reject(new Error("The analyser stopped working. Try again."));
      waiting.clear();
      worker?.terminate();
      worker = null;
    };
  }
  const id = (next += 1);
  const data = buf.getChannelData(0).slice();
  return new Promise<T>((resolve, reject) => {
    waiting.set(id, { resolve: resolve as (v: never) => void, reject });
    worker!.postMessage({ id, kind, data, rate: buf.sampleRate }, [data.buffer]);
  });
}

const readings = new WeakMap<AudioBuffer, Promise<Reading>>();
export function readingOf(buf: AudioBuffer): Promise<Reading> {
  let job = readings.get(buf);
  if (!job) {
    job = ask<Reading>("measure", buf);
    readings.set(buf, job);
    job.catch(() => readings.delete(buf));
  }
  return job;
}
export const spectrogramOf = (buf: AudioBuffer) => ask<Spectrogram>("spectrogram", buf);
