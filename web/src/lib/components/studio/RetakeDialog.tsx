"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Play, Square } from "lucide-react";
import { Button, Field, inputClass, LANGUAGE_NAMES, LANGUAGE_OPTIONS, Modal, Select, Slider } from "@/lib/components/ui";
import { assetBuffers, levelOf, loadAsset, previewBuffer, stopPreview } from "@/lib/project/assets";
import { DELIVERY, lineVoice, voiceRequest, voicesFor } from "@/lib/project/cast";
import { EMOTIONS, type Clip, type Emotion, type Performer, type Project, type Take } from "@/lib/project/schema";
import { studio, useStudio } from "@/lib/project/store";
import { acceptTake, matchGain, rateTake, takesOf, TIMINGS, activeTake, type Timing } from "@/lib/project/takes";
import { api } from "@/lib/api";

const voiceName = (s: string) => s.replaceAll("_", " ");

export function RetakeDialog({ open, onClose, clip, performer, project }: { open: boolean; onClose: () => void; clip: Clip; performer: Performer; project: Project }) {
  return (
    <Modal title={`Retake: ${performer.name}`} open={open} wide onClose={() => { stopPreview(); onClose(); }}>
      <Retake key={clip.id} clip={clip} a={performer} project={project} />
    </Modal>
  );
}

