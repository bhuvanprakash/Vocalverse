"use client";

import React, { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { Button, Field, Modal, Select } from "@/lib/components/ui";
import { canShrink, LEVELS, toAac, type Level } from "@/lib/audio/deliver";
import { loudness, master } from "@/lib/audio/loudness";
import { encodeWav, inspect, type AudioCheck, type Channels } from "@/lib/audio/render";
import type { Checked } from "@/lib/project/checkVideo";
import { download, fileName, zip } from "@/lib/project/files";
import type { Shape } from "./becomeVideo";

type Work = (signal: AbortSignal, onProgress: (v: number) => void) => Promise<Channels>;
export interface Way {
  id: string;
  label: string;
  about: string;
  sound?: Work;
  /** Only WAV: a small file adds a sliver of silence, and the seam would be heard. */
  loops?: boolean;
  /** Several files that still add up to the mix, so their levels are left alone. */
  parts?: (signal: AbortSignal, onProgress: (v: number) => void) => Promise<{ name: string; sound: Channels }[]>;
  video?: (shape: Shape, signal: AbortSignal, onProgress: (v: number) => void) => Promise<Checked>;
}

/** The export button of a Playground tool, and what is behind it. */
export function ExportSound({ name, ways, disabled, onOpen }: { name: string; ways: Way[]; disabled?: boolean; onOpen: () => void }) {
  const [open, setOpen] = useState(false);
  const [id, setId] = useState(ways[0].id);
  const [level, setLevel] = useState<Level>("online");
  const [shape, setShape] = useState<Shape>("square");
  const [small, setSmall] = useState(false), [shrinks, setShrinks] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [done, setDone] = useState<{ name: string; check?: AudioCheck } | null>(null);
  const [film, setFilm] = useState<Checked | null>(null);
  const [error, setError] = useState("");
  const stop = useRef<AbortController | null>(null);
  const way = ways.find((w) => w.id === id) ?? ways[0];
  useEffect(() => { void canShrink().then(setShrinks); return () => stop.current?.abort(); }, []);
  useEffect(() => () => { if (film) URL.revokeObjectURL(film.url); }, [film]);
  const clear = () => { setDone(null); setFilm(null); setError(""); };

  const run = async () => {
    const ctl = (stop.current = new AbortController()), base = `${name}${way.id === "mix" ? "" : `-${way.id}`}`;
    clear();
    setProgress(0);
    try {
      if (way.video) setFilm(await way.video(shape, ctl.signal, setProgress));
      else if (way.parts) {
        const parts = (await way.parts(ctl.signal, setProgress)).filter((p) => !inspect(p.sound).silent);
        ctl.signal.throwIfAborted();
        if (!parts.length) throw new Error("There is no sound to export yet.");
        const peak = Math.max(...parts.map((p) => inspect(p.sound).peak)), k = peak > 0.98 ? 0.98 / peak : 1;
        for (const p of parts) for (const c of p.sound.channels) for (let i = 0; i < c.length; i += 1) c[i] *= k;
        const file = `${base}.zip`;
        download(zip(parts.map((p, i) => ({ name: `${String(i + 1).padStart(2, "0")}-${fileName(p.name)}.wav`, data: new Uint8Array(encodeWav(p.sound)) }))), file);
        setDone({ name: `${parts.length} WAV files in ${file}` });
      } else {
        const sound = await way.sound!(ctl.signal, setProgress), target = LEVELS[level].target;
        ctl.signal.throwIfAborted();
        const { silent, peak } = inspect(sound);
        if (silent) throw new Error("It came out silent, so nothing was downloaded.");
        if (target !== undefined) master(sound, target);
        else if (peak > 0.98) for (const c of sound.channels) for (let i = 0; i < c.length; i += 1) c[i] *= 0.98 / peak;
        const aac = small && !way.loops, file = `${base}.${aac ? "aac" : "wav"}`;
        download(aac ? await toAac(sound) : new Blob([encodeWav(sound)], { type: "audio/wav" }), file);
        setDone({ name: file, check: { ...inspect(sound), loudness: loudness(sound) } });
      }
    } catch (e) {
      setError(ctl.signal.aborted ? "Export cancelled." : e instanceof Error ? e.message : "The export failed.");
    }
    setProgress(null);
  };

  const busy = progress !== null, c = done?.check;
  return (
    <>
      <Button className="!min-h-11" disabled={disabled} onClick={() => { onOpen(); clear(); setOpen(true); }}><Download className="h-4 w-4" aria-hidden />Export</Button>
      <Modal title="Export" open={open} onClose={() => { stop.current?.abort(); setOpen(false); }}>
        <div className="space-y-4">
          <fieldset disabled={busy} className="space-y-4">
            <Field label="What to export"><Select value={way.id} options={ways.map((w) => ({ value: w.id, label: w.label }))} onChange={(v) => { setId(v); clear(); }} /></Field>
            <p className="text-sm text-[#FFF1D6]/75">{way.about}</p>
            {way.video && <Field label="Shape"><Select value={shape} options={[{ value: "square", label: "Square, for a post" }, { value: "portrait", label: "Portrait, for a reel or story" }, { value: "landscape", label: "Landscape, for YouTube" }]} onChange={(v) => { setShape(v); clear(); }} /></Field>}
            {way.sound && <Field label="Loudness"><Select value={level} options={(Object.keys(LEVELS) as Level[]).map((v) => ({ value: v, label: LEVELS[v].label }))} onChange={setLevel} /></Field>}
            {way.sound && !way.loops && shrinks && <Field label="File"><Select value={small ? "aac" : "wav"} options={[{ value: "wav", label: "WAV, full quality" }, { value: "aac", label: "AAC, a small file for sending" }]} onChange={(v) => setSmall(v === "aac")} /></Field>}
          </fieldset>
          {busy ? (
            <div className="flex items-center gap-3"><progress className="h-2 flex-1 accent-[#54D6A5]" value={progress} max={1} aria-label="Export progress" /><Button onClick={() => stop.current?.abort()}>Cancel</Button></div>
          ) : <Button tone="main" className="!min-h-11" onClick={() => void run()}>{way.video ? "Record the video" : "Export"}</Button>}
          {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
          {done && (
            <div role="status" className="rounded-md bg-[#0E1020] p-3 text-sm">
              <p className="font-bold text-[#54D6A5]">Downloaded {done.name}</p>
              {c && <p className="mt-1 text-[#FFF1D6]/80">{c.seconds.toFixed(1)} s, {c.sampleRate / 1000} kHz, stereo, {Number.isFinite(c.loudness) ? `loudness ${c.loudness!.toFixed(1)} LUFS, ` : ""}{c.clippedSamples ? `${c.clippedSamples} clipped samples` : "no clipping"}</p>}
            </div>
          )}
          {film && (
            <div className="space-y-2 rounded-md bg-[#0E1020] p-3 text-sm">
              <video controls playsInline src={film.url} className="mx-auto max-h-72 max-w-full" />
              <p role="status">{film.label}, {film.width} × {film.height}, {film.seconds.toFixed(1)} s, {(film.bytes / 1e6).toFixed(1)} MB. Opened and checked: it plays and has sound.</p>
              <a href={film.url} download={film.name} className="inline-block rounded-md bg-[#FFCA58] px-3 py-2 text-xs font-bold text-[#15172B] focus-visible:outline-2 focus-visible:outline-[#FFF1D6]">Download {film.name}</a>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
