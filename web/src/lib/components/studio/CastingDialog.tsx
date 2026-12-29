"use client";

import React, { useEffect, useState } from "react";
import { Play, Star } from "lucide-react";
import { Button, Field, inputClass, LANGUAGE_NAMES, Modal } from "@/lib/components/ui";
import { addAsset, loadAsset, previewBuffer, requestSpeech, stopPreview } from "@/lib/project/assets";
import { VOICE_LIBRARY } from "@/lib/project/cast";
import { castOffline, favourites, toggleFavourite, type Pick } from "@/lib/project/casting";
import { patchPerformer } from "@/lib/project/edit";
import { newId, type Performer, type Project } from "@/lib/project/schema";
import { studio, useStudio } from "@/lib/project/store";
import { api } from "@/lib/api";

/** One sentence everyone reads, so the only thing that differs is the voice. */
const SENTENCE: Record<string, string> = { "hi-IN": "सुनिए, आज की आखिरी गाड़ी ज़रा देर से आएगी।", "en-IN": "Listen, the last train tonight will be a little late." };

export function CastingDialog({ open, onClose, performer: a, project }: { open: boolean; onClose: () => void; performer: Performer; project: Project }) {
  return <Modal title={`Find a voice for ${a.name}`} open={open} wide onClose={() => { stopPreview(); onClose(); }}><Casting a={a} project={project} onClose={onClose} /></Modal>;
}

