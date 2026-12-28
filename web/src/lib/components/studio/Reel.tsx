"use client";

import React, { useEffect, useRef, useState } from "react";
import { Button, clock, Field, inputClass, Select, Slider } from "@/lib/components/ui";
import { vocalEngine } from "@/lib/audio/engine";
import { player } from "@/lib/audio/player";
import { loudness } from "@/lib/audio/loudness";
import { renderProject } from "@/lib/audio/render";
import { assetBuffers, loadAssets, stopPreview } from "@/lib/project/assets";
import { playable } from "@/lib/project/events";
import { download, fileName, toSrt } from "@/lib/project/files";
import { creditSeconds, creditsOf, extensionOf, pickFormat, reelRange, reelScene, subtitleAt } from "@/lib/project/reel";
import { projectEnd, type Project } from "@/lib/project/schema";
import { studio } from "@/lib/project/store";
import { revealSeconds, setClean, setCurtain, setFilming, useCurtain } from "@/lib/stage/curtain";
import { stageCanvas } from "@/lib/stage/tap";

const SHAPES = { landscape: [1280, 720], portrait: [720, 1280] } as const;
type Shape = keyof typeof SHAPES;
const CARD = 3, TARGET = -14;

interface Look { shape: Shape; title: string; subtitles: boolean; endCard: string; /** Show who was speaking after the last line. */ reveal: boolean; credits: boolean; full: boolean; still: boolean }

