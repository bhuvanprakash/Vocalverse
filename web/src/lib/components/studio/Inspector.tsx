"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Lock as LockIcon, Play, Trash2 } from "lucide-react";
import { Button, clock, Field, inputClass, LANGUAGE_OPTIONS, Select, Slider } from "@/lib/components/ui";
import { deleteClip, duplicateClip, patchClip, patchPerformer, removePerformer } from "@/lib/project/edit";
import { EFFECTS, EMOTIONS, LIGHTINGS, SHOTS, X, Z, LOCKS, type Clip, type Performer, type Project } from "@/lib/project/schema";
import { LOCK_LABEL } from "@/lib/project/locks";
import { takesOf } from "@/lib/project/takes";
import { CastingDialog } from "./CastingDialog";
import { BecomeDialog } from "./BecomeDialog";
import { Events } from "./Events";
import { InspectorDialog, runOfAsset } from "@/lib/components/lab/AudioInspector";
import { FeedbackDialog } from "@/lib/components/lab/FeedbackDialog";
import type { Experiment } from "@/lib/lab/experiments";
import { db } from "@/lib/project/db";
import { RetakeDialog } from "./RetakeDialog";
import { RevealVoice } from "@/lib/components/RevealVoice";
import { SHOT_ICON, setShot } from "./ClipMenu";
import { PicturePanel } from "./Picture";
import { SoundPanel } from "./Sound";
import { timelineActions } from "./Timeline";
import { SHOT_NAME } from "@/lib/project/shots";
import { tryShot } from "@/lib/stage/curtain";
import { matchStory, SetDesigner, SetPicker } from "./SetPicker";
import { setName, type SetChoice } from "@/lib/project/world";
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
  const { performerId, clipId, also } = useStudio();
  if (clipId && also.length) return <GroupPanel project={project} />;
  const clip = project.clips.find((c) => c.id === clipId);
  const performer = project.performers.find((p) => p.id === (clip?.performerId ?? performerId));
  if (clip && performer) return <ClipPanel key={clip.id} clip={clip} performer={performer} project={project} />;
  if (performer) return <PerformerPanel key={performer.id} a={performer} project={project} />;
  return <ScenePanel project={project} />;
}

const storyOf = (p: Project) => [p.brief, p.name, ...p.performers.map((a) => `${a.name} ${a.object}`), ...p.clips.map((c) => c.text)].join("\n");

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
  const advanced = useStudio((s) => s.advanced);
  return (
    <div className="space-y-4 p-4">
      <Heading sub="Select a performer or a clip to edit it.">Scene</Heading>
      <Field label="Genre (changes voices, spacing, positions and light)">
        <Select value={project.genre} options={GENRES.map((g) => ({ value: g, label: g === "default" ? "none" : g }))} onChange={(genre) => {
          studio.edit((p) => applyActions(p, { baseRevision: p.revision, actions: [{ type: "set_genre", genre }] }));
        }} />
      </Field>
      <SetPicker value={project} story={storyOf(project)} onChange={(set) => studio.edit((p) => ({ ...p, ...set }))} />
      {advanced && <SetDesigner value={project} story={storyOf(project)} onChange={(set, run) => studio.edit((p) => ({ ...p, ...set }), run ? `set:${run}` : "")} />}
      {project.setChanges.length > 0 && (
        <div className="text-xs">
          <p className="mb-1 text-[#FFF1D6]/75">The story then moves to</p>
          <ul>{project.setChanges.flatMap((k) => { const c = project.clips.find((q) => q.id === k.clipId); return c ? [<li key={k.clipId}><button type="button" className="w-full truncate py-1 text-left hover:text-[#FFCA58]" onClick={() => studio.select(c.performerId, c.id)}><b>{setName(k)}</b> at {clock(c.start)}</button></li>] : []; })}</ul>
        </div>
      )}
      <Field label="Lighting"><Select value={project.lighting} options={LIGHTINGS.map((l) => ({ value: l, label: l.replace("-", " ") }))} onChange={(lighting) => studio.edit((p) => ({ ...p, lighting }))} /></Field>
      <PicturePanel project={project} />
      <SoundPanel project={project} />
      {(advanced || project.events.length > 0) && <Events project={project} />}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void studio.snapshot(label.trim() || "Snapshot"); setLabel(""); }}>
        <input className={inputClass} value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} placeholder="Name this snapshot" aria-label="Snapshot name" />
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

