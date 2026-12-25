"use client";

import React, { useMemo, useState } from "react";
import { Play, Trash2 } from "lucide-react";
import { Button, clock, Field, inputClass, LANGUAGE_OPTIONS, Select, Slider } from "@/lib/components/ui";
import { deleteClip, duplicateClip, patchClip, patchPerformer, removePerformer } from "@/lib/project/edit";
import { EFFECTS, EMOTIONS, ENVIRONMENTS, LIGHTINGS, X, Z, type Clip, type Performer, type Project } from "@/lib/project/schema";
import { voicesForModel } from "@/lib/project/cast";
import { assetBuffers, previewBuffer } from "@/lib/project/assets";
import { connectEffect } from "@/lib/audio/graph";
import { applyActions } from "@/lib/project/actions";
import { studio, useStudio } from "@/lib/project/store";
import { GENRES } from "@/lib/types";

const pct = (v: number) => `${Math.round(v * 100)}%`;
const times = (v: number) => `${v.toFixed(2)}×`;
const EFFECT_LABEL: Record<(typeof EFFECTS)[number], string> = { none: "None (raw voice)", radio: "Station loudspeaker", hall: "Empty hall", dark: "Behind a wall", robot: "Robot" };

export function Inspector({ project }: { project: Project }) {
  const { performerId, clipId } = useStudio();
  const clip = project.clips.find((c) => c.id === clipId);
  const performer = project.performers.find((p) => p.id === (clip?.performerId ?? performerId));
  if (clip && performer) return <ClipPanel key={clip.id} clip={clip} performer={performer} project={project} />;
  if (performer) return <PerformerPanel key={performer.id} a={performer} project={project} />;
  return <ScenePanel project={project} />;
}

function Heading({ children, sub }: { children: React.ReactNode; sub?: string }) {
  return (
    <div>
      <h2 className="font-display text-lg font-bold leading-tight">{children}</h2>
      {sub && <p className="text-xs text-[#FFF1D6]/65">{sub}</p>}
    </div>
  );
}

