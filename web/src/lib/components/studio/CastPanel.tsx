"use client";

import React, { useState } from "react";
import { Plus, SlidersHorizontal, Volume2, VolumeX } from "lucide-react";
import { Button, Field, inputClass, Modal, Select } from "@/lib/components/ui";
import { Fader, SoundStage, useMeters } from "@/lib/components/mix";
import { ACTOR_IDS, type ActorId } from "@/lib/types";
import { makePerformer, stationPerformer } from "@/lib/project/cast";
import { clamp, newClip, projectEnd, X, Z, type Clip, type Project } from "@/lib/project/schema";
import { guessSeconds } from "@/lib/project/scene";
import { patchPerformer } from "@/lib/project/edit";
import { addAsset } from "@/lib/project/assets";
import { studio, useStudio } from "@/lib/project/store";

type Adding = "performer" | "line" | "import" | null;

export function CastPanel({ project }: { project: Project }) {
  const { performerId, clipId, tasks } = useStudio();
  const [adding, setAdding] = useState<Adding>(null);
  const [mixing, setMixing] = useState(false);
  const meters = useMeters<HTMLElement>();
  const soloed = project.performers.some((a) => a.solo);

  return (
    <section ref={meters} aria-label="Cast" className="flex h-full flex-col">
      <div className="flex items-center justify-between px-3 py-2">
        <h2 className="font-display text-lg font-bold">Cast</h2>
        <span className="flex">
          <Button tone="quiet" className="px-2" aria-pressed={mixing} onClick={() => setMixing(!mixing)}><SlidersHorizontal className={`h-4 w-4 ${mixing ? "text-[#FFCA58]" : ""}`} aria-hidden />Mix</Button>
          <Button tone="quiet" className="px-2" onClick={() => setAdding("performer")}><Plus className="h-4 w-4" aria-hidden />Performer</Button>
        </span>
      </div>
      {mixing && project.performers.length > 0 && (
        <div className="px-3 pb-2">
          <SoundStage
            spots={project.performers.map((a) => ({ id: a.id, name: a.name, color: a.color, off: a.mute || (soloed && !a.solo), x: (a.x - X.min) / (X.max - X.min), y: (a.z - Z.min) / (Z.max - Z.min) }))}
            selected={performerId} near="Near" far="Far" onSelect={(id) => studio.select(id)}
            onMove={(id, x, y) => studio.edit((p) => patchPerformer(p, id, { x: clamp(X.min + x * (X.max - X.min), X.min, X.max), z: clamp(Z.min + y * (Z.max - Z.min), Z.min, Z.max) }), `move:${id}`)}
          />
        </div>
      )}
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {project.performers.map((a) => {
          const lines = project.clips.filter((c) => c.performerId === a.id).sort((l, r) => l.start - r.start);
          const open = performerId === a.id;
          return (
            <li key={a.id} className={`border-l-4 ${open ? "bg-[#FFF1D6]/8" : ""}`} style={{ borderColor: a.color }}>
              <div className="flex items-center gap-1 pr-2">
                <button type="button" onClick={() => studio.select(open && !clipId ? null : a.id)} aria-expanded={open} className="min-w-0 flex-1 px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-[#FFCA58]">
                  <span className={`block truncate text-sm font-bold ${a.mute ? "text-[#FFF1D6]/45" : ""}`}>{a.name}</span>
                  <span className="block truncate text-xs text-[#FFF1D6]/60">{[a.object, a.emotion !== "neutral" && a.emotion].filter(Boolean).join(", ")}</span>
                </button>
                <Button tone="quiet" on={a.solo} className="px-2" aria-label={`Solo ${a.name}`} onClick={() => studio.edit((p) => patchPerformer(p, a.id, { solo: !a.solo, mute: false }))}>S</Button>
                <Button tone="quiet" className={`px-2 ${a.mute ? "text-[#FF8B92]" : ""}`} aria-pressed={a.mute} aria-label={`Mute ${a.name}`} onClick={() => studio.edit((p) => patchPerformer(p, a.id, { mute: !a.mute }))}>
                  {a.mute ? <VolumeX className="h-4 w-4" aria-hidden /> : <Volume2 className="h-4 w-4" aria-hidden />}
                </Button>
              </div>
              {mixing && <div className="px-3 pb-1"><Fader id={a.id} name={a.name} value={a.gain} color={a.color} off={a.mute || (soloed && !a.solo)} onChange={(gain) => studio.edit((p) => patchPerformer(p, a.id, { gain }), `${a.id}:gain`)} /></div>}
              {open && (
                <ul className="pb-2 pl-3 pr-2">
                  {lines.map((c) => (
                    <li key={c.id}>
                      <button type="button" onClick={() => studio.select(a.id, c.id)} className={`w-full truncate rounded px-2 py-1 text-left text-xs ${clipId === c.id ? "bg-[#FFCA58] text-[#15172B]" : "text-[#FFF1D6]/80 hover:bg-[#FFF1D6]/10"}`}>
                        {!c.assetId ? "○ " : c.stale ? "◐ " : "● "}
                        {tasks[c.id]?.state === "failed" ? "(failed) " : ""}{c.text || "Imported sound"}
                      </button>
                    </li>
                  ))}
                  {!lines.length && <li className="px-2 py-1 text-xs text-[#FFF1D6]/60">No lines yet.</li>}
                </ul>
              )}
            </li>
          );
        })}
        {!project.performers.length && <li className="px-3 py-4 text-sm text-[#FFF1D6]/70">The stage is empty. Add a performer, or ask the director for one.</li>}
      </ul>
      <div className="flex flex-wrap gap-2 border-t border-[#FFF1D6]/10 p-3">
        <Button onClick={() => setAdding("line")} disabled={!project.performers.length}>Add a line or sound</Button>
        <Button tone="quiet" onClick={() => setAdding("import")} disabled={!project.performers.length}>Import audio</Button>
      </div>
      <Modal title={adding === "performer" ? "Add a performer" : adding === "line" ? "Add a line or sound" : "Import audio"} open={adding !== null} onClose={() => setAdding(null)}>
        {adding === "performer" && <AddPerformer project={project} onDone={() => setAdding(null)} />}
        {adding === "line" && <AddLine project={project} onDone={() => setAdding(null)} />}
        {adding === "import" && <ImportAudio project={project} onDone={() => setAdding(null)} />}
      </Modal>
    </section>
  );
}