/** How a line is filmed. Choosing one shows it on the stage straight away. */
function ShotPicker({ ids, value }: { ids: string[]; value: Clip["shot"] | null }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-xs text-[#FFF1D6]/75">Camera</legend>
      <div className="grid grid-cols-4 gap-1">
        {SHOTS.map((s) => { const Icon = SHOT_ICON[s]; return (
          <button key={s} type="button" aria-pressed={value === s} onClick={() => setShot(ids, s)} className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-md px-0.5 text-center text-[11px] leading-tight focus-visible:outline-2 focus-visible:outline-[#FFF1D6] ${value === s ? "bg-[#9B78FF] font-bold text-[#15172B]" : "bg-[#2A2F57] text-[#FFF1D6]/85 hover:bg-[#363c6e]"}`}><Icon className="h-4 w-4" aria-hidden />{SHOT_NAME[s]}</button>
        ); })}
      </div>
    </fieldset>
  );
}

/** Several clips picked together. */
function GroupPanel({ project }: { project: Project }) {
  const ids = studio.picked(), own = project.clips.filter((c) => ids.includes(c.id)), lines = own.filter((c) => !c.loop);
  useEffect(() => () => tryShot(null), []);
  if (!own.length) return null;
  const from = Math.min(...own.map((c) => c.start)), to = Math.max(...own.map((c) => c.start + c.duration)), same = lines.every((c) => c.shot === lines[0].shot);
  return (
    <div className="space-y-4 p-4">
      <Heading sub={`${clock(from)} to ${clock(to)}`}>{own.length} clips</Heading>
      <p className="text-xs text-[#FFF1D6]/75">Drag one on the timeline and they all move. Shift-click takes one out.</p>
      {lines.length > 0 && <ShotPicker ids={lines.map((c) => c.id)} value={same ? lines[0].shot : null} />}
      <Slider label="Gain of all of them" value={own[0].gain} min={0} max={2} step={0.02} show={pct} onChange={(gain) => studio.edit((p) => ({ ...p, clips: p.clips.map((c) => (ids.includes(c.id) ? { ...c, gain } : c)) }), "group:gain")} />
      <div className="flex gap-2"><Button onClick={timelineActions.duplicate}>Duplicate</Button><Button tone="danger" onClick={timelineActions.remove}>Delete</Button></div>
    </div>
  );
}

function PerformerPanel({ a, project }: { a: Performer; project: Project }) {
  const { live, advanced } = useStudio();
  const [all, setAll] = useState(false);
  const [name, setName] = useState(a.name);
  const [casting, setCasting] = useState(false);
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
      <Button className="w-full" onClick={() => setCasting(true)}>Find a voice for this character</Button>
      <CastingDialog open={casting} onClose={() => setCasting(false)} performer={a} project={project} />
      <label className="flex items-center gap-2 text-xs text-[#FFF1D6]/75"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />Show voices made for other languages</label>
      <Field label="Language of their lines"><Select value={a.language} options={LANGUAGE_OPTIONS} onChange={(language) => {
        set({ language });
        if (live) studio.translate(lines.map((c) => c.id), language).catch((err: Error) => studio.notify(err.message, true));
      }} /></Field>
      {stale.length > 0 && <Button tone="main" className="w-full" disabled={!live} onClick={() => void studio.voice(stale.map((c) => c.id))}>{live ? `Voice ${stale.length} changed ${stale.length === 1 ? "line" : "lines"}` : "Live voices are off"}</Button>}

      {advanced && <Bible a={a} onChange={set} />}
      <Slider label="Volume" value={a.gain} min={0} max={1} step={0.01} show={pct} onChange={(gain) => set({ gain }, "gain")} />
      <Slider label="Left to right" value={a.x} min={X.min} max={X.max} step={0.1} show={(v) => (Math.abs(v) < 0.1 ? "centre" : `${Math.abs(v).toFixed(1)} m ${v < 0 ? "left" : "right"}`)} onChange={(x) => set({ x }, "x")} />
      <Slider label="Distance" value={-a.z} min={-Z.max} max={-Z.min} step={0.1} show={(v) => `${Math.max(0, v + project.listener.z).toFixed(1)} m away`} onChange={(v) => set({ z: -v }, "z")} />
      <Field label="Sound treatment"><Select value={a.effect} options={EFFECTS.map((e) => ({ value: e, label: EFFECT_LABEL[e] }))} onChange={(effect) => set({ effect })} /></Field>
      {advanced && <details className="space-y-3">
        <summary className="cursor-pointer text-xs font-bold text-[#FFCA58]">More controls</summary>
        <Slider label="Playback speed (pitch follows)" value={a.rate} min={0.5} max={2} step={0.02} show={times} onChange={(rate) => set({ rate }, "rate")} />
        <Slider label="Bed density (looping sounds)" value={a.density} min={0.25} max={4} step={0.25} show={times} onChange={(density) => set({ density }, "density")} />
        <Slider label="Voice pitch (re-voice to hear)" value={a.voice.pitch} min={-0.5} max={0.5} step={0.05} show={(v) => v.toFixed(2)} onChange={(pitch) => set({ voice: { ...a.voice, pitch } }, "pitch")} />
        <Slider label="Voice pace (re-voice to hear)" value={a.voice.pace} min={0.5} max={2} step={0.05} show={times} onChange={(pace) => set({ voice: { ...a.voice, pace } }, "pace")} />
      </details>}
      <Button tone="danger" onClick={() => { studio.edit((p) => removePerformer(p, a.id)); studio.select(null); }}><Trash2 className="h-4 w-4" aria-hidden />Remove from scene</Button>
    </div>
  );
}