function ScenePanel({ project }: { project: Project }) {
  const [label, setLabel] = useState("");
  return (
    <div className="space-y-4 p-4">
      <Heading sub="Select a performer or a clip to edit it.">Scene</Heading>
      <Field label="Genre (changes voices, spacing, positions and light)">
        <Select value={project.genre} options={GENRES.map((g) => ({ value: g, label: g === "default" ? "none" : g }))} onChange={(genre) => {
          studio.edit((p) => applyActions(p, { baseRevision: p.revision, actions: [{ type: "set_genre", genre }] }));
        }} />
      </Field>
      <Field label="Set"><Select value={project.environment} options={ENVIRONMENTS.map((e) => ({ value: e, label: { station: "Railway station", street: "Rainy street", theatre: "Small theatre" }[e] }))} onChange={(environment) => studio.edit((p) => ({ ...p, environment }))} /></Field>
      <Field label="Lighting"><Select value={project.lighting} options={LIGHTINGS.map((l) => ({ value: l, label: l.replace("-", " ") }))} onChange={(lighting) => studio.edit((p) => ({ ...p, lighting }))} /></Field>
      <Slider label="Master volume" value={project.master} min={0} max={1} step={0.01} show={pct} onChange={studio.setMaster} />
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void studio.snapshot(label.trim() || "Snapshot"); setLabel(""); }}>
        <input className={inputClass} value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} placeholder="Name this version" aria-label="Snapshot name" />
        <Button type="submit">Save snapshot</Button>
      </form>
      {project.log.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-bold">Directions so far</h3>
          <ol className="space-y-1.5 text-xs text-[#FFF1D6]/75">
            {[...project.log].reverse().slice(0, 12).map((l, i) => (
              <li key={i}><span className="text-[#FFF1D6]">{l.command}</span><br />{l.summary}{l.origin === "offline" ? " (offline director)" : ""}</li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

function PerformerPanel({ a, project }: { a: Performer; project: Project }) {
  const live = useStudio((s) => s.live);
  const [all, setAll] = useState(false);
  const [name, setName] = useState(a.name);
  const set = (change: Partial<Performer>, key?: string) => studio.edit((p) => patchPerformer(p, a.id, change), key ? `${a.id}:${key}` : "");
  const voices = useMemo(() => {
    const pool = voicesForModel();
    const fits = pool.filter((v) => all || v.language === "any" || v.language === a.language);
    const list = (fits.length ? fits : pool).map((v) => ({ value: v.speaker, label: `${v.name}, ${v.style}${all && v.language !== "any" ? ` (${v.language.slice(0, 2)})` : ""}` }));
    return list.some((v) => v.value === a.voice.speaker) ? list : [{ value: a.voice.speaker, label: a.voice.speaker.replaceAll("_", " ") }, ...list];
  }, [all, a.language, a.voice.speaker]);
  const lines = project.clips.filter((c) => c.performerId === a.id);
  const stale = lines.filter((c) => c.stale || !c.assetId).filter((c) => c.text);

  return (
    <div className="space-y-4 p-4">
      <Heading sub={a.object || "Performer"}>{a.name}</Heading>
      <Field label="Stage name">
        <input className={inputClass} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() ? name !== a.name && set({ name: name.trim() }) : setName(a.name)} />
      </Field>
      <Field label="Emotion"><Select value={a.emotion} options={EMOTIONS} onChange={(emotion) => set({ emotion })} /></Field>
      <Field label="Voice"><Select value={a.voice.speaker} options={voices} onChange={(speaker) => set({ voice: { ...a.voice, speaker } })} /></Field>
      <label className="flex items-center gap-2 text-xs text-[#FFF1D6]/75"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />Show voices made for other languages</label>
      <Field label="Language of their lines"><Select value={a.language} options={LANGUAGE_OPTIONS} onChange={(language) => {
        set({ language });
        if (live) studio.translate(lines.map((c) => c.id), language).catch((err: Error) => studio.notify(err.message, true));
      }} /></Field>
      {stale.length > 0 && <Button tone="main" className="w-full" disabled={!live} onClick={() => void studio.voice(stale.map((c) => c.id))}>{live ? `Voice ${stale.length} changed ${stale.length === 1 ? "line" : "lines"}` : "Live voices are off"}</Button>}

      <Slider label="Volume" value={a.gain} min={0} max={1} step={0.01} show={pct} onChange={(gain) => set({ gain }, "gain")} />
      <Slider label="Left to right" value={a.x} min={X.min} max={X.max} step={0.1} show={(v) => (Math.abs(v) < 0.1 ? "centre" : `${Math.abs(v).toFixed(1)} m ${v < 0 ? "left" : "right"}`)} onChange={(x) => set({ x }, "x")} />
      <Slider label="Distance" value={-a.z} min={-Z.max} max={-Z.min} step={0.1} show={(v) => `${Math.max(0, v + project.listener.z).toFixed(1)} m away`} onChange={(v) => set({ z: -v }, "z")} />
      <Field label="Sound treatment"><Select value={a.effect} options={EFFECTS.map((e) => ({ value: e, label: EFFECT_LABEL[e] }))} onChange={(effect) => set({ effect })} /></Field>
      <details className="space-y-3">
        <summary className="cursor-pointer text-xs font-bold text-[#FFCA58]">More controls</summary>
        <Slider label="Playback speed (pitch follows)" value={a.rate} min={0.5} max={2} step={0.02} show={times} onChange={(rate) => set({ rate }, "rate")} />
        <Slider label="Bed density (looping sounds)" value={a.density} min={0.25} max={4} step={0.25} show={times} onChange={(density) => set({ density }, "density")} />
        <Slider label="Voice pitch (re-voice to hear)" value={a.voice.pitch} min={-0.5} max={0.5} step={0.05} show={(v) => v.toFixed(2)} onChange={(pitch) => set({ voice: { ...a.voice, pitch } }, "pitch")} />
        <Slider label="Voice pace (re-voice to hear)" value={a.voice.pace} min={0.5} max={2} step={0.05} show={times} onChange={(pace) => set({ voice: { ...a.voice, pace } }, "pace")} />
      </details>
      <Button tone="danger" onClick={() => { studio.edit((p) => removePerformer(p, a.id)); studio.select(null); }}><Trash2 className="h-4 w-4" aria-hidden />Remove from scene</Button>
    </div>
  );
}

function ClipPanel({ clip: c, performer: a, project }: { clip: Clip; performer: Performer; project: Project }) {
  const { live, tasks } = useStudio();
  const [text, setText] = useState(c.text);
  const task = tasks[c.id];
  const asset = c.assetId ? project.assets[c.assetId] : null;
  const set = (change: Partial<Clip>, key: string) => studio.edit((p) => patchClip(p, c.id, change), `${c.id}:${key}`);
  const commit = () => text !== c.text && studio.edit((p) => patchClip(p, c.id, { text, original: null, stale: Boolean(c.assetId) }));
  const hear = (processed: boolean) => {
    const buf = c.assetId ? assetBuffers.get(c.assetId) : undefined;
    if (!buf) return studio.notify("This clip has no audio yet.", true);
    void previewBuffer(buf, processed ? (ctx, i, o) => connectEffect(ctx, a.effect, i, o) : undefined).catch((e: Error) => studio.notify(e.message, true));
  };
  const playable = Boolean(asset && assetBuffers.get(asset.id));

  return (
    <div className="space-y-4 p-4">
      <Heading sub={`${clock(c.start)} to ${clock(c.start + c.duration)}`}>{a.name}</Heading>
      {asset?.source !== "import" && (
        <>
          <Field label={c.kind === "dialogue" ? "Line" : "Vocal sound"}>
            <textarea className={inputClass} rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} />
          </Field>
          {c.original && (
            <p className="rounded-md bg-[#0E1020] p-2 text-xs text-[#FFF1D6]/75">
              Original: {c.original.text}{" "}
              <button type="button" className="font-bold text-[#FFCA58] underline" onClick={() => { setText(c.original!.text); studio.edit((p) => patchClip(p, c.id, { text: c.original!.text, original: null, stale: Boolean(c.assetId) })); }}>Use this</button>
            </p>
          )}
          <Button tone={c.stale || !asset ? "main" : "plain"} className="w-full" disabled={!live || !text.trim() || (task && task.state !== "failed")} onClick={() => { commit(); void studio.voice([c.id]); }}>
            {task?.state === "working" ? "Performing…" : task?.state === "queued" ? "Waiting…" : !live ? "Live voices are off" : asset ? "Perform it again" : "Voice this line"}
          </Button>
          {task?.state === "failed" && <p role="alert" className="text-xs text-[#FF8B92]">{task.error}</p>}
          {c.stale && <p className="text-xs text-[#FFCA58]">You are still hearing the earlier performance.</p>}
        </>
      )}
      <div className="flex gap-2">
        <Button disabled={!playable} onClick={() => hear(false)}><Play className="h-3.5 w-3.5" aria-hidden />Raw</Button>
        <Button disabled={!playable || a.effect === "none"} onClick={() => hear(true)}><Play className="h-3.5 w-3.5" aria-hidden />Processed</Button>
      </div>
      <Slider label="Clip gain" value={c.gain} min={0} max={2} step={0.02} show={pct} onChange={(gain) => set({ gain }, "gain")} />
      <Slider label="Fade in" value={Math.min(c.fadeIn, 5)} min={0} max={5} step={0.05} show={(v) => `${v.toFixed(2)} s`} onChange={(fadeIn) => set({ fadeIn }, "fadeIn")} />
      <Slider label="Fade out" value={Math.min(c.fadeOut, 5)} min={0} max={5} step={0.05} show={(v) => `${v.toFixed(2)} s`} onChange={(fadeOut) => set({ fadeOut }, "fadeOut")} />
      <Slider label="Clip speed (pitch follows)" value={c.rate} min={0.5} max={2} step={0.02} show={times} onChange={(rate) => set({ rate, duration: c.loop ? c.duration : (c.duration * c.rate) / rate }, "rate")} />
      <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={c.loop} onChange={(e) => studio.edit((p) => patchClip(p, c.id, { loop: e.target.checked }))} />Loop, so it can be stretched</label>
      <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={c.moveToX !== null} onChange={(e) => studio.edit((p) => patchClip(p, c.id, { moveToX: e.target.checked ? -a.x || 5 : null }))} />Walk while performing</label>
      {c.moveToX !== null && <Slider label="Walk to" value={c.moveToX} min={X.min} max={X.max} step={0.1} show={(v) => `${Math.abs(v).toFixed(1)} m ${v < 0 ? "left" : "right"}`} onChange={(moveToX) => set({ moveToX }, "walk")} />}
      {asset && <p className="text-xs text-[#FFF1D6]/60">{asset.source === "import" ? `Imported: ${asset.text}` : `${asset.model}, ${asset.speaker.replaceAll("_", " ")}`}, {asset.duration.toFixed(1)} s source{asset.latencyMs ? `, generated in ${asset.latencyMs} ms` : ""}</p>}
      <div className="flex gap-2">
        <Button onClick={() => studio.edit((p) => duplicateClip(p, c.id))}>Duplicate</Button>
        <Button tone="danger" onClick={() => { studio.edit((p) => deleteClip(p, c.id)); studio.select(a.id); }}>Delete</Button>
      </div>
    </div>
  );
}
