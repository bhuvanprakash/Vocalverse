import { vocalEngine } from "@/lib/audio/engine";
import { master } from "@/lib/audio/loudness";
import type { Subject } from "@/lib/audio/perform";
import { record } from "@/lib/audio/performance";
import { subjectOf } from "@/lib/audio/subjects";
import { verify, wrap, type Checked } from "@/lib/project/checkVideo";
import { extensionOf, pickFormat } from "@/lib/project/reel";
import { paintSound } from "./picture";
import { LIVES } from "./Turning";

export const SHAPES = { square: [1080, 1080], portrait: [1080, 1920], landscape: [1920, 1080] } as const;
export type Shape = keyof typeof SHAPES;

/** The scene as a video to post: the sound, its picture, and how far each person has got. Recorded while it plays. */
export async function becomeVideo(s: Subject, f: unknown, mine: boolean, shape: Shape, name: string, signal: AbortSignal, onProgress: (v: number) => void): Promise<Checked> {
  const format = typeof MediaRecorder === "undefined" ? null : pickFormat((m) => MediaRecorder.isTypeSupported(m));
  if (!format) throw new Error("This browser cannot record video. The sound files still work.");
  if (!(await vocalEngine.unlock()) || !vocalEngine.output) throw new Error("Your browser blocked sound. Press export again.");
  const [W, H] = SHAPES[shape], wide = shape === "landscape", total = s.scene.seconds;
  const audio = await record(s, f, s.scene);
  master(audio, -14);
  const back = new Image();
  back.src = `/sets/${LIVES[s.id].place}.jpg`;
  await back.decode().catch(() => {});
  signal.throwIfAborted();

  const ctx = vocalEngine.output.context as AudioContext, src = ctx.createBufferSource(), ear = ctx.createAnalyser(), into = ctx.createMediaStreamDestination();
  const sound = ctx.createBuffer(2, audio.channels[0].length, audio.sampleRate);
  audio.channels.forEach((c, i) => sound.getChannelData(i).set(c));
  src.buffer = sound;
  ear.fftSize = 2048;
  ear.smoothingTimeConstant = 0.2;
  src.connect(ear).connect(into);
  ear.connect(vocalEngine.output);

  const canvas = document.createElement("canvas"), picture = document.createElement("canvas");
  [canvas.width, canvas.height] = [W, H];
  const m = Math.round(W * 0.07), box = { x: m, y: Math.round(H * (wide ? 0.36 : 0.35)), w: W - 2 * m, h: Math.round(H * (wide ? 0.28 : 0.3)) };
  [picture.width, picture.height] = [box.w, 300];
  const g = canvas.getContext("2d")!, p = picture.getContext("2d")!, bins = new Uint8Array(ear.frequencyBinCount);
  p.fillStyle = "#0E1020";
  p.fillRect(0, 0, picture.width, picture.height);
  const display = getComputedStyle(document.querySelector(".font-display") ?? document.body).fontFamily, body = getComputedStyle(document.body).fontFamily;
  const people = s.cast ? s.cast.map(subjectOf) : [s], title = mine ? `This ${s.name.toLowerCase()} is me.` : s.title;
  const text = (t: string, x: number, y: number, size: number, color: string, font = body, align: CanvasTextAlign = "left") => { g.font = `700 ${size}px ${font}`; g.fillStyle = color; g.textAlign = align; g.fillText(t, x, y); };
  let painted = 0;
  const draw = (t: number, live: boolean) => {
    const now = s.scene.moment(t), x = Math.min(box.w, Math.round((t / total) * box.w));
    if (live && x > painted) { paintSound(p, ear, bins, painted, x - painted, now.become); painted = x; }
    g.fillStyle = "#0E1020";
    g.fillRect(0, 0, W, H);
    if (back.naturalWidth) { const k = Math.max(W / back.naturalWidth, H / back.naturalHeight); g.globalAlpha = 0.24; g.drawImage(back, (W - back.naturalWidth * k) / 2, (H - back.naturalHeight * k) / 2, back.naturalWidth * k, back.naturalHeight * k); g.globalAlpha = 1; }
    g.textBaseline = "middle";
    const size = wide ? 84 : 80;
    g.font = `800 ${size}px ${display}`;
    const lines = wrap(g, title, W - 2 * m);
    lines.forEach((l, i) => text(l, m, box.y - 60 - (lines.length - 1 - i) * size * 1.12 - size * 0.4, size, "#FFF1D6", display));
    g.drawImage(picture, box.x, box.y, box.w, box.h);
    people.forEach((q, i) => {
      const v = now.each?.[q.id] ?? now.become, y = box.y + box.h + 85 + i * 78, a = m + 140, b = W - m - (q.name.length > 10 ? 330 : 220);
      g.globalAlpha = 1 - 0.55 * v; text("Person", m, y, 36, "#FFCA58");
      g.globalAlpha = 0.45 + 0.55 * v; text(q.name, W - m, y, 36, "#FF8B92", body, "right");
      g.globalAlpha = 1;
      g.fillStyle = "#FFF1D655"; g.fillRect(a, y - 4, b - a, 8);
      g.fillStyle = "#FFCA58"; g.fillRect(a, y - 4, (b - a) * v, 8);
      g.beginPath(); g.arc(a + (b - a) * v, y, 19, 0, Math.PI * 2); g.fill();
    });
    text("VOCALVERSE", m, H - m - 48, 38, "#FFCA58", display);
    text(mine ? "No sound effects. Every sound was cut from my own voice." : `No sound effects. All cut from ${people.length > 1 ? "Sarvam Bulbul voices" : "one Sarvam Bulbul voice"}.`, m, H - m, 30, "#FFF1D6");
  };

  const video = canvas.captureStream(30), parts: Blob[] = [];
  const recorder = new MediaRecorder(new MediaStream([...video.getVideoTracks(), ...into.stream.getAudioTracks()]), { mimeType: format.mime, videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 192_000 });
  recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const stopped = new Promise<void>((ok) => { recorder.onstop = () => ok(); });
  let raf = 0, drawn = 0, hidden = () => {};
  try {
    draw(0, false);
    recorder.start(500);
    const zero = ctx.currentTime + 0.05;
    src.start(zero);
    await new Promise<void>((done, fail) => {
      hidden = () => document.hidden && fail(new Error("The tab went into the background, which freezes the picture. Keep it in front while recording."));
      document.addEventListener("visibilitychange", hidden);
      signal.addEventListener("abort", () => fail(new DOMException("Cancelled.", "AbortError")), { once: true });
      const frame = () => {
        const t = ctx.currentTime - zero;
        if (t >= total) return done();
        draw(Math.max(0, t), true);
        drawn += 1;
        onProgress(Math.max(0, t) / total);
        raf = requestAnimationFrame(frame);
      };
      frame();
    });
  } finally {
    cancelAnimationFrame(raf);
    document.removeEventListener("visibilitychange", hidden);
    try { src.stop(); } catch { /* It had not started. */ }
    if (recorder.state !== "inactive") { recorder.stop(); await stopped; }
    video.getTracks().forEach((t) => t.stop());
    src.disconnect();
    ear.disconnect();
  }
  const type = recorder.mimeType || format.mime;
  return verify(new Blob(parts, { type }), `${name}-${shape}.${extensionOf(type)}`, format.label, total, drawn / total);
}
