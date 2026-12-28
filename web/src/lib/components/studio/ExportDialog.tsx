"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Reel } from "./Reel";
import { Button, Modal, Select, Field } from "@/lib/components/ui";
import { renderProject, type AudioCheck } from "@/lib/audio/render";
import { assetBuffers, loadAssets } from "@/lib/project/assets";
import { db } from "@/lib/project/db";
import { download, editedScript, fileName, originalScript, packProject, scenesOf, toSrt, zip } from "@/lib/project/files";
import { viewOf } from "@/lib/project/variations";
import type { Project } from "@/lib/project/schema";

type Kind = "mix" | "stems" | "loop" | "project" | "subtitles" | "plan" | "reel" | "scene" | "original" | "edited" | "archive";

/** Common delivery levels, in LUFS. */
const LEVELS = { online: { label: "Online video, −14 LUFS", target: -14 }, podcast: { label: "Podcast, −16 LUFS", target: -16 }, broadcast: { label: "Broadcast, −23 LUFS", target: -23 }, mix: { label: "As mixed", target: undefined } };

export function ExportDialog({ project: current, open, onClose }: { project: Project; open: boolean; onClose: () => void }) {
  const [version, setVersion] = useState("");
  const project = useMemo(() => (current.variations.some((v) => v.id === version) && version !== current.variationId ? viewOf(current, version) : current), [current, version]);
  const [kind, setKind] = useState<Kind>("mix");
  const [scene, setScene] = useState("0");
  const [level, setLevel] = useState<keyof typeof LEVELS>("online");
  const scenes = useMemo(() => scenesOf(project), [project]);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<{ name: string; check?: AudioCheck; missing: number } | null>(null);
  const [error, setError] = useState("");
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => { setResult(null); setError(""); }, [kind, open]);

  const run = async () => {
    const ctl = (stop.current = new AbortController());
    const chosen = project.variations.find((v) => v.id === project.variationId);
    const base = fileName(chosen && kind !== "project" ? `${project.name} ${chosen.name}` : project.name);
    setError("");
    setResult(null);
    setProgress(0);
    try {
      await loadAssets(project.clips.flatMap((c) => c.assetId ?? []));
      if (kind === "mix" || kind === "loop" || kind === "scene") {
        const range: { from?: number; to?: number } = kind === "loop" && project.loop ? { from: project.loop.start, to: project.loop.end } : kind === "scene" ? scenes[Number(scene)] ?? scenes[0] : {};
        const r = await renderProject(project, assetBuffers, { from: range.from, to: range.to, target: LEVELS[level].target, onProgress: setProgress, signal: ctl.signal });
        if (r.check.silent) throw new Error("The mix came out silent, so nothing was downloaded. Voice some lines or unmute someone.");
        const name = `${base}${kind === "loop" ? "-loop" : kind === "scene" ? `-scene-${Number(scene) + 1}` : ""}.wav`;
        download(r.wav, name);
        setResult({ name, check: r.check, missing: r.missing.length });
      } else if (kind === "stems") {
        const files: { name: string; data: Uint8Array }[] = [];
        const cast = project.performers.filter((p) => project.clips.some((c) => c.performerId === p.id && c.assetId));
        let missing = 0;
        for (const [i, p] of cast.entries()) {
          const solo = { ...project, performers: project.performers.map((q) => ({ ...q, solo: q.id === p.id, mute: q.id !== p.id })) };
          const r = await renderProject(solo, assetBuffers, { onProgress: (v) => setProgress((i + v) / cast.length), signal: ctl.signal });
          missing += r.missing.length ? 1 : 0;
          if (!r.check.silent) files.push({ name: `${String(i + 1).padStart(2, "0")}-${fileName(p.name)}.wav`, data: new Uint8Array(await r.wav.arrayBuffer()) });
        }
        if (!files.length) throw new Error("There is no audio to export yet.");
        download(zip(files), `${base}-stems.zip`);
        setResult({ name: `${files.length} stems in ${base}-stems.zip`, missing });
      } else if (kind === "project") {
        download(await packProject(current, (id) => db.get<Blob>("audio", id)), `${base}.vocalverse.json`);
        setResult({ name: `${base}.vocalverse.json`, missing: 0 });
      } else if (kind === "original" || kind === "edited") {
        const text = kind === "original" ? originalScript(project) : editedScript(project);
        if (!text) throw new Error("This project was not made from a text.");
        download(new Blob([text], { type: "text/plain" }), `${base}-${kind}-script.txt`);
        setResult({ name: `${base}-${kind}-script.txt`, missing: 0 });
      } else if (kind === "archive") {
        // Every version, so a project in three languages leaves with all three.
        const versions = current.variations.length ? current.variations.map((v) => ({ name: `${fileName(v.name)}/`, p: viewOf(current, v.id) })) : [{ name: "", p: current }];
        const files: { name: string; data: Uint8Array }[] = [], text = (name: string, s: string) => s && files.push({ name, data: new TextEncoder().encode(s) });
        let missing = 0;
        await loadAssets(versions.flatMap((v) => v.p.clips.flatMap((c) => c.assetId ?? [])));
        for (const [i, v] of versions.entries()) {
          text(`${v.name}script.txt`, editedScript(v.p));
          text(`${v.name}subtitles.srt`, toSrt(v.p));
          if (!v.p.clips.some((c) => c.assetId)) { missing += v.p.clips.length; continue; }
          const r = await renderProject(v.p, assetBuffers, { onProgress: (n) => setProgress((i + n) / versions.length), signal: ctl.signal });
          missing += r.missing.length;
          if (!r.check.silent) files.push({ name: `${v.name}mix.wav`, data: new Uint8Array(await r.wav.arrayBuffer()) });
        }
        text("original-script.txt", originalScript(current));
        files.push({ name: "project.vocalverse.json", data: new Uint8Array(await (await packProject(current, (id) => db.get<Blob>("audio", id))).arrayBuffer()) });
        download(zip(files), `${fileName(current.name)}-archive.zip`);
        setResult({ name: `${files.length} files in ${fileName(current.name)}-archive.zip`, missing });
      } else if (kind === "subtitles") {
        const srt = toSrt(project);
        if (!srt) throw new Error("This scene has no dialogue.");
        download(new Blob([srt], { type: "text/plain" }), `${base}.srt`);
        setResult({ name: `${base}.srt`, missing: 0 });
      } else {
        download(new Blob([JSON.stringify(project, null, 2)], { type: "application/json" }), `${base}-scene.json`);
        setResult({ name: `${base}-scene.json`, missing: 0 });
      }
    } catch (err) {
      setError(ctl.signal.aborted ? "Export cancelled." : err instanceof Error ? err.message : "Export failed.");
    } finally {
      setProgress(null);
    }
  };

  const c = result?.check;
  return (
    <Modal title="Export" open={open} onClose={() => { stop.current?.abort(); onClose(); }}>
      <div className="space-y-4">
        {current.variations.length > 1 && !["project", "reel", "archive", "original"].includes(kind) && (
          <Field label="Which version"><Select value={project.variationId ?? ""} options={current.variations.map((v) => ({ value: v.id, label: v.name }))} onChange={(v) => { setVersion(v); setResult(null); }} /></Field>
        )}
        <Field label="What to export">
          <Select value={kind} onChange={setKind} options={[
            { value: "mix", label: "Full mix, stereo WAV" },
            { value: "reel", label: "Director's reel, a short video" },
            { value: "stems", label: "One WAV per performer, zipped" },
            ...(project.loop ? [{ value: "loop" as const, label: "Loop region only, WAV" }] : []),
            ...(scenes.length > 1 ? [{ value: "scene" as const, label: "One scene only, WAV" }] : []),
            { value: "archive", label: "Everything, zipped: each version's mix, script and subtitles, and the project" },
            { value: "edited", label: "Script as performed, text" },
            ...(current.source ? [{ value: "original" as const, label: "Original script, text" }] : []),
            { value: "subtitles", label: "Subtitles, SRT" },
            { value: "project", label: "Whole project with audio, to open elsewhere" },
            { value: "plan", label: "Scene data only, JSON" },
          ]} />
        </Field>
        {kind === "scene" && <Field label="Which scene"><Select value={scene} options={scenes.map((s, i) => ({ value: String(i), label: s.name }))} onChange={setScene} /></Field>}
        {["mix", "loop", "scene"].includes(kind) && <Field label="Loudness"><Select value={level} options={(Object.keys(LEVELS) as (keyof typeof LEVELS)[]).map((v) => ({ value: v, label: LEVELS[v].label }))} onChange={setLevel} /></Field>}
        {kind === "reel" ? <Reel project={current} /> : progress === null ? (
          <Button tone="main" onClick={() => void run()}>Export</Button>
        ) : (
          <div className="flex items-center gap-3">
            <progress className="h-2 flex-1 accent-[#54D6A5]" value={progress} max={1} aria-label="Export progress" />
            <Button onClick={() => stop.current?.abort()}>Cancel</Button>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
        {result && (
          <div role="status" className="rounded-md bg-[#0E1020] p-3 text-sm">
            <p className="font-bold text-[#54D6A5]">Downloaded {result.name}</p>
            {c && <p className="mt-1 text-[#FFF1D6]/80">{c.seconds.toFixed(1)} s, {c.sampleRate / 1000} kHz, {c.channels === 2 ? "stereo" : "mono"}, {c.loudness !== undefined && Number.isFinite(c.loudness) ? `loudness ${c.loudness.toFixed(1)} LUFS, ` : ""}peak {(20 * Math.log10(c.peak)).toFixed(1)} dB, {c.clippedSamples ? `${c.clippedSamples} clipped samples` : "no clipping"}</p>}
            {result.missing > 0 && <p className="mt-1 text-[#FFCA58]">{result.missing} {result.missing === 1 ? "line has" : "lines have"} no audio yet and {result.missing === 1 ? "is" : "are"} silent in this file.</p>}
          </div>
        )}
      </div>
    </Modal>
  );
}
