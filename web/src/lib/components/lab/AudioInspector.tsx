"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Play, Repeat, Square, ZoomIn, ZoomOut } from "lucide-react";
import { Button, Field, inputClass, Modal, Select } from "@/lib/components/ui";
import { connectEffect } from "@/lib/audio/graph";
import { encodeWav } from "@/lib/audio/render";
import { readingOf, spectrogramOf, type Reading } from "@/lib/lab/analyse";
import type { Experiment } from "@/lib/lab/experiments";
import { FLOOR_DB, type Spectrogram } from "@/lib/lab/fft";
import { loadAsset, previewBuffer, stopPreview } from "@/lib/project/assets";
import { download } from "@/lib/project/files";
import { EFFECTS, type Asset, type Effect } from "@/lib/project/schema";
import { FailureSelect } from "./Runs";

const WAVE = 110;
const SPEC = 190;
/** One hue, dark to light, from the panel colour up. */
const RAMP = Array.from({ length: 256 }, (_, i) => {
  const stops = [[14, 16, 32], [92, 60, 40], [200, 130, 50], [255, 202, 88], [255, 241, 214]];
  const t = (i / 255) * 4;
  const k = Math.min(3, Math.floor(t));
  return stops[k].map((v, c) => Math.round(v + (stops[k + 1][c] - v) * (t - k)));
});

/** A studio recording as a run, so both can be inspected and reported the same way. */
export const runOfAsset = (a: Asset): Experiment => ({
  id: a.id, category: "character", text: a.text, model: a.model, speaker: a.speaker, language: a.language, settings: (a.settings ?? {}) as Experiment["settings"], trial: 1, at: a.createdAt, requestId: a.requestId,
  ok: true, error: null, cached: false, retries: 0, latencyMs: a.latencyMs ?? null, seconds: a.duration, rating: null, failure: null, notes: "",
});

async function process(buf: AudioBuffer, effect: Effect): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(1, buf.length + Math.round(buf.sampleRate * 0.4), buf.sampleRate);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const undo = connectEffect(ctx, effect, src, ctx.destination);
  src.start();
  const out = await ctx.startRendering();
  undo();
  return out;
}

export function InspectorDialog({ run: e, onClose, onSave, onReport, onReveal }: { run: Experiment; onClose: () => void; onReveal?: () => void; onSave: (change: Partial<Experiment>) => void; onReport: () => void }) {
  return <Modal title="Audio inspector" open wide onClose={() => { stopPreview(); onClose(); }}><Inspect key={e.id} e={e} onSave={onSave} onReport={onReport} />{onReveal && <Button className="mt-4" onClick={() => { stopPreview(); onReveal(); }}>Hear it become a background</Button>}</Modal>;
}

