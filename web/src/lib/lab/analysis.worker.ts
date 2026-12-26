import { spectrogram } from "./fft.ts";
import { bursts, measure } from "./measure.ts";

const work = self as unknown as { onmessage: ((e: MessageEvent) => void) | null; postMessage: (m: unknown, t?: Transferable[]) => void };
work.onmessage = (e: MessageEvent<{ id: number; kind: "measure" | "spectrogram"; data: Float32Array; rate: number }>) => {
  const { id, kind, data, rate } = e.data;
  if (kind === "measure") work.postMessage({ id, result: { ...measure(data, rate), bursts: bursts(data, rate) } });
  else {
    const result = spectrogram(data, rate);
    work.postMessage({ id, result }, [result.cells.buffer]);
  }
};