function Casting({ a, project, onClose }: { a: Performer; project: Project; onClose: () => void }) {
  const live = useStudio((s) => s.live);
  const [who, setWho] = useState([a.object, a.personality, a.bible.style].filter(Boolean).join(", "));
  const [line, setLine] = useState(project.clips.find((c) => c.performerId === a.id && c.kind === "dialogue")?.text ?? SENTENCE[a.language] ?? "");
  const [picks, setPicks] = useState<Pick[]>([]);
  const [by, setBy] = useState("");
  const [heard, setHeard] = useState<Record<string, string>>({});
  const [compare, setCompare] = useState<string[]>([]);
  const [favs, setFavs] = useState<string[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => setFavs(favourites()), []);
  // Another sentence makes earlier auditions incomparable.
  useEffect(() => setHeard({}), [line]);

  const search = async () => {
    setBusy("search");
    setError("");
    try {
      if (live) {
        const res = await api("/api/studio/cast", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ character: who, language: a.language }) });
        const json = (await res.json().catch(() => ({}))) as { picks?: Pick[]; by?: string; error?: string };
        if (res.ok && json.picks) {
          setPicks(json.picks);
          setBy(json.by ?? "");
          return;
        }
        setError(`${json.error ?? "The casting director could not be reached."} Matched by published style instead.`);
      }
      setPicks(castOffline(who, a.language));
      setBy("");
    } finally {
      setBusy("");
    }
  };
  const audition = async (speaker: string) => {
    setError("");
    setBusy(speaker);
    try {
      let id = heard[speaker];
      if (!id) {
        const said = await requestSpeech({ text: line, language: a.language, voice: { speaker, pitch: a.voice.pitch, pace: a.voice.pace, loudness: a.voice.loudness } });
        id = (await addAsset(said.blob, { text: line, speaker, model: said.model, language: a.language, latencyMs: said.latencyMs, source: "bulbul", settings: said.settings, requestId: said.requestId }, newId("audition"))).asset.id;
        setHeard((h) => ({ ...h, [speaker]: id }));
      }
      setBusy("");
      const buf = await loadAsset(id);
      if (buf) await previewBuffer(buf);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That audition failed.");
      setBusy("");
    }
  };
  const cast = (speaker: string, everywhere: boolean) => {
    studio.edit((p) => (everywhere ? p.performers.filter((k) => k.language === a.language || k.id === a.id) : [a]).reduce((q, k) => patchPerformer(q, k.id, { voice: { ...q.performers.find((x) => x.id === k.id)!.voice, speaker } }), p));
    onClose();
  };
  const row = (speaker: string, why: string) => {
    const v = VOICE_LIBRARY.find((k) => k.speaker === speaker);
    return (
      <li key={speaker} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
        <div className="min-w-48 flex-1">
          <p className="text-sm"><b>{v?.name ?? speaker}</b>, {v?.style}{a.voice.speaker === speaker ? ", current voice" : ""}</p>
          <p className="text-xs text-[#FFF1D6]/70">{why}</p>
        </div>
        <Button disabled={!live || busy !== ""} onClick={() => void audition(speaker)}><Play className="h-3.5 w-3.5" aria-hidden />{busy === speaker ? "Reading…" : heard[speaker] ? "Hear again" : "Audition"}</Button>
        <Button tone="quiet" on={compare.includes(speaker)} disabled={!compare.includes(speaker) && compare.length === 3} onClick={() => setCompare((l) => (l.includes(speaker) ? l.filter((s) => s !== speaker) : [...l, speaker]))}>Compare</Button>
        <Button tone="quiet" aria-label={`${favs.includes(speaker) ? "Remove from" : "Save to"} favourites: ${v?.name}`} aria-pressed={favs.includes(speaker)} onClick={() => setFavs(toggleFavourite(speaker))}><Star className={`h-4 w-4 ${favs.includes(speaker) ? "fill-[#FFCA58] text-[#FFCA58]" : ""}`} aria-hidden /></Button>
        <Button tone="main" onClick={() => cast(speaker, false)}>Cast</Button>
      </li>
    );
  };
  const known = favs.filter((f) => VOICE_LIBRARY.some((v) => v.speaker === f) && !picks.some((p) => p.speaker === f));

  return (
    <div className="space-y-4">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void search(); }}>
        <Field label="Describe the character"><textarea className={inputClass} rows={2} minLength={4} maxLength={500} value={who} onChange={(e) => setWho(e.target.value)} placeholder="A tired night guard who secretly writes poetry" /></Field>
        <Field label="Everyone reads this line"><input className={inputClass} maxLength={300} value={line} onChange={(e) => setLine(e.target.value)} /></Field>
        <Button tone="main" type="submit" disabled={busy !== "" || who.trim().length < 4}>{busy === "search" ? "Casting…" : picks.length ? "Try another search" : "Suggest voices"}</Button>
      </form>
      {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
      {picks.length > 0 && (
        <>
          <p className="text-xs text-[#FFF1D6]/65">{by ? `Ranked by ${by}` : "Matched"} from each voice&apos;s published name and style in {LANGUAGE_NAMES[a.language] ?? a.language}. Nobody has listened yet, so audition before you decide.{live ? " Each new audition is one Bulbul request." : " Auditions need live voices."}</p>
          {compare.length > 1 && (
            <div className="rounded-md bg-[#0E1020] p-3">
              <p className="mb-2 text-xs">Same line, {compare.length} voices:</p>
              <div className="flex flex-wrap gap-2">{compare.map((s) => <Button key={s} disabled={!live || busy !== ""} onClick={() => void audition(s)}><Play className="h-3.5 w-3.5" aria-hidden />{VOICE_LIBRARY.find((v) => v.speaker === s)?.name}</Button>)}</div>
            </div>
          )}
          <ol className="divide-y divide-[#FFF1D6]/10">{picks.map((p) => row(p.speaker, p.why))}</ol>
        </>
      )}
      {known.length > 0 && <><h3 className="text-sm font-bold">Your favourites</h3><ul className="divide-y divide-[#FFF1D6]/10">{known.map((s) => row(s, "Saved by you."))}</ul></>}
      <p className="text-xs text-[#FFF1D6]/60">Want one voice for the whole cast? <button type="button" className="font-bold text-[#FFCA58] underline" onClick={() => cast(a.voice.speaker, true)}>Use {a.name}&apos;s voice across the project</button></p>
    </div>
  );
}