function wrap(g: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines = [""];
  for (const word of text.split(/\s+/)) {
    const next = `${lines[lines.length - 1]} ${word}`.trim();
    if (g.measureText(next).width > width && lines[lines.length - 1]) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}

/** One frame: the live stage with its type. `t` runs from 0; past `length` it is the end card. */
function drawFrame(g: CanvasRenderingContext2D, stage: HTMLCanvasElement, p: Project, look: Look, t: number, from: number, length: number, fonts: { display: string; body: string }) {
  const [W, H] = SHAPES[look.shape];
  const tall = look.shape === "portrait";
  g.globalAlpha = 1;
  g.fillStyle = "#0E1020";
  g.fillRect(0, 0, W, H);
  g.textAlign = "center";
  g.textBaseline = "middle";
  const print = (text: string, size: number, y: number, color: string, font: string, up = false) => {
    g.font = `700 ${size}px ${font}`;
    g.fillStyle = color;
    const lines = wrap(g, text, W * 0.88);
    const top = up ? y - (lines.length - 1) * size * 1.25 : y;
    lines.forEach((l, i) => g.fillText(l, W / 2, top + i * size * 1.25));
  };
  const cast = look.credits ? creditsOf(p) : [], roll = creditSeconds(cast.length);
  if (t >= length && t < length + roll) {
    const at = t - length, rows = cast.slice(0, 12), size = tall ? 32 : 28, gap = size * 1.75, top = (H - (rows.length - 1) * gap) / 2 + (tall ? 0 : 10);
    g.globalAlpha = Math.max(0, Math.min(1, at / 0.4, (roll - at) / 0.4));
    print("The cast and their voices", tall ? 44 : 42, Math.max(56, top - gap * 1.7), "#FFCA58", fonts.display);
    rows.forEach((c, i) => {
      g.globalAlpha = Math.max(0, Math.min(1, (at - 0.2 - i * 0.12) / 0.4, (roll - at) / 0.4));
      g.font = `700 ${size}px ${fonts.body}`;
      g.fillStyle = "#FFF1D6";
      g.textAlign = "right";
      g.fillText(c.name, W / 2 - 18, top + i * gap, W * 0.42);
      g.textAlign = "left";
      g.font = `400 ${size}px ${fonts.body}`;
      g.fillText(c.voice, W / 2 + 18, top + i * gap, W * 0.42);
    });
    g.textAlign = "center";
    if (cast.some((c) => c.voice !== "own recording")) print("Voices performed by Sarvam Bulbul", tall ? 26 : 22, Math.min(H - 30, top + rows.length * gap + 14), "#FFF1D6", fonts.body);
    return;
  }
  if (t >= length) {
    g.globalAlpha = Math.min(1, (t - length - roll) / 0.5);
    print(look.title, tall ? 60 : 64, H * 0.42, "#FFCA58", fonts.display, true);
    print(look.endCard, tall ? 30 : 28, H * 0.54, "#FFF1D6", fonts.body);
    return;
  }
  // The picture fills a wide frame edge to edge. A tall one shows the middle of the stage, with type around it.
  const box = tall ? { w: W, h: W * 1.15 } : { w: W, h: H };
  const push = look.still ? 1 : 1 + 0.07 * (t / length);
  const scale = Math.max(box.w / stage.width, box.h / stage.height) * push;
  const sw = box.w / scale;
  const sh = box.h / scale;
  const y = tall ? H * 0.2 : (H - box.h) / 2;
  g.globalAlpha = Math.min(1, t / 0.6, (length - t) / 0.4 + 0.02);
  g.drawImage(stage, (stage.width - sw) / 2, (stage.height - sh) / 2, sw, sh, 0, y, box.w, box.h);
  if (tall || t < 3) {
    g.globalAlpha = tall ? 1 : Math.min(1, t / 0.4, Math.max(0, 3 - t) / 0.5);
    if (!tall) {
      g.shadowColor = "#0E1020";
      g.shadowBlur = 18;
    }
    print(look.title, tall ? 52 : 58, tall ? H * 0.13 : H * 0.2, "#FFCA58", fonts.display, true);
    g.shadowBlur = 0;
  }
  const line = look.subtitles ? subtitleAt(p, from + t) : undefined;
  if (line) {
    const size = tall ? 38 : 32;
    g.font = `700 ${size}px ${fonts.body}`;
    const lines = wrap(g, line.text, W * 0.88);
    const mid = tall ? H * 0.78 : H - 24 - (lines.length * size * 1.25) / 2;
    g.globalAlpha = 0.8;
    g.fillStyle = "#0E1020";
    const w = Math.max(...lines.map((l) => g.measureText(l).width)) + 36;
    g.fillRect((W - w) / 2, mid - (lines.length * size * 1.25) / 2 - 8, w, lines.length * size * 1.25 + 16);
    g.globalAlpha = 1;
    print(line.text, size, mid - ((lines.length - 1) * size * 1.25) / 2, "#FFF1D6", fonts.body);
  }
}

interface Checked { url: string; name: string; label: string; seconds: number; width: number; height: number; bytes: number; peak: number; /** Pictures really drawn each second. */ fps: number; /** LUFS, measured in the finished file. */ level: number }

/** Opens the finished file the way a viewer would, instead of trusting the recorder. */
async function verify(blob: Blob, name: string, label: string, expected: number, fps: number): Promise<Checked> {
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

async function record(source: Project, range: { from: number; to: number }, look: Look, signal: AbortSignal, onProgress: (v: number) => void): Promise<Checked> {
  const format = typeof MediaRecorder === "undefined" ? null : pickFormat((m) => MediaRecorder.isTypeSupported(m));
  // The stage can still be loading when the button is pressed.
  let stage = stageCanvas();
  for (let i = 0; !stage && i < 50 && !signal.aborted; i += 1) { await new Promise((ok) => setTimeout(ok, 200)); stage = stageCanvas(); }
  if (!format) throw new Error("This browser cannot record video. The sound, subtitles and recipe still work.");
  if (!stage) throw new Error("The 3D stage is not running, so there is no picture to record. The sound, subtitles and recipe still work.");
  if (!(await vocalEngine.unlock()) || !vocalEngine.output) throw new Error("Sound is blocked. Click the page and try again.");
  const { addAfterEffect } = await import("@react-three/fiber");
  const whole = playable({ ...source, loop: null });
  // Nothing is said, or written underneath, after the cut.
  const p = { ...whole, clips: whole.clips.flatMap((c) => (c.start < range.to ? [{ ...c, duration: Math.min(c.duration, range.to - c.start) }] : [])) };
  const length = range.to - range.from;
  const shown = length + (look.reveal ? revealSeconds(p.performers.length) + 1.6 : 0);
  const total = shown + creditSeconds(look.credits ? creditsOf(p).length : 0) + (look.endCard ? CARD : 0), before = useCurtain.getState().open;
  const canvas = document.createElement("canvas");
  const k = look.full ? 1.5 : 1, [W, H] = SHAPES[look.shape];
  [canvas.width, canvas.height] = [W * k, H * k];
  const g = canvas.getContext("2d")!;
  g.scale(k, k);
  g.imageSmoothingQuality = "high";
  const fonts = { display: getComputedStyle(document.querySelector(".font-display") ?? document.body).fontFamily, body: getComputedStyle(document.body).fontFamily };

  const ctx = vocalEngine.output.context;
  const sound = vocalEngine.getRecordingStream();
  if (!sound) throw new Error("Sound is blocked. Click the page and try again.");
  // Online video is played at about -14 LUFS. The mix is measured first, then turned up or down by that much on its way into the file only.
  const { check } = await renderProject({ ...source, loop: null }, assetBuffers, { ...range, signal });
  if (check.silent) throw new Error("This part of the scene is silent.");
  const tap = (ctx as AudioContext).createMediaStreamSource(sound), boost = ctx.createGain(), guard = ctx.createDynamicsCompressor(), mixed = (ctx as AudioContext).createMediaStreamDestination();
  boost.gain.value = Math.min(6, 10 ** ((TARGET - (check.loudness ?? TARGET)) / 20));
  guard.threshold.value = -3;
  guard.knee.value = 2;
  guard.ratio.value = 20;
  guard.attack.value = 0.002;
  guard.release.value = 0.1;
  tap.connect(boost).connect(guard).connect(mixed);
  const video = canvas.captureStream(30);
  const recorder = new MediaRecorder(new MediaStream([...video.getVideoTracks(), ...mixed.stream.getAudioTracks()]), { mimeType: format.mime, videoBitsPerSecond: look.full ? 14_000_000 : 6_000_000, audioBitsPerSecond: 160_000 });
  const parts: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const stopped = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });

  const resume = player.position;
  let undraw = () => {}, drawn = 0;
  let hidden = () => {};
  try {
    player.pause();
    player.forget();
    setClean(true);
    player.seek(range.from);
    if (look.full) {
      // The stage is drawn as large as the video needs, not enlarged afterwards.
      const tall = look.shape === "portrait";
      setFilming(Math.min(3, Math.max(1, (W * k) / stage.clientWidth, ((tall ? W * 1.15 : H) * k) / stage.clientHeight)));
      await new Promise((ok) => setTimeout(ok, 700));
    }
    if (look.reveal) setCurtain(false, true);
    drawFrame(g, stage, p, look, 0, range.from, shown, fonts);
    recorder.start(500);
    if (!(await player.play({ ...source, loop: null }, assetBuffers))) throw new Error("Your browser blocked sound. Click again.");
    const t0 = ctx.currentTime;
    await new Promise<void>((resolve, reject) => {
      let cut = false;
      hidden = () => document.hidden && reject(new Error("The tab went into the background, which freezes the picture. Keep it in front while recording."));
      document.addEventListener("visibilitychange", hidden);
      signal.addEventListener("abort", () => reject(new DOMException("Cancelled.", "AbortError")), { once: true });
      // Straight after the stage has rendered, while its pixels are still there to copy.
      undraw = addAfterEffect(() => {
        const t = ctx.currentTime - t0;
        if (t >= length && !cut) {
          cut = true;
          // At the real end the player stops by itself, after the last echo.
          if (range.to < projectEnd(whole) - 0.05) player.pause();
          if (look.reveal) setCurtain(true);
        }
        if (t >= total) return resolve();
        try {
          drawFrame(g, stage, p, look, t, range.from, shown, fonts);
          drawn += 1;
        } catch (err) {
          reject(err as Error);
        }
        onProgress(t / total);
      });
    });
  } finally {
    undraw();
    setClean(false);
    setFilming(0);
    document.removeEventListener("visibilitychange", hidden);
    player.pause();
    player.seek(resume);
    if (look.reveal) setCurtain(before, true);
    player.sync(source);
    if (recorder.state !== "inactive") recorder.stop();
    await stopped;
    video.getTracks().forEach((t) => t.stop());
    for (const n of [tap, boost, guard]) n.disconnect();
  }
  const type = recorder.mimeType || format.mime;
  return verify(new Blob(parts, { type }), `${fileName(look.title)}-${look.shape}.${extensionOf(type)}`, format.label, total, drawn / total);
}

