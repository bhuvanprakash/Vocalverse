import { projectEnd, type Clip, type Project } from "./schema.ts";

const FORMATS = [
  { mime: "video/mp4;codecs=avc1.42E01F,mp4a.40.2", ext: "mp4", label: "MP4 (H.264)" },
  { mime: "video/webm;codecs=vp9,opus", ext: "webm", label: "WebM (VP9)" },
  { mime: "video/webm;codecs=vp8,opus", ext: "webm", label: "WebM (VP8)" },
] as const;
/** The first format this browser really records, or null. */
export const pickFormat = (supported: (mime: string) => boolean) => FORMATS.find((f) => supported(f.mime)) ?? null;
/** Named after what the recorder says it wrote, never after what we hoped for. */
export const extensionOf = (mime: string) => (mime.startsWith("video/mp4") ? "mp4" : mime.startsWith("video/webm") ? "webm" : "bin");

export function reelRange(p: Project, from: number, seconds: number): { from: number; to: number } {
  const end = projectEnd(p);
  const start = Math.max(0, Math.min(from, Math.max(0, end - 1)));
  return { from: start, to: Math.min(end, start + seconds) };
}

/** The part of the scene inside a reel, with times counted from the reel's start. */
export function reelScene(p: Project, from: number, to: number): Project {
  const clips = p.clips.flatMap((c) => {
    const a = Math.max(from, c.start);
    const b = Math.min(to, c.start + c.duration);
    return b - a < 0.05 ? [] : [{ ...c, start: a - from, duration: b - a }];
  });
  return { ...p, clips };
}

/** The line to show at a moment: the latest one still being spoken. */
export const subtitleAt = (p: Project, t: number): Clip | undefined =>
  p.clips.filter((c) => c.kind === "dialogue" && c.text && c.start <= t && t < c.start + c.duration).sort((a, b) => b.start - a.start)[0];