function AddPerformer({ project, onDone }: { project: Project; onDone: () => void }) {
  const [name, setName] = useState("");
  const [object, setObject] = useState("");
  const [personality, setPersonality] = useState("");
  const free = ACTOR_IDS.filter((id) => !project.performers.some((p) => p.id === id));
  const full = project.performers.length >= 16;
  const add = (make: () => ReturnType<typeof makePerformer>) => {
    const p = make();
    studio.edit((q) => ({ ...q, performers: [...q.performers, p] }));
    studio.select(p.id);
    onDone();
  };
  return (
    <div className="space-y-5">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); add(() => makePerformer({ name: name.trim(), object: object.trim(), personality: personality.trim() }, project.performers.length)); }}>
        <Field label="Stage name"><input required className={inputClass} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Bijli" /></Field>
        <Field label="What are they?"><input className={inputClass} value={object} maxLength={60} onChange={(e) => setObject(e.target.value)} placeholder="ceiling fan" /></Field>
        <Field label="Personality"><input className={inputClass} value={personality} maxLength={200} onChange={(e) => setPersonality(e.target.value)} placeholder="convinced the summer is about them" /></Field>
        <Button tone="main" type="submit" disabled={full || !name.trim()}>Add performer</Button>
        {full && <p className="text-xs text-[#FF8B92]">A scene can hold 16 performers.</p>}
      </form>
      {free.length > 0 && !full && (
        <div>
          <p className="mb-2 text-xs text-[#FFF1D6]/70">Or hire someone from Platform Zero</p>
          <div className="flex flex-wrap gap-2">
            {free.map((id: ActorId) => <Button key={id} onClick={() => add(() => stationPerformer(id))}>{stationPerformer(id).name}</Button>)}
          </div>
        </div>
      )}
    </div>
  );
}

function AddLine({ project, onDone }: { project: Project; onDone: () => void }) {
  const selected = useStudio((s) => s.performerId);
  const live = useStudio((s) => s.live);
  const [who, setWho] = useState(selected ?? project.performers[0].id);
  const [kind, setKind] = useState<Clip["kind"] | "bed">("dialogue");
  const [text, setText] = useState("");
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const end = projectEnd(project);
        const loop = kind === "bed";
        const clip = newClip(who, { text: text.trim(), kind: kind === "bed" ? "foley" : kind, loop, start: loop ? 0 : end ? end + 0.3 : 0, duration: loop ? Math.max(8, end) : guessSeconds(text) });
        studio.edit((p) => ({ ...p, clips: [...p.clips, clip] }));
        studio.select(who, clip.id);
        if (live) void studio.voice([clip.id]);
        onDone();
      }}
    >
      <Field label="Performer"><Select value={who} onChange={setWho} options={project.performers.map((p) => ({ value: p.id, label: p.name }))} /></Field>
      <Field label="Type"><Select value={kind} onChange={setKind} options={[{ value: "dialogue", label: "Dialogue" }, { value: "foley", label: "Vocal sound effect" }, { value: "bed", label: "Looping background, by voice" }]} /></Field>
      <Field label="What they say, or the sound they make">
        <textarea required className={inputClass} rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === "dialogue" ? "मीटर से नहीं जाऊँगा।" : "टिप टिप, टप टप"} />
      </Field>
      <p className="text-xs text-[#FFF1D6]/65">Native script sounds best. {live ? "Adding this makes one Bulbul request." : "Live voices are off, so it stays silent until they are on."}</p>
      <Button tone="main" type="submit" disabled={!text.trim()}>Add{live ? " and voice" : ""}</Button>
    </form>
  );
}

function ImportAudio({ project, onDone }: { project: Project; onDone: () => void }) {
  const [who, setWho] = useState(project.performers[0].id);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const take = async (file: File) => {
    setBusy(true);
    setError("");
    try {
      if (file.size > 30_000_000) throw new Error("That file is over 30 MB.");
      const { asset } = await addAsset(file, { text: file.name.slice(0, 120), speaker: "imported", model: "import", language: "", latencyMs: null, source: "import" });
      const end = projectEnd(project);
      const clip = newClip(who, { kind: "foley", text: "", assetId: asset.id, start: end ? end + 0.3 : 0, duration: Math.min(asset.duration, 300) });
      studio.edit((p) => ({ ...p, assets: { ...p.assets, [asset.id]: asset }, clips: [...p.clips, clip] }));
      studio.select(who, clip.id);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not import that.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-[#FFF1D6]/75">Use recordings of voices you have permission for. Files stay in this browser.</p>
      <Field label="Performer"><Select value={who} onChange={setWho} options={project.performers.map((p) => ({ value: p.id, label: p.name }))} /></Field>
      <Field label="Audio file"><input type="file" accept="audio/*" disabled={busy} className={inputClass} onChange={(e) => e.target.files?.[0] && void take(e.target.files[0])} /></Field>
      {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
    </div>
  );
}