function Retake({ clip: c, a, project }: { clip: Clip; a: Performer; project: Project }) {
  const { live, tasks } = useStudio();
  const busy = Boolean(tasks[c.id]);
  const [text, setText] = useState(c.text);
  const [emotion, setEmotion] = useState<Emotion>(c.emotion ?? a.emotion);
  const [speaker, setSpeaker] = useState(a.voice.speaker);
  const [language, setLanguage] = useState(a.language);
  const [count, setCount] = useState(1);
  const [pick, setPick] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [options, setOptions] = useState<{ text: string; emotion: Emotion }[]>([]);
  const [wish, setWish] = useState("");
  const [writing, setWriting] = useState(false);

  // Takes made before histories existed still show up as the first entry.
  const active = activeTake(project, c);
  const takes = takesOf(project, c);
  const asset = c.assetId ? project.assets[c.assetId] : null;
  const voices = useMemo(() => {
    const list = voicesFor(language).map((v) => ({ value: v.speaker, label: `${v.name}, ${v.style}` }));
    return list.some((v) => v.value === speaker) ? list : [{ value: speaker, label: `${voiceName(speaker)} (not made for this language)` }, ...list];
  }, [language, speaker]);
  const fits = voicesFor(language).some((v) => v.speaker === speaker);

  const go = async () => {
    setError("");
    const r = await studio.retake(c.id, { count, text: text.trim(), emotion, language, voice: voiceRequest({ voice: { ...a.voice, speaker }, emotion }) });
    if (r.error) setError(`${r.error}${r.ids.length ? ` ${r.ids.length} of ${count} were made and kept.` : " Your current take is unchanged."}`);
    if (r.ids.length) setPick(r.ids[r.ids.length - 1]);
  };
  const rewrite = async () => {
    setWriting(true);
    setError("");
    try {
      const near = project.clips.filter((k) => k.kind === "dialogue").sort((l, r) => l.start - r.start);
      const i = near.findIndex((k) => k.id === c.id);
      const res = await api("/api/studio/line", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ line: text, wish, language, before: near[i - 1]?.text ?? "", after: near[i + 1]?.text ?? "", character: { name: a.name, object: a.object, personality: a.personality, ...a.bible } }),
      });
      const json = (await res.json().catch(() => ({}))) as { options?: { text: string; emotion: Emotion }[]; error?: string };
      if (!res.ok || !json.options) throw new Error(json.error ?? "Could not rewrite that.");
      setOptions(json.options);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not rewrite that.");
    } finally {
      setWriting(false);
    }
  };
  const d = DELIVERY[emotion];

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_1.15fr]">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void go(); }}>
        <dl className="grid grid-cols-[6.5rem_1fr] gap-y-1 rounded-md bg-[#0E1020] p-3 text-xs">
          <dt className="text-[#FFF1D6]/60">Now playing</dt><dd>{asset ? c.text || "Imported sound" : "Nothing recorded yet"}</dd>
          <dt className="text-[#FFF1D6]/60">Voice</dt><dd>{asset ? `${voiceName(asset.speaker)}, ${LANGUAGE_NAMES[asset.language] ?? "no language"}` : voiceName(a.voice.speaker)}</dd>
          <dt className="text-[#FFF1D6]/60">Delivery</dt><dd>{active?.direction ?? c.emotion ?? a.emotion}</dd>
          <dt className="text-[#FFF1D6]/60">Source</dt><dd>{asset ? (asset.source === "import" ? "Imported file" : asset.model) : "None"}</dd>
          <dt className="text-[#FFF1D6]/60">Length</dt><dd>{c.duration.toFixed(2)} s on the timeline</dd>
          <dt className="text-[#FFF1D6]/60">Takes</dt><dd>{Math.max(takes.length, asset ? 1 : 0)}</dd>
        </dl>
        <Field label="Dialogue"><textarea className={inputClass} rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} /></Field>
        <div className="flex gap-2">
          <input className={inputClass} aria-label="How to rewrite it" placeholder="Funnier, shorter, more formal…" maxLength={200} value={wish} onChange={(e) => setWish(e.target.value)} />
          <Button className="shrink-0" disabled={!live || writing || !text.trim()} onClick={() => void rewrite()}>{writing ? "Writing…" : "Rewrite"}</Button>
        </div>
        {options.length > 0 && (
          <ul aria-label="Rewrites" className="space-y-1">
            {options.map((o) => <li key={o.text}><button type="button" className="w-full rounded-md bg-[#2A2F57] p-2 text-left text-sm hover:bg-[#363c6e] focus-visible:outline-2 focus-visible:outline-[#FFCA58]" onClick={() => { setText(o.text); setEmotion(o.emotion); }}>{o.text} <span className="text-xs text-[#FFF1D6]/60">{o.emotion}</span></button></li>)}
          </ul>
        )}
        <Field label="Delivery"><Select value={emotion} options={EMOTIONS} onChange={setEmotion} /></Field>
        <p className="text-xs text-[#FFF1D6]/60">Bulbul has no emotion setting. “{emotion}” is sent as pace {d.pace}×, pitch {d.pitch >= 0 ? "+" : ""}{d.pitch}, loudness {d.loudness}×, temperature {d.temperature}.</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Performer's voice"><Select value={speaker} options={voices} onChange={setSpeaker} /></Field>
          <Field label="Language"><Select value={language} options={LANGUAGE_OPTIONS} onChange={setLanguage} /></Field>
        </div>
        {!fits && <p className="text-xs text-[#FFCA58]">This voice was recorded for another language. It may mispronounce.</p>}
        <Slider label="How many takes" value={count} min={1} max={4} step={1} onChange={setCount} />
        <div className="flex gap-2">
          <Button tone="main" type="submit" className="flex-1" disabled={!live || busy || !text.trim()}>{busy ? "Performing…" : !live ? "Live voices are off" : count === 1 ? "Retake (1 Bulbul request)" : `Generate ${count} alternatives (${count} requests)`}</Button>
          {busy && <Button onClick={studio.cancelVoicing}>Stop</Button>}
        </div>
        {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
      </form>
      <Takes clip={c} project={project} takes={takes} pick={pick} onPick={setPick} />
    </div>
  );
}

