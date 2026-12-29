"use client";

import React, { useMemo, useState } from "react";
import { Play, Plus } from "lucide-react";
import { Button, Field, inputClass, LANGUAGE_NAMES, LANGUAGE_OPTIONS, Modal, Select } from "@/lib/components/ui";
import { player } from "@/lib/audio/player";
import { assetBuffers, loadAssets, previewBuffer } from "@/lib/project/assets";
import { voicesFor } from "@/lib/project/cast";
import { projectEnd, type Clip, type Project } from "@/lib/project/schema";
import { needVoice, studio, useStudio } from "@/lib/project/store";
import { matchTiming, reviewLines } from "@/lib/project/localize";
import { addVariation, borrowClip, pairLines, REALITIES, removeVariation, renameVariation, viewOf } from "@/lib/project/variations";

/** The versions of this scene, one click apart, across the top of the stage. */
export function Realities({ project }: { project: Project }) {
  const [making, setMaking] = useState(false);
  const [comparing, setComparing] = useState(false);
  const { directing, live } = useStudio();
  const [wish, setWish] = useState("");
  const [language, setLanguage] = useState("ta-IN");
  const [busy, setBusy] = useState(false);
  const list = project.variations;
  const speakers = voicesFor(language).length;

  const make = async (work: () => Promise<void>) => {
    setBusy(true);
    await work();
    setBusy(false);
    setMaking(false);
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center gap-1 p-2">
      <div role="tablist" aria-label="Versions of this scene" className="pointer-events-auto flex min-w-0 gap-1 overflow-x-auto rounded-md bg-[#15172B]/85 p-1">
        {list.map((v) => (
          <button
            key={v.id} type="button" role="tab" aria-selected={v.id === project.variationId} title={v.description || v.name} onClick={() => studio.open_variation(v.id)}
            className={`min-h-8 whitespace-nowrap rounded px-3 text-xs font-bold focus-visible:outline-2 focus-visible:outline-[#FFCA58] ${v.id === project.variationId ? "bg-[#9B78FF] text-[#15172B]" : "text-[#FFF1D6]/80 hover:bg-[#FFF1D6]/10"}`}
          >{v.name}</button>
        ))}
        <Button tone="quiet" className="whitespace-nowrap" onClick={() => setMaking(true)}><Plus className="h-3.5 w-3.5" aria-hidden />{list.length ? <span className="max-sm:sr-only">What if…</span> : "What if…"}</Button>
        {list.length > 1 && <Button tone="quiet" onClick={() => setComparing(true)}>Compare</Button>}
      </div>

      <Modal title="What if this scene were different?" open={making} wide onClose={() => setMaking(false)}>
        <div className="space-y-6">
          <p className="text-sm text-[#FFF1D6]/75">You get a separate version. This one stays exactly as it is, and both share the same recordings.{live ? "" : " Without live Sarvam access, these change delivery, staging and sound but not the words."}</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {REALITIES.map((r) => (
              <li key={r.id}>
                <button type="button" disabled={busy || directing} onClick={() => void make(() => studio.transform(r))} className="h-full w-full rounded-md bg-[#2A2F57] px-3 py-2.5 text-left hover:bg-[#363c6e] focus-visible:outline-2 focus-visible:outline-[#FFCA58] disabled:opacity-50">
                  <span className="block font-display text-base font-bold leading-tight">{r.name}</span>
                  <span className="text-xs text-[#FFF1D6]/70">{r.line}</span>
                </button>
              </li>
            ))}
          </ul>
          <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void make(() => studio.transform({ name: wish.slice(0, 40), direction: wish })); }}>
            <div className="flex-1"><Field label="Or your own"><input className={inputClass} value={wish} maxLength={300} onChange={(e) => setWish(e.target.value)} placeholder="Everyone is underwater and pretending not to be" /></Field></div>
            <Button tone="main" type="submit" disabled={busy || wish.trim().length < 3}>{busy ? "Making…" : "Make it"}</Button>
          </form>
          <form className="flex flex-wrap items-end gap-2 border-t border-[#FFF1D6]/10 pt-4" onSubmit={(e) => { e.preventDefault(); void make(() => studio.localize(language, LANGUAGE_NAMES[language])); }}>
            <div className="min-w-40 flex-1"><Field label="The same scene in another language"><Select value={language} options={LANGUAGE_OPTIONS} onChange={setLanguage} /></Field></div>
            <Button type="submit" disabled={busy || !live || !speakers}>{busy ? "Translating…" : "Translate into a new version"}</Button>
            <p className="w-full text-xs text-[#FFF1D6]/65">{speakers ? `${speakers} configured voices speak ${LANGUAGE_NAMES[language]}. Sounds, positions and effects stay. A performer whose voice does not speak it gets a new one, which is not the same person.` : `No configured voice speaks ${LANGUAGE_NAMES[language]}.`}{live ? "" : " Translating needs live Sarvam access."}</p>
          </form>
          <Button tone="quiet" onClick={() => { studio.edit((p) => addVariation(p, { name: `${p.variations.find((v) => v.id === p.variationId)?.name ?? "Original"} copy` })); setMaking(false); }}>Just make a copy to try things in</Button>
        </div>
      </Modal>
      {comparing && list.length > 1 && <Compare project={project} onClose={() => { player.sync(project); setComparing(false); }} />}
    </div>
  );
}

