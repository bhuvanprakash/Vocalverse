"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";
import { Button, Field, inputClass, LANGUAGE_OPTIONS, Select, Slider } from "@/lib/components/ui";
import { addAsset, assetBuffers, previewBuffer, requestSpeech, stopPreview } from "@/lib/project/assets";
import { detectLanguage, makePerformer, voiceRequest, voicesForModel } from "@/lib/project/cast";
import { db, listProjects, loadProject } from "@/lib/project/db";
import { blankProject, newClip, projectEnd, type Asset, type Emotion, type Project } from "@/lib/project/schema";
import { download, fileName } from "@/lib/project/files";
import { createProject, useStudio } from "@/lib/project/store";

const PAIRS = [
  ["train", "nervous job applicant"], ["rain", "exhausted employee"], ["thunder", "shy child"], ["pigeon", "movie hero"], ["door", "gossiping aunty"],
  ["pressure cooker", "motivational speaker"], ["ceiling fan", "political leader"], ["clock", "impatient teacher"], ["bell", "opera singer"], ["autorickshaw", "action movie villain"],
];

interface Take { id: string; object: string; personality: string; text: string; emotion: Emotion; speaker: string; asset: Asset; voiced: { start: number; end: number } }

export function Miscast() {
  const router = useRouter();
  const { live, models } = useStudio();
  const [object, setObject] = useState(PAIRS[5][0]);
  const [personality, setPersonality] = useState(PAIRS[5][1]);
  const [language, setLanguage] = useState("hi-IN");
  const [style, setStyle] = useState("comedy");
  const [seconds, setSeconds] = useState(6);
  const [speaker, setSpeaker] = useState("");
  const [line, setLine] = useState<{ text: string; emotion: Emotion } | null>(null);
  const [takes, setTakes] = useState<Take[]>([]);
  const [busy, setBusy] = useState<"" | "writing" | "performing">("");
  const [error, setError] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);

  // `models` arrives with the server's model, which decides which voices exist.
  const voices = useMemo(() => voicesForModel().filter((v) => v.language === "any" || v.language === language).map((v) => ({ value: v.speaker, label: `${v.name}, ${v.style}` })), [language, models]); // eslint-disable-line react-hooks/exhaustive-deps
  const voice = voices.some((v) => v.value === speaker) ? speaker : voices[0]?.value ?? "";
  useEffect(() => {
    void listProjects().then(setProjects, () => {});
    return () => stopPreview();
  }, []);

  const guard = async (what: typeof busy, work: () => Promise<void>) => {
    setBusy(what);
    setError("");
    try {
      await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That did not work.");
    } finally {
      setBusy("");
    }
  };
  const write = () => guard("writing", async () => {
    const res = await fetch("/api/studio/line", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ object, personality, style, language, seconds }) });
    const json = (await res.json().catch(() => ({}))) as { text?: string; emotion?: Emotion; error?: string };
    if (!res.ok || !json.text) throw new Error(json.error ?? "Could not write a line.");
    setLine({ text: json.text, emotion: json.emotion ?? "neutral" });
  });
  const perform = () => guard("performing", async () => {
    if (!line?.text.trim()) return;
    const cast = makePerformer({ name: object, voice: { speaker: voice, pitch: 0, pace: 1, loudness: 1 }, emotion: line.emotion });
    const spokenIn = detectLanguage(line.text, language);
    // Each take asks for a fresh performance; Bulbul never says a line the same way twice.
    const said = await requestSpeech({ text: line.text, language: spokenIn, voice: voiceRequest(cast), trial: takes.filter((t) => t.text === line.text && t.speaker === voice).length });
    const { asset, voiced } = await addAsset(said.blob, { text: line.text, speaker: said.speaker, model: said.model, language: spokenIn, latencyMs: said.latencyMs, source: "bulbul" });
    setTakes((t) => [{ id: asset.id, object, personality, text: line.text, emotion: line.emotion, speaker: voice, asset, voiced }, ...t]);
    void previewBuffer(assetBuffers.get(asset.id)!).catch(() => {});
  });
  const send = (t: Take, target: string) => guard("", async () => {
    const p = target === "new" ? blankProject(`${t.object}, miscast`.slice(0, 80)) : await loadProject(target);
    if (!p) throw new Error("That project is gone.");
    const cast = makePerformer({ name: t.object[0].toUpperCase() + t.object.slice(1), object: t.object, personality: t.personality, emotion: t.emotion, voice: { speaker: t.speaker, pitch: 0, pace: 1, loudness: 1 }, language: t.asset.language }, p.performers.length);
    if (p.performers.length >= 16) throw new Error("That project already has 16 performers.");
    const end = projectEnd(p);
    const clip = newClip(cast.id, { text: t.text, assetId: t.asset.id, offset: t.voiced.start, duration: t.voiced.end - t.voiced.start, start: end ? end + 0.4 : 0 });
    const next = { ...p, performers: [...p.performers, cast], clips: [...p.clips, clip], assets: { ...p.assets, [t.asset.id]: t.asset }, revision: p.revision + 1, updatedAt: new Date().toISOString() };
    if (target === "new") await createProject(next);
    else await db.put("projects", next);
    router.push(`/studio/${next.id}`);
  });

  return (
    <div className="grid gap-10 md:grid-cols-[1fr_1.1fr]">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void write(); }}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="The object"><input required className={inputClass} value={object} maxLength={60} onChange={(e) => setObject(e.target.value)} /></Field>
          <Field label="Cast as"><input required className={inputClass} value={personality} maxLength={120} onChange={(e) => setPersonality(e.target.value)} /></Field>
        </div>
        <Button tone="quiet" onClick={() => { const [o, p] = PAIRS[Math.floor(Math.random() * PAIRS.length)]; setObject(o); setPersonality(p); }}>Surprise me</Button>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Language"><Select value={language} options={LANGUAGE_OPTIONS} onChange={setLanguage} /></Field>
          <Field label="Style"><Select value={style} options={["comedy", "melodrama", "thriller", "news bulletin", "bedtime story"]} onChange={setStyle} /></Field>
        </div>
        <Field label="Voice"><Select value={voice} options={voices} onChange={setSpeaker} /></Field>
        <Slider label="Length" value={seconds} min={2} max={15} step={1} show={(v) => `about ${v} s`} onChange={setSeconds} />
        <Button tone="main" type="submit" disabled={!live || busy !== ""}>{busy === "writing" ? "Writing…" : line ? "Write another line" : "Write the line"}</Button>
        {!live && <p className="text-sm text-[#FFCA58]">This needs live Sarvam access on the server.</p>}
      </form>

      <div className="space-y-5">
        <Field label="The line. Edit it, or write your own.">
          <textarea className={`${inputClass} p-3 text-lg`} rows={4} maxLength={400} value={line?.text ?? ""} onChange={(e) => setLine({ text: e.target.value, emotion: line?.emotion ?? "neutral" })} />
        </Field>
        <Button tone="main" disabled={!live || busy !== "" || !line?.text.trim()} onClick={() => void perform()}>{busy === "performing" ? "Performing…" : takes.some((t) => t.text === line?.text) ? "Perform it again" : "Perform it"}</Button>
        {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
        <ul className="divide-y divide-[#FFF1D6]/12">
          {takes.map((t, i) => (
            <li key={t.id} className="py-3">
              <p className="text-sm"><b>{t.object}</b>, {t.personality}. <span className="text-[#FFF1D6]/60">Take {takes.length - i}, {(t.voiced.end - t.voiced.start).toFixed(1)} s</span></p>
              <p className="mb-2 text-sm text-[#FFF1D6]/80">{t.text}</p>
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={() => void previewBuffer(assetBuffers.get(t.id)!).catch((e: Error) => setError(e.message))}><Play className="h-3.5 w-3.5" aria-hidden />Play</Button>
                <Button tone="quiet" onClick={() => void db.get<Blob>("audio", t.id).then((b) => b && download(b, `${fileName(t.object)}.wav`))}>Download WAV</Button>
                <select aria-label="Send to Studio" className="min-h-8 rounded-md bg-[#2A2F57] px-2 text-xs font-bold" value="" onChange={(e) => e.target.value && void send(t, e.target.value)}>
                  <option value="">Send to Studio…</option>
                  <option value="new">New project</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