export function Reel({ project }: { project: Project }) {
  const end = projectEnd(project);
  const [seconds, setSeconds] = useState("30");
  const [from, setFrom] = useState(project.loop?.start ?? 0);
  const [look, setLook] = useState<Look>({ shape: "landscape", title: project.name, subtitles: true, endCard: "Every sound has a character. Every character has a voice.", reveal: true, credits: true, full: true, still: false });
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<Checked | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const stop = useRef<AbortController | null>(null);
  useEffect(() => {
    setLook((l) => ({ ...l, still: window.matchMedia("(prefers-reduced-motion: reduce)").matches }));
    return () => stop.current?.abort();
  }, []);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const range = reelRange(project, from, Number(seconds));
  const voiced = project.clips.some((c) => c.assetId);
  const name = fileName(look.title || project.name);
  const task = async (work: (signal: AbortSignal) => Promise<void>) => {
    const ctl = (stop.current = new AbortController());
    setError("");
    setNote("");
    setProgress(0);
    stopPreview();
    studio.select(null);
    try {
      await loadAssets(project.clips.flatMap((c) => c.assetId ?? []));
      await work(ctl.signal);
    } catch (err) {
      setError(ctl.signal.aborted ? "Recording cancelled." : err instanceof Error ? err.message : "The reel failed.");
    }
    setProgress(null);
  };
  const save = (data: string, type: string, file: string) => { download(new Blob([data], { type }), file); setNote(`Downloaded ${file}`); };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Length"><Select value={seconds} options={[...["15", "30", "60"].map((v) => ({ value: v, label: `${v} seconds` })), { value: "600", label: `Whole scene, ${clock(end)}` }]} onChange={setSeconds} /></Field>
        <Field label="Shape"><Select value={look.shape} options={[{ value: "landscape", label: "Landscape" }, { value: "portrait", label: "Portrait" }]} onChange={(shape) => setLook({ ...look, shape })} /></Field>
        <Field label="Size"><Select value={look.full ? "1080" : "720"} options={[{ value: "1080", label: "Full HD, 1080p" }, { value: "720", label: "HD, 720p" }]} onChange={(v) => setLook({ ...look, full: v === "1080" })} /></Field>
      </div>
      {end > Number(seconds) && <Slider label="Starts at" value={range.from} min={0} max={end - 1} step={0.1} show={clock} onChange={setFrom} />}
      <Field label="Title"><input className={inputClass} maxLength={60} value={look.title} onChange={(e) => setLook({ ...look, title: e.target.value })} /></Field>
      <Field label="End card, or leave empty for none"><input className={inputClass} maxLength={120} value={look.endCard} onChange={(e) => setLook({ ...look, endCard: e.target.value })} /></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={look.subtitles} onChange={(e) => setLook({ ...look, subtitles: e.target.checked })} />Subtitles in the picture</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={look.reveal} onChange={(e) => setLook({ ...look, reveal: e.target.checked })} />End by revealing the cast</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={look.credits} onChange={(e) => setLook({ ...look, credits: e.target.checked })} />Credits with everyone's voice</label>
      <p className="text-xs text-[#FFF1D6]/65">{(range.to - range.from).toFixed(1)} s of the scene{seconds !== "600" && range.to - range.from < Number(seconds) - 0.1 ? ", because it ends there" : ""}. Video is recorded in real time, so keep this tab in front.</p>
      {progress === null ? (
        <div className="flex flex-wrap gap-2">
          <Button tone="main" disabled={!voiced || !look.title.trim()} onClick={() => void task(async (signal) => { setResult(null); setResult(await record(project, range, look, signal, setProgress)); })}>Record video</Button>
          <Button disabled={!voiced} onClick={() => void task(async (signal) => {
            const r = await renderProject(project, assetBuffers, { ...range, onProgress: setProgress, signal });
            if (r.check.silent) throw new Error("This part of the scene is silent.");
            download(r.wav, `${name}-reel.wav`);
            setNote(`Downloaded ${name}-reel.wav, ${r.check.seconds.toFixed(1)} s`);
          })}>Sound only</Button>
          <Button onClick={() => { const srt = toSrt(reelScene(playable(project), range.from, range.to)); if (srt) save(srt, "text/plain", `${name}-reel.srt`); else setError("Nobody speaks in this part."); }}>Subtitles</Button>
          <Button onClick={() => save(JSON.stringify({ kind: "vocalverse-reel", project: project.name, version: project.variations.find((v) => v.id === project.variationId)?.name ?? null, ...range, ...look, performances: reelScene(playable(project), range.from, range.to).clips.map((c) => ({ performer: project.performers.find((a) => a.id === c.performerId)?.name, text: c.text, start: c.start, seconds: c.duration, ...(c.assetId ? (({ model, speaker, language, settings }) => ({ model, speaker, language, settings }))(project.assets[c.assetId]) : {}) })) }, null, 2), "application/json", `${name}-reel-recipe.json`)}>Recipe</Button>
        </div>
      ) : (
        <div className="flex items-center gap-3"><progress className="h-2 flex-1 accent-[#54D6A5]" value={progress} max={1} aria-label="Reel progress" /><Button onClick={() => stop.current?.abort()}>Cancel</Button></div>
      )}
      {!voiced && <p className="text-xs text-[#FFCA58]">Nothing is voiced yet, so there is nothing to film.</p>}
      {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
      {note && <p role="status" className="text-sm text-[#54D6A5]">{note}</p>}
      {result && (
        <div className="space-y-2 rounded-md bg-[#0E1020] p-3 text-sm">
          <video controls playsInline src={result.url} className="mx-auto max-h-72 max-w-full" />
          <p role="status">{result.label}, {result.width} × {result.height}, {result.seconds.toFixed(1)} s, {(result.bytes / 1e6).toFixed(1)} MB, about {Math.round(result.fps)} pictures a second, {Number.isFinite(result.level) ? `loudness ${result.level.toFixed(1)} LUFS` : "very quiet"}. Opened and checked: it plays and has sound.</p>
          <a href={result.url} download={result.name} className="inline-block rounded-md bg-[#FFCA58] px-3 py-2 text-xs font-bold text-[#15172B] focus-visible:outline-2 focus-visible:outline-[#FFF1D6]">Download {result.name}</a>
        </div>
      )}
    </div>
  );
}