function Compare({ project, onClose }: { project: Project; onClose: () => void }) {
  const others = project.variations.filter((v) => v.id !== project.variationId);
  const here = project.variations.find((v) => v.id === project.variationId)!;
  const [otherId, setOther] = useState(here.parentVariationId && others.some((v) => v.id === here.parentVariationId) ? here.parentVariationId : others[0].id);
  const [playing, setPlaying] = useState<"mine" | "theirs" | null>(null);
  const [name, setName] = useState(here.name);
  const other = useMemo(() => viewOf(project, others.some((v) => v.id === otherId) ? otherId : others[0].id), [project, otherId]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = pairLines(project, other);
  const review = useMemo(() => reviewLines(project, other), [project, other]);
  const theirName = project.variations.find((v) => v.id === other.variationId)?.name;
  const count = (p: Project) => p.clips.filter((c) => c.assetId).length;

  // Both sides run from the same playhead, so switching keeps your place in the scene.
  const listen = async (side: "mine" | "theirs") => {
    if (playing === side) {
      player.pause();
      return setPlaying(null);
    }
    const p = side === "mine" ? project : other;
    await loadAssets(p.clips.flatMap((c) => c.assetId ?? []));
    if (player.playing) player.sync(p);
    else if (!(await player.play(p, assetBuffers))) return studio.notify("Your browser blocked sound. Click again.", true);
    setPlaying(side);
  };
  const line = (p: Project, c: Clip | null) => c && (
    <div>
      <p className="text-xs text-[#FFF1D6]/60">{p.performers.find((a) => a.id === c.performerId)?.name}, {c.start.toFixed(1)} s, lasts {c.duration.toFixed(1)} s{c.assetId ? c.stale ? ", needs re-voicing" : "" : ", not voiced"}</p>
      <p className="text-sm">{c.text || "Imported sound"}</p>
      <Button tone="quiet" className="px-1" disabled={!c.assetId || !assetBuffers.get(c.assetId)} onClick={() => void previewBuffer(assetBuffers.get(c.assetId!)!, undefined, { from: c.loop ? 0 : c.offset, seconds: c.loop ? undefined : c.duration * c.rate })}><Play className="h-3 w-3" aria-hidden />Hear</Button>
    </div>
  );

  return (
    <Modal title="Compare versions" open wide onClose={() => { player.pause(); onClose(); }}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <input className={`${inputClass} font-bold`} aria-label="Name of this version" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onBlur={() => name !== here.name && studio.edit((p) => renameVariation(p, here.id, name))} />
            <Button tone="main" on={playing === "mine"} onClick={() => void listen("mine")}>{playing === "mine" ? "Pause" : "Play this version"}</Button>
            <p className="text-xs text-[#FFF1D6]/65">{projectEnd(project).toFixed(1)} s, {count(project)} of {project.clips.length} voiced</p>
          </div>
          <div className="space-y-2">
            <Select aria-label="Compare with" value={other.variationId!} options={others.map((v) => ({ value: v.id, label: v.name }))} onChange={(id) => { player.pause(); setPlaying(null); setOther(id); }} />
            <Button on={playing === "theirs"} onClick={() => void listen("theirs")}>{playing === "theirs" ? "Pause" : `Play ${theirName}`}</Button>
            <p className="text-xs text-[#FFF1D6]/65">{projectEnd(other).toFixed(1)} s, {count(other)} of {other.clips.length} voiced</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-y border-[#FFF1D6]/10 py-3">
          <Button onClick={() => studio.edit((p) => matchTiming(p, viewOf(p, other.variationId)))} title="Speeds lines up or slows them down by at most a quarter">Fit these lines to {theirName}&apos;s timing</Button>
          <Button onClick={() => studio.edit((p) => addVariation(p, { name: `${here.name} copy` }))}>Duplicate</Button>
          {needVoice(project).length > 0 && <Button onClick={() => void studio.voice(needVoice(project))}>Voice {needVoice(project).length} lines here</Button>}
          {here.kind !== "original" && <Button tone="danger" onClick={() => { player.pause(); studio.edit((p) => removeVariation(p, here.id), "", { override: true }); onClose(); }}>Delete this version</Button>}
        </div>
        {review.size > 0 && <p role="status" className="text-sm text-[#FFCA58]">{review.size} {review.size === 1 ? "line needs" : "lines need"} a look. “Fit these lines” changes speed by up to a quarter and moves later lines along. “Open” lets you shorten, retake or recast one.</p>}
        <ol className="divide-y divide-[#FFF1D6]/10">
          {rows.map((r) => (
            <li key={(r.mine ?? r.theirs)!.id} className={`grid grid-cols-2 gap-3 py-2 ${r.same ? "opacity-55" : ""}`}>
              <div>{line(project, r.mine) ?? <p className="text-xs text-[#FFF1D6]/70">Not in this version</p>}
                {r.mine && review.has(r.mine.id) && <p className="text-xs text-[#FFCA58]">{review.get(r.mine.id)!.join("; ")} <Button tone="quiet" className="px-1" onClick={() => { player.pause(); studio.select(r.mine!.performerId, r.mine!.id); onClose(); }}>Open</Button></p>}</div>
              <div>
                {line(other, r.theirs) ?? <p className="text-xs text-[#FFF1D6]/70">Not in {theirName}</p>}
                {!r.same && r.theirs && <Button tone="quiet" className="px-1 text-[#FFCA58]" onClick={() => studio.edit((p) => borrowClip(p, viewOf(p, other.variationId), r.theirs!.id))}>Use this performance here</Button>}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </Modal>
  );
}
