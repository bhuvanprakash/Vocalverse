import type { Channels } from "./render.ts";

/** Common delivery levels, in LUFS. */
export const LEVELS = { online: { label: "Online video, −14 LUFS", target: -14 }, podcast: { label: "Podcast, −16 LUFS", target: -16 }, broadcast: { label: "Broadcast, −23 LUFS", target: -23 }, mix: { label: "As mixed", target: undefined } };
export type Level = keyof typeof LEVELS;

const config = (numberOfChannels: number, sampleRate: number) => ({ codec: "mp4a.40.2", sampleRate, numberOfChannels, bitrate: 192_000, aac: { format: "adts" as const } });

/** Whether this browser can really write AAC. Not all of them do. */
export async function canShrink(): Promise<boolean> {
  if (typeof AudioEncoder === "undefined") return false;
  try { return (await AudioEncoder.isConfigSupported(config(2, 44_100))).supported === true; } catch { return false; }
}

/** The browser's own AAC encoder, as a file that plays by itself. About a seventh of the size of a WAV. */
export async function toAac({ channels, sampleRate }: Channels): Promise<Blob> {
  const parts: Uint8Array<ArrayBuffer>[] = [], size = channels[0].length;
  let failed: Error | null = null;
  const encoder = new AudioEncoder({ output: (c) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); parts.push(b); }, error: (e) => { failed = e; } });
  encoder.configure(config(channels.length, sampleRate));
  for (let at = 0; at < size && !failed; at += sampleRate) {
    const n = Math.min(sampleRate, size - at), data = new Float32Array(n * channels.length);
    channels.forEach((c, i) => data.set(c.subarray(at, at + n), i * n));
    const piece = new AudioData({ format: "f32-planar", sampleRate, numberOfFrames: n, numberOfChannels: channels.length, timestamp: Math.round((at / sampleRate) * 1e6), data });
    encoder.encode(piece);
    piece.close();
  }
  if (!failed) await encoder.flush().catch((e: Error) => { failed ??= e; });
  if (encoder.state !== "closed") encoder.close();
  // Every piece has to carry its own header, or no player can open the file.
  if (failed || parts[0]?.[0] !== 0xff) throw new Error("This browser could not make the small file. Choose WAV.");
  return new Blob(parts, { type: "audio/aac" });
}
