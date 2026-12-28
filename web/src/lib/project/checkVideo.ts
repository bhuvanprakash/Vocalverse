import { loudness } from "../audio/loudness.ts";

export function wrap(g: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines = [""];
  for (const word of text.split(/\s+/)) {
    const next = `${lines[lines.length - 1]} ${word}`.trim();
    if (g.measureText(next).width > width && lines[lines.length - 1]) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}

export interface Checked { url: string; name: string; label: string; seconds: number; width: number; height: number; bytes: number; peak: number; /** Pictures really drawn each second. */ fps: number; /** LUFS, measured in the finished file. */ level: number }

/** Opens the finished file the way a viewer would, instead of trusting the recorder. */
export async function verify(blob: Blob, name: string, label: string, expected: number, fps: number): Promise<Checked> {
  if (blob.size < 1000) throw new Error("The recorder produced an empty file.");
  const url = URL.createObjectURL(blob);
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error("The recorded video does not play back in this browser."));
    });
    const sound = await new OfflineAudioContext(1, 1, 44_100).decodeAudioData(await blob.arrayBuffer());
    let peak = 0;
    for (const v of sound.getChannelData(0)) peak = Math.max(peak, Math.abs(v));
    if (peak < 0.001) throw new Error("The recording came out silent, so it was thrown away.");
    if (Math.abs(sound.duration - expected) > 1.5) throw new Error(`The recording is ${sound.duration.toFixed(1)} s instead of ${expected.toFixed(1)} s. Close other heavy tabs and try again.`);
    return { url, name, label, seconds: sound.duration, width: video.videoWidth, height: video.videoHeight, bytes: blob.size, peak, fps, level: loudness({ sampleRate: sound.sampleRate, channels: Array.from({ length: sound.numberOfChannels }, (_, i) => sound.getChannelData(i)) }) };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}