function Inspect({ e, onSave, onReport }: { e: Experiment; onSave: (change: Partial<Experiment>) => void; onReport: () => void }) {
  const [raw, setRaw] = useState<AudioBuffer | null>(null);
  const [effect, setEffect] = useState<Effect>("none");
  const [buf, setBuf] = useState<AudioBuffer | null>(null);
  const [read, setRead] = useState<Reading | null>(null);
  const [spec, setSpec] = useState<Spectrogram | null>(null);
  const [error, setError] = useState("");
  const [view, setView] = useState({ from: 0, to: 1 });
  const [sel, setSel] = useState<{ from: number; to: number } | null>(e.problem ? { from: e.problem.from, to: e.problem.to } : null);
  const [loop, setLoop] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [hover, setHover] = useState<{ x: number; t: number; hz: number | null } | null>(null);
  const [mark, setMark] = useState({ failure: e.failure, notes: e.notes, expected: e.problem?.expected ?? "", suggestion: e.problem?.suggestion ?? "" });
  const wave = useRef<HTMLCanvasElement>(null);
  const heat = useRef<HTMLCanvasElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const clock = useRef<(() => number) | null>(null);
  const grab = useRef<number | null>(null);
  const [width, setWidth] = useState(800);

  useEffect(() => {
    loadAsset(e.id).then((b) => {
      if (!b) return setError("That recording is no longer in this browser.");
      setRaw(b);
      setView({ from: 0, to: b.duration });
    }, (err: Error) => setError(err.message));
    return stopPreview;
  }, [e.id]);
  useEffect(() => {
    if (!raw) return;
    let on = true;
    stopPreview();
    setSpec(null);
    void (effect === "none" ? Promise.resolve(raw) : process(raw, effect)).then(async (b) => {
      if (!on) return;
      setBuf(b);
      const [r, s] = await Promise.all([readingOf(b), spectrogramOf(b)]);
      if (on) { setRead(r); setSpec(s); }
    }).catch((err: Error) => on && setError(err.message));
    return () => { on = false; };
  }, [raw, effect]);
  useEffect(() => {
    if (!box.current) return;
    const o = new ResizeObserver(([k]) => setWidth(Math.max(200, Math.floor(k.contentRect.width))));
    o.observe(box.current);
    return () => o.disconnect();
  }, [buf]);

  const span = view.to - view.from;
  const px = useCallback((t: number) => ((t - view.from) / span) * width, [view.from, span, width]);

  useEffect(() => {
    const g = wave.current?.getContext("2d");
    if (!g || !buf) return;
    const data = buf.getChannelData(0);
    g.clearRect(0, 0, width, WAVE);
    g.fillStyle = "#54D6A5";
    for (let x = 0; x < width; x += 1) {
      const a = Math.floor((view.from + (x / width) * span) * buf.sampleRate);
      const b = Math.max(a + 1, Math.floor((view.from + ((x + 1) / width) * span) * buf.sampleRate));
      let lo = 1;
      let hi = -1;
      for (let i = a; i < b && i < data.length; i += 1) { lo = Math.min(lo, data[i]); hi = Math.max(hi, data[i]); }
      if (hi >= lo) g.fillRect(x, (WAVE / 2) * (1 - hi), 1, Math.max(1, (WAVE / 2) * (hi - lo)));
    }
  }, [buf, view.from, span, width]);

  // The whole picture is painted once; zooming only stretches the part in view.
  const picture = useMemo(() => {
    if (!spec) return null;
    const c = document.createElement("canvas");
    c.width = spec.columns;
    c.height = spec.bins;
    const g = c.getContext("2d")!;
    const img = g.createImageData(spec.columns, spec.bins);
    for (let x = 0; x < spec.columns; x += 1) for (let b = 0; b < spec.bins; b += 1) img.data.set([...RAMP[spec.cells[x * spec.bins + b]], 255], ((spec.bins - 1 - b) * spec.columns + x) * 4);
    g.putImageData(img, 0, 0);
    return c;
  }, [spec]);
  useEffect(() => {
    const g = heat.current?.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, width, SPEC);
    if (picture && buf) g.drawImage(picture, (view.from / buf.duration) * picture.width, 0, Math.max(1, (span / buf.duration) * picture.width), picture.height, 0, 0, width, SPEC);
  }, [picture, buf, view.from, span, width]);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const t = clock.current?.();
      if (head.current) {
        head.current.style.opacity = t === undefined ? "0" : "1";
        if (t !== undefined) head.current.style.transform = `translateX(${px(t)}px)`;
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [px]);

  if (error) return <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>;
  if (!buf) return <p className="text-sm">Opening the recording…</p>;

  const play = async () => {
    if (playing) return stopPreview();
    setPlaying(true);
    await previewBuffer(buf, undefined, { from: sel?.from ?? view.from, seconds: sel ? sel.to - sel.from : span, loop, onStart: (c) => { clock.current = c; } }).catch((err: Error) => setError(err.message));
    clock.current = null;
    setPlaying(false);
  };
  const zoom = (k: number) => {
    const mid = sel ? (sel.from + sel.to) / 2 : (view.from + view.to) / 2;
    const size = Math.min(buf.duration, Math.max(0.05, span * k));
    const from = Math.max(0, Math.min(buf.duration - size, mid - size / 2));
    setView({ from, to: from + size });
  };
  const at = (ev: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { t: Math.max(0, Math.min(buf.duration, view.from + ((ev.clientX - r.left) / r.width) * span)), x: ev.clientX - r.left, y: ev.clientY - r.top };
  };
  const cut = () => {
    const a = Math.floor((sel?.from ?? 0) * buf.sampleRate);
    const b = Math.floor((sel?.to ?? buf.duration) * buf.sampleRate);
    download(new Blob([encodeWav({ sampleRate: buf.sampleRate, channels: [buf.getChannelData(0).slice(a, b)] })], { type: "audio/wav" }), `selection-${(sel?.from ?? 0).toFixed(2)}s.wav`);
  };
  const quiet = read ? [...read.pauses] : [];
  const facts: [string, string][] = read ? [
    ["Length", `${read.seconds.toFixed(2)} s`], ["Sample rate", `${buf.sampleRate / 1000} kHz, ${buf.numberOfChannels === 1 ? "mono" : "stereo"}`], ["Peak", `${read.peakDb.toFixed(1)} dBFS`], ["Average level", `${read.rmsDb.toFixed(1)} dBFS`],
    ["Silence", `${Math.round(read.silenceRatio * 100)}%, ${read.pauses.length} ${read.pauses.length === 1 ? "pause" : "pauses"}`], ["Clipped samples", String(read.clipped)], ["Median pitch", read.f0 ? `${Math.round(read.f0.median)} Hz` : "no clear pitch"],
  ] : [];

  return (
    <div className="space-y-4">
      <p className="text-sm">{e.text} <span className="text-xs text-[#FFF1D6]/65">{e.model}, {e.speaker.replaceAll("_", " ")}</span></p>
      <div className="flex flex-wrap items-center gap-2">
        <Button tone="main" onClick={() => void play()}>{playing ? <Square className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}{playing ? "Stop" : sel ? "Play selection" : "Play"}</Button>
        <Button tone="quiet" on={loop} onClick={() => setLoop(!loop)}><Repeat className="h-4 w-4" aria-hidden />Loop</Button>
        <Button tone="quiet" aria-label="Zoom in" onClick={() => zoom(0.5)}><ZoomIn className="h-4 w-4" aria-hidden /></Button>
        <Button tone="quiet" aria-label="Zoom out" onClick={() => zoom(2)}><ZoomOut className="h-4 w-4" aria-hidden /></Button>
        <Button tone="quiet" onClick={() => { setView({ from: 0, to: buf.duration }); setSel(null); }}>Show all</Button>
        <label className="ml-auto flex items-center gap-2 text-xs">Listen through <Select value={effect} options={EFFECTS.map((v) => ({ value: v, label: v === "none" ? "nothing (raw)" : v }))} onChange={setEffect} /></label>
      </div>

      <div
        ref={box} className="relative cursor-crosshair touch-none select-none overflow-hidden rounded-md bg-[#0E1020]"
        onPointerDown={(ev) => { ev.currentTarget.setPointerCapture(ev.pointerId); grab.current = at(ev).t; setSel(null); }}
        onPointerMove={(ev) => {
          const p = at(ev);
          setHover({ x: p.x, t: p.t, hz: p.y > WAVE + 1 && spec ? Math.round((1 - (p.y - WAVE - 1) / SPEC) * spec.topHz) : null });
          if (grab.current !== null && Math.abs(p.t - grab.current) > span * 0.005) setSel({ from: Math.min(grab.current, p.t), to: Math.max(grab.current, p.t) });
        }}
        onPointerUp={() => { grab.current = null; }} onPointerLeave={() => setHover(null)}
      >
        <canvas ref={wave} width={width} height={WAVE} className="block" role="img" aria-label="Waveform" />
        <canvas ref={heat} width={width} height={SPEC} className="mt-px block" role="img" aria-label="Spectrogram, 0 to 8 kHz" />
        {spec && [2000, 4000, 6000].filter((hz) => hz < spec.topHz).map((hz) => <span key={hz} className="pointer-events-none absolute left-1 text-[10px] text-[#FFF1D6]/80 [text-shadow:0_0_3px_#0E1020]" style={{ top: WAVE + 1 + SPEC * (1 - hz / spec.topHz) - 7 }}>{hz / 1000} kHz</span>)}
        {!spec && <span className="absolute left-2 text-xs text-[#FFF1D6]/60" style={{ top: WAVE + 12 }}>Drawing the spectrogram…</span>}
        {quiet.map((q) => <span key={q.from} title="Silence" className="pointer-events-none absolute top-0 border-t-2 border-[#FFF1D6]/60 bg-[#FFF1D6]/8" style={{ left: px(q.from), width: px(q.to) - px(q.from), height: WAVE }} />)}
        {e.problem && <span className="pointer-events-none absolute inset-y-0 border-x-2 border-[#FF8B92]" style={{ left: px(e.problem.from), width: Math.max(2, px(e.problem.to) - px(e.problem.from)) }}><span className="absolute left-1 top-0 whitespace-nowrap text-[10px] text-[#FF8B92]">{e.failure ?? "marked"}</span></span>}
        {sel && <span className="pointer-events-none absolute inset-y-0 border-x border-[#9B78FF] bg-[#9B78FF]/25" style={{ left: px(sel.from), width: px(sel.to) - px(sel.from) }} />}
        <div ref={head} className="pointer-events-none absolute inset-y-0 left-0 w-px bg-[#FFF1D6] opacity-0" />
        {hover && <span className="pointer-events-none absolute top-1 whitespace-nowrap rounded bg-[#15172B] px-1.5 py-0.5 text-[11px] tabular-nums" style={hover.x > width - 130 ? { right: width - hover.x + 8 } : { left: hover.x + 8 }}>{hover.t.toFixed(2)} s{hover.hz !== null ? `, ${hover.hz} Hz` : ""}</span>}
      </div>
      {span < buf.duration - 0.001 && <input type="range" aria-label="Scroll through the recording" className="w-full accent-[#FFCA58]" min={0} max={buf.duration - span} step={0.01} value={view.from} onChange={(ev) => setView({ from: Number(ev.target.value), to: Number(ev.target.value) + span })} />}
      <p className="text-xs text-[#FFF1D6]/65">Drag to select. Brighter means louder, down to {FLOOR_DB} dB below the loudest moment. Pale bands are silence.</p>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">{facts.map(([k, v]) => <div key={k}><dt className="text-xs text-[#FFF1D6]/60">{k}</dt><dd className="tabular-nums">{v}</dd></div>)}</dl>

      <fieldset className="grid gap-3 border-t border-[#FFF1D6]/10 pt-4 sm:grid-cols-2">
        <legend className="sr-only">Mark a problem</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["from", "to"] as const).map((k) => (
            <Field key={k} label={k === "from" ? "Selection starts (s)" : "Selection ends (s)"}>
              <input type="number" className={inputClass} min={0} max={buf.duration} step={0.01} value={sel ? Number(sel[k].toFixed(2)) : ""} onChange={(ev) => {
                const v = Math.max(0, Math.min(buf.duration, Number(ev.target.value)));
                const next = { from: sel?.from ?? 0, to: sel?.to ?? buf.duration, [k]: v };
                if (next.to > next.from) setSel(next);
              }} />
            </Field>
          ))}
        </div>
        <Field label="What went wrong there"><FailureSelect value={mark.failure} onChange={(failure) => setMark({ ...mark, failure })} /></Field>
        <Field label="What you heard"><input className={inputClass} maxLength={400} value={mark.notes} onChange={(ev) => setMark({ ...mark, notes: ev.target.value })} /></Field>
        <Field label="What you expected"><input className={inputClass} maxLength={300} value={mark.expected} onChange={(ev) => setMark({ ...mark, expected: ev.target.value })} /></Field>
        <div className="sm:col-span-2"><Field label="Suggestion, if you have one"><input className={inputClass} maxLength={400} value={mark.suggestion} onChange={(ev) => setMark({ ...mark, suggestion: ev.target.value })} /></Field></div>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Button disabled={!mark.failure} onClick={() => onSave({ failure: mark.failure, notes: mark.notes, problem: { from: sel?.from ?? 0, to: sel?.to ?? raw!.duration, expected: mark.expected, suggestion: mark.suggestion } })}>Mark this problem</Button>
          <Button onClick={cut}>Download {sel ? "selection" : "as WAV"}</Button>
          <Button tone="main" disabled={!e.failure} onClick={onReport} title={e.failure ? undefined : "Mark the problem first"}>Create reproducible feedback report</Button>
        </div>
      </fieldset>
    </div>
  );
}