/** What stays true about a character. Every line written for them reads this first. */
function Bible({ a, onChange }: { a: Performer; onChange: (change: Partial<Performer>) => void }) {
  const [draft, setDraft] = useState({ personality: a.personality, ...a.bible });
  const area = (key: keyof typeof draft, label: string, hint: string, max: number) => (
    <Field label={label}>
      <textarea className={inputClass} rows={2} maxLength={max} placeholder={hint} value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} onBlur={() => {
        const { personality, ...bible } = draft;
        if (personality !== a.personality || JSON.stringify(bible) !== JSON.stringify(a.bible)) onChange({ personality, bible });
      }} />
    </Field>
  );
  const filled = [a.personality, a.bible.style, a.bible.relationships, a.bible.avoid].filter(Boolean).length;
  return (
    <>
      <details>
        <summary className="cursor-pointer text-xs font-bold text-[#FFCA58]">Who they are ({filled} of 4 written)</summary>
        <div className="mt-2 space-y-3">
          {area("personality", "Personality", "Tired, proud, secretly kind", 200)}
          {area("style", "How they speak", "Short sentences. Never says please.", 200)}
          {area("relationships", "Relationships", "Suspicious of Pintu. Trusts Meera.", 400)}
          {area("avoid", "Never", "Never swears. Never admits to being late.", 300)}
          <p className="text-xs text-[#FFF1D6]/60">Used for every line written or rewritten for them.</p>
        </div>
      </details>
      <fieldset>
        <legend className="mb-1 flex items-center gap-1 text-xs text-[#FFF1D6]/75"><LockIcon className="h-3 w-3" aria-hidden />Keep this as it is</legend>
        <div className="flex flex-wrap gap-1">
          {LOCKS.map((l) => <Button key={l} tone="plain" className="px-2" on={a.locks.includes(l)} onClick={() => onChange({ locks: a.locks.includes(l) ? a.locks.filter((k) => k !== l) : [...a.locks, l] })}>{LOCK_LABEL[l]}</Button>)}
        </div>
      </fieldset>
    </>
  );
}