function Takes({ clip: c, project, takes, pick, onPick }: { clip: Clip; project: Project; takes: Take[]; pick: string | null; onPick: (id: string) => void }) {
  const [match, setMatch] = useState(true);
  const [timing, setTiming] = useState<Timing>("shift");
  const [playing, setPlaying] = useState<"A" | "B" | null>(null);
  const [note, setNote] = useState("");
  const active = takes.find((t) => t.assetId === c.assetId);
  const b = takes.find((t) => t.id === pick && t.id !== active?.id) ?? takes.filter((t) => t.id !== active?.id).pop();
  useEffect(() => { for (const t of takes) void loadAsset(t.assetId); }, [takes]);

  if (!takes.length) return <p className="self-center text-sm text-[#FFF1D6]/70">No other takes yet. New ones appear here, and the timeline keeps the current one until you accept another.</p>;

  const hear = async (side: "A" | "B") => {
    const t = side === "A" ? active : b;
    if (!t) return;
    setNote("");
    const [bufA, bufB] = await Promise.all([active, b].map((k) => (k ? loadAsset(k.assetId) : null)));
    const buf = side === "A" ? bufA : bufB;
    if (!buf) return setNote("That recording is missing from this browser.");
    const gains = match && active && b && bufA && bufB ? matchGain(levelOf(bufA, active.from, active.duration), levelOf(bufB, b.from, b.duration)) : [1, 1];
    setPlaying(side);
    await previewBuffer(buf, undefined, { gain: gains[side === "A" ? 0 : 1], from: t.from, seconds: t.duration }).catch((e: Error) => setNote(e.message));
    setPlaying((now) => (now === side ? null : now));
  };
  const plan = b ? acceptTake(project, c.id, b.id, timing) : null;
  const diff = active && b ? b.duration - active.duration : 0;
  const original = takes[0];

  return (
    <section aria-label="Takes" className="space-y-4">
      {active && b ? (
        <div className="space-y-3 rounded-md bg-[#0E1020] p-3">
          <div className="grid grid-cols-2 gap-2">
            {(["A", "B"] as const).map((side) => (
              <Button key={side} tone="plain" on={playing === side} className="flex-col items-start gap-0 px-3 py-2 text-left" onClick={() => (playing === side ? stopPreview() : void hear(side))} aria-label={`Play ${side}: ${side === "A" ? "in the scene now" : `take ${takes.indexOf(b) + 1}`}`}>
                <span className="flex items-center gap-1.5 text-base">{playing === side ? <Square className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}{side}</span>
                <span className="font-normal opacity-80">{side === "A" ? "In the scene now" : `Take ${takes.indexOf(b) + 1}`}</span>
              </Button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={match} onChange={(e) => setMatch(e.target.checked)} />Match loudness, so the louder one does not win by being louder</label>
          <p className="text-xs text-[#FFF1D6]/75">B is {Math.abs(diff) < 0.02 ? "the same length" : `${Math.abs(diff).toFixed(2)} s ${diff > 0 ? "longer" : "shorter"}`}. A: {active.duration.toFixed(2)} s. B: {b.duration.toFixed(2)} s.</p>
          <Field label="If you accept B"><Select value={timing} options={TIMINGS} onChange={setTiming} /></Field>
          {plan?.notes.map((n) => <p key={n} className="text-xs text-[#FFCA58]">{n}</p>)}
          <div className="flex flex-wrap gap-2">
            <Button tone="main" onClick={() => { stopPreview(); setNote(studio.accept(c.id, b.id, timing) ? "Accepted. The one it replaced is still in the list." : useStudio.getState().notice?.text ?? ""); }}>Accept take</Button>
            {original.id !== active.id && <Button onClick={() => setNote(studio.accept(c.id, original.id, timing) ? "The original is back." : useStudio.getState().notice?.text ?? "")}>Restore original</Button>}
          </div>
        </div>
      ) : <p className="text-sm text-[#FFF1D6]/70">One take so far. Record another to compare them.</p>}
      {note && <p role="status" className="text-xs text-[#54D6A5]">{note}</p>}
      <ol className="divide-y divide-[#FFF1D6]/10">
        {takes.map((t, i) => {
          const on = t.id === active?.id;
          return (
            <li key={t.id} className={`space-y-1 py-2 ${b?.id === t.id ? "border-l-4 border-l-[#9B78FF] pl-2" : on ? "border-l-4 border-l-[#54D6A5] pl-2" : "border-l-4 border-l-transparent pl-2"}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm"><b>Take {i + 1}</b>{i === 0 ? ", original" : ""}{on ? ", in the scene" : ""}</span>
                {!on && b?.id !== t.id && <Button tone="quiet" onClick={() => onPick(t.id)}>Compare as B</Button>}
              </div>
              <p className="text-sm text-[#FFF1D6]/85">{t.script || "Imported sound"}</p>
              <p className="text-xs text-[#FFF1D6]/60">{t.direction}, {voiceName(t.speaker)}, {t.duration.toFixed(2)} s, {t.provenance === "cached" ? "reused from the server's cache" : t.provenance === "import" ? "imported" : t.model}{t.createdAt ? `, ${new Date(t.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""}</p>
              <div role="group" aria-label={`Rate take ${i + 1}`} className="flex gap-0.5">
                {[1, 2, 3, 4, 5].map((n) => <Button key={n} tone="quiet" className="min-h-6 px-2 py-0.5" on={t.rating === n} aria-label={`${n} out of 5`} onClick={() => studio.edit((p) => rateTake(p, t.id, t.rating === n ? null : n))}>{n}</Button>)}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
