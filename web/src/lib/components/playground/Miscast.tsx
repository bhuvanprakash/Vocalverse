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
import { loadTake } from "@/lib/project/recorded";
import { createProject, useStudio } from "@/lib/project/store";

/** Each comes with a line written by hand, so it can be performed without asking a model to write. */
const PAIRS: [object: string, as: string, line: string, emotion: Emotion][] = [
  ["pressure cooker", "motivational speaker", "दोस्तों, प्रेशर से डरो मत। मुझे देखो, तीन सीटी के बाद ही दाल गलती है!", "proud"],
  ["ceiling fan", "political leader", "भाइयों और बहनों, मैंने हर दिशा में काम किया है। गोल गोल, लेकिन काम किया है।", "proud"],
  ["door", "gossiping aunty", "अरे सुनो, चौथी मंज़िल वाली रात के दो बजे आई थी। मैंने कुछ नहीं कहा, बस ज़रा सी चर्र की।", "whispering"],
  ["clock", "impatient teacher", "मैं देख रही हूँ तुम मुझे देख रहे हो। पाँच मिनट और हैं। बैठ जाओ।", "angry"],
  ["autorickshaw", "action movie villain", "मीटर? मीटर से तो बच्चे चलते हैं। यहाँ किराया मैं तय करता हूँ।", "suspicious"],
  ["bell", "opera singer", "मैं बजती नहीं हूँ, मैं प्रस्तुति देती हूँ। कृपया तालियाँ मेरे बाद।", "dramatic"],
  ["rain", "exhausted employee", "सुबह से गिर रही हूँ, सर। आज हाफ़ डे मिल सकता है क्या?", "tired"],
  ["mosquito", "poet in love", "तुम्हारे कान के पास जो कहा था, वो भिनभिनाहट नहीं, कविता थी।", "sad"],
];
/** Three from the show that a listener approved. */
const HEARD = [["miscast-0-thunder", "Thunder, cast as a shy child"], ["miscast-1-train", "A train, cast as a nervous job applicant"], ["miscast-2-pigeon", "A pigeon, cast as a movie hero"]] as const;

interface Take { id: string; object: string; personality: string; text: string; emotion: Emotion; speaker: string; asset: Asset; voiced: { start: number; end: number } }

export function Miscast() {
  const router = useRouter();
  const { live, models } = useStudio();
  const [object, setObject] = useState(PAIRS[0][0]);
  const [personality, setPersonality] = useState(PAIRS[0][1]);
  const [language, setLanguage] = useState("hi-IN");
  const [style, setStyle] = useState("comedy");
  const [seconds, setSeconds] = useState(6);
  const [speaker, setSpeaker] = useState("");
  const [line, setLine] = useState<{ text: string; emotion: Emotion } | null>({ text: PAIRS[0][2], emotion: PAIRS[0][3] });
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

  const cast = ([o, p, text, emotion]: (typeof PAIRS)[number]) => { setObject(o); setPersonality(p); setLine({ text, emotion }); };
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
    <div className="space-y-10">
      <div>
        <p className="max-w-2xl text-[#FFF1D6]/75">Give an object a job it should never have. Pick one of ours or invent your own, then hear Bulbul play it.</p>
        <div role="group" aria-label="Ready-made miscastings" className="mt-4 flex flex-wrap gap-2">
          {PAIRS.map((q) => (
            <button key={q[0]} type="button" aria-pressed={object === q[0] && personality === q[1]} onClick={() => cast(q)} className="rounded-lg bg-[#1C2040] px-3.5 py-2 text-left hover:bg-[#2A2F57] focus-visible:outline-2 focus-visible:outline-[#FFCA58] aria-pressed:bg-[#E4414C]">
              <span className="block font-display text-lg font-bold capitalize leading-tight">{q[0]}</span><span className="text-xs text-[#FFF1D6]/85">as {/^[aeiou]/.test(q[1]) ? "an" : "a"} {q[1]}</span>
            </button>
          ))}
        </div>
      </div>
    <div className="grid gap-10 md:grid-cols-[1fr_1.1fr]">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void write(); }}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="The object"><input required className={inputClass} value={object} maxLength={60} onChange={(e) => setObject(e.target.value)} /></Field>
          <Field label="Cast as"><input required className={inputClass} value={personality} maxLength={120} onChange={(e) => setPersonality(e.target.value)} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Language"><Select value={language} options={LANGUAGE_OPTIONS} onChange={setLanguage} /></Field>
          <Field label="Style"><Select value={style} options={["comedy", "melodrama", "thriller", "news bulletin", "bedtime story"]} onChange={setStyle} /></Field>
        </div>
        <Field label="Voice"><Select value={voice} options={voices} onChange={setSpeaker} /></Field>
        <Slider label="Length" value={seconds} min={2} max={15} step={1} show={(v) => `about ${v} s`} onChange={setSeconds} />
        <Button tone="main" type="submit" disabled={!live || busy !== ""}>{busy === "writing" ? "Writing…" : "Write a new line"}</Button>
        {!live && <p className="text-sm text-[#FFCA58]">New lines and performances need live Sarvam access on the server. The three recordings below play without it.</p>}
      </form>

      <div className="space-y-5">
        <Field label="The line. Edit it, or write your own.">
          <textarea className={`${inputClass} p-3 text-lg`} rows={4} maxLength={400} value={line?.text ?? ""} onChange={(e) => setLine({ text: e.target.value, emotion: line?.emotion ?? "neutral" })} />
        </Field>
        <Button tone="main" disabled={!live || busy !== "" || !line?.text.trim()} onClick={() => void perform()}>{busy === "performing" ? "Performing…" : takes.some((t) => t.text === line?.text) ? "Perform it again" : "Perform it"}</Button>
        {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
        <section aria-label="From the show" className="space-y-1">
          <h2 className="font-display text-lg font-bold">Hear three from the show</h2>
          {HEARD.map(([id, who]) => <Button key={id} tone="quiet" className="w-full justify-start text-left text-sm font-normal" onClick={() => void loadTake(id).then(({ asset }) => previewBuffer(assetBuffers.get(asset.id)!)).catch((e: Error) => setError(e.message))}><Play className="h-3.5 w-3.5 shrink-0 text-[#54D6A5]" aria-hidden />{who}</Button>)}
        </section>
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
    </div>
  );
}