function ClipPanel({ clip: c, performer: a, project }: { clip: Clip; performer: Performer; project: Project }) {
  const { live, tasks, advanced } = useStudio();
  const [revealing, setRevealing] = useState(false);
  const [text, setText] = useState(c.text);
  const [becoming, setBecoming] = useState(false);
  const [retaking, setRetaking] = useState(false);
  const [peering, setPeering] = useState<"inspect" | "report" | null>(null);
  const [run, setRun] = useState<Experiment | null>(null);
  // A take or a rewrite can change the words from outside this box.
  useEffect(() => () => tryShot(null), []);
  const [seen, setSeen] = useState(c.text);
  if (seen !== c.text) { setSeen(c.text); setText(c.text); }
  const task = tasks[c.id];
  const moved = project.setChanges.find((k) => k.clipId === c.id);
  const asset = c.assetId ? project.assets[c.assetId] : null;
  const set = (change: Partial<Clip>, key: string) => studio.edit((p) => patchClip(p, c.id, change), `${c.id}:${key}`);
  const commit = () => text !== c.text && studio.edit((p) => patchClip(p, c.id, { text, original: null, stale: Boolean(c.assetId) }));
  const hear = (processed: boolean) => {
    const buf = c.assetId ? assetBuffers.get(c.assetId) : undefined;
    if (!buf) return studio.notify("This clip has no audio yet.", true);
    void previewBuffer(buf, processed ? (ctx, i, o) => connectEffect(ctx, a.effect, i, o) : undefined).catch((e: Error) => studio.notify(e.message, true));
  };
  const seenRun = run?.id === asset?.id ? run : null;
  useEffect(() => {
    // Problems marked earlier, here or in the Lab, belong to the same recording.
    if (peering && asset) void db.get<Experiment>("experiments", asset.id).then((e) => setRun(e ?? runOfAsset(asset)), () => setRun(runOfAsset(asset)));
  }, [peering, asset]);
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
          {(c.stale || !asset) && (
            <Button tone="main" className="w-full" disabled={!live || !text.trim() || (task && task.state !== "failed")} onClick={() => { commit(); void studio.voice([c.id]); }}>
              {task?.state === "working" ? "Performing…" : task?.state === "queued" ? "Waiting…" : !live ? "Live voices are off" : asset ? "Voice the change" : "Voice this line"}
            </Button>
          )}
          <Button tone={c.stale || !asset ? "plain" : "main"} className="w-full" onClick={() => { commit(); setRetaking(true); }}>Retake{takesOf(project, c).length > 1 ? ` (${takesOf(project, c).length} takes)` : ""}</Button>
          <RetakeDialog open={retaking} onClose={() => setRetaking(false)} clip={c} performer={a} project={project} />
          {task?.state === "failed" && <p role="alert" className="text-xs text-[#FF8B92]">{task.error}</p>}
          {c.stale && <p className="text-xs text-[#FFCA58]">You are still hearing the earlier performance.</p>}
        </>
      )}
      <div className="flex gap-2">
        <Button disabled={!playable} onClick={() => hear(false)}><Play className="h-3.5 w-3.5" aria-hidden />Raw</Button>
        <Button disabled={!playable} onClick={() => setPeering("inspect")}>Inspect</Button>
        <Button disabled={!playable || a.effect === "none"} onClick={() => hear(true)}><Play className="h-3.5 w-3.5" aria-hidden />Processed</Button>
      </div>
      <Button className="w-full" disabled={!playable} onClick={() => setRevealing(true)}>Reveal the voice</Button>
      <Button className="w-full" disabled={c.locked} onClick={() => setBecoming(true)}>Turn it into the real sound</Button>
      {becoming && <BecomeDialog clip={c} performer={a} onClose={() => setBecoming(false)} />}
      {revealing && playable && <RevealVoice project={project} clipId={c.id} buffers={assetBuffers} onClose={() => setRevealing(false)} onLab={() => { setRevealing(false); setPeering("inspect"); }} />}
      {peering === "inspect" && seenRun && (
        <InspectorDialog
          run={seenRun} onClose={() => setPeering(null)} onReport={() => setPeering("report")}
          onSave={(change) => { const next = { ...seenRun, ...change }; void db.put("experiments", next).then(() => { setRun(next); studio.notify("Marked. It is in the Lab's beta report too."); }, (e: Error) => studio.notify(e.message, true)); }}
        />
      )}
      {peering === "report" && seenRun && <FeedbackDialog run={seenRun} list={[seenRun]} onClose={() => setPeering(null)} />}
      {!c.loop && <ShotPicker ids={[c.id]} value={c.shot} />}
      <Slider label="Clip gain" value={c.gain} min={0} max={2} step={0.02} show={pct} onChange={(gain) => set({ gain }, "gain")} />
      {advanced && <><Slider label="Fade in" value={Math.min(c.fadeIn, 5)} min={0} max={5} step={0.05} show={(v) => `${v.toFixed(2)} s`} onChange={(fadeIn) => set({ fadeIn }, "fadeIn")} />
      <Slider label="Fade out" value={Math.min(c.fadeOut, 5)} min={0} max={5} step={0.05} show={(v) => `${v.toFixed(2)} s`} onChange={(fadeOut) => set({ fadeOut }, "fadeOut")} />
      <Slider label="Clip speed (pitch follows)" value={c.rate} min={0.5} max={2} step={0.02} show={times} onChange={(rate) => set({ rate, baseRate: null, duration: c.loop ? c.duration : (c.duration * c.rate) / rate }, "rate")} />
      <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={c.loop} onChange={(e) => studio.edit((p) => patchClip(p, c.id, { loop: e.target.checked }))} />Loop, so it can be stretched</label>
      </>}
      <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={c.moveToX !== null} onChange={(e) => studio.edit((p) => patchClip(p, c.id, { moveToX: e.target.checked ? -a.x || 5 : null }))} />Walk while performing</label>
      {c.moveToX !== null && <Slider label="Walk to" value={c.moveToX} min={X.min} max={X.max} step={0.1} show={(v) => `${Math.abs(v).toFixed(1)} m ${v < 0 ? "left" : "right"}`} onChange={(moveToX) => set({ moveToX }, "walk")} />}
      {asset && <p className="text-xs text-[#FFF1D6]/60">{asset.source === "import" ? `Imported: ${asset.text}` : `${asset.model}, ${asset.speaker.replaceAll("_", " ")}`}, {asset.duration.toFixed(1)} s source{asset.latencyMs ? `, generated in ${asset.latencyMs} ms` : ""}</p>}
      <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={c.locked} onChange={(e) => studio.edit((p) => patchClip(p, c.id, { locked: e.target.checked }))} />Lock this performance</label>
      <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={Boolean(moved)} disabled={!moved && project.setChanges.length >= 20} onChange={(e) => studio.edit((p) => ({ ...p, setChanges: e.target.checked ? [...p.setChanges, { clipId: c.id, ...matchStory(c.text), lighting: null }] : p.setChanges.filter((k) => k.clipId !== c.id) }))} />The story moves somewhere else here</label>
      {moved && [SetPicker, SetDesigner].map((Part, i) => <Part key={i} value={moved} story={c.text} onChange={(set: SetChoice, run?: string) => studio.edit((p) => ({ ...p, setChanges: p.setChanges.map((k) => (k.clipId === c.id ? { ...k, ...set } : k)) }), run ? `set:${c.id}:${run}` : "")} />)}
      <div className="flex gap-2">
        <Button onClick={() => studio.edit((p) => duplicateClip(p, c.id))}>Duplicate</Button>
        <Button tone="danger" onClick={() => { studio.edit((p) => deleteClip(p, c.id)); studio.select(a.id); }}>Delete</Button>
      </div>
    </div>
  );
}
