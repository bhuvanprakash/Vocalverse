"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Shuffle, Star } from "lucide-react";
import recorded from "@content/takes.json";
import { Button, Field, inputClass, LANGUAGE_OPTIONS, Select, Slider } from "@/lib/components/ui";
import { addAsset, assetBuffers, previewBuffer, requestSpeech, stopPreview } from "@/lib/project/assets";
import { detectLanguage, makePerformer, voiceRequest, voicesForModel } from "@/lib/project/cast";
import { db, listProjects, loadProject } from "@/lib/project/db";
import { blankProject, newClip, projectEnd, type Asset, type Emotion, type Project } from "@/lib/project/schema";
import { download, fileName } from "@/lib/project/files";
import { loadTake } from "@/lib/project/recorded";
import { createProject, useStudio } from "@/lib/project/store";
import { Wave } from "./Wave";
import { api } from "@/lib/api";

/** Each comes with a line written by hand, so it can be performed without asking a model to write. */
const PAIRS: [object: string, as: string, line: string, emotion: Emotion, photo: string][] = [
  ["pressure cooker", "motivational speaker", "दोस्तों, प्रेशर से डरो मत। मुझे देखो, तीन सीटी के बाद ही दाल गलती है!", "proud", "kitchen"],
  ["ceiling fan", "political leader", "भाइयों और बहनों, मैंने हर दिशा में काम किया है। गोल गोल, लेकिन काम किया है।", "proud", "office"],
  ["door", "gossiping aunty", "अरे सुनो, चौथी मंज़िल वाली रात के दो बजे आई थी। मैंने कुछ नहीं कहा, बस ज़रा सी चर्र की।", "whispering", "home"],
  ["clock", "impatient teacher", "मैं देख रही हूँ तुम मुझे देख रहे हो। पाँच मिनट और हैं। बैठ जाओ।", "angry", "classroom"],
  ["autorickshaw", "action movie villain", "मीटर? मीटर से तो बच्चे चलते हैं। यहाँ किराया मैं तय करता हूँ।", "suspicious", "street"],
  ["bell", "opera singer", "मैं बजती नहीं हूँ, मैं प्रस्तुति देती हूँ। कृपया तालियाँ मेरे बाद।", "dramatic", "temple"],
  ["rain", "exhausted employee", "सुबह से गिर रही हूँ, सर। आज हाफ़ डे मिल सकता है क्या?", "tired", "city"],
  ["mosquito", "poet in love", "तुम्हारे कान के पास जो कहा था, वो भिनभिनाहट नहीं, कविता थी।", "sad", "bedroom"],
];
/** Three from the show that a listener approved. They play without asking Bulbul for anything. */
const HEARD = [
  { id: "miscast-0-thunder", object: "Thunder", as: "a shy child", photo: "mountain" },
  { id: "miscast-1-train", object: "A train", as: "a nervous job applicant", photo: "station" },
  { id: "miscast-2-pigeon", object: "A pigeon", as: "a movie hero", photo: "cinema" },
] as const;
const SAID = Object.fromEntries((recorded as { approved: { id: string; text?: string }[] }).approved.map((t) => [t.id, t.text ?? ""]));
const an = (what: string) => `${/^[aeiou]/i.test(what) ? "an" : "a"} ${what}`;
/** Jobs for the shuffle, on top of the ones in the list. */
const JOBS = ["wedding planner", "cricket commentator", "strict librarian", "news anchor", "yoga teacher", "detective", "jealous ex", "tour guide", "astrologer", "customer care agent"];
const THINGS = ["fridge", "umbrella", "traffic light", "lift", "tawa", "remote control", "school bag", "pillow", "tube light", "water tank"];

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
  const [best, setBest] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);

  // `models` arrives with the server's model, which decides which voices exist.
  const voices = useMemo(() => voicesForModel().filter((v) => v.language === "any" || v.language === language).map((v) => ({ value: v.speaker, label: `${v.name}, ${v.style}` })), [language, models]); // eslint-disable-line react-hooks/exhaustive-deps
  const voice = voices.some((v) => v.value === speaker) ? speaker : voices[0]?.value ?? "";
  useEffect(() => {
    void listProjects().then(setProjects, () => {});
    return () => stopPreview();
  }, []);

  const cast = ([o, p, text, emotion]: readonly [string, string, string, Emotion, ...unknown[]]) => { setObject(o); setPersonality(p); setLine({ text, emotion }); };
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
    const res = await api("/api/studio/line", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ object, personality, style, language, seconds }) });
    const json = (await res.json().catch(() => ({}))) as { text?: string; emotion?: Emotion; error?: string };
    if (!res.ok || !json.text) throw new Error(json.error ?? "Could not write a line.");
    setLine({ text: json.text, emotion: json.emotion ?? "neutral" });
  });
  const say = async (who: string) => {
    if (!line?.text.trim()) return;
    const cast = makePerformer({ name: object, voice: { speaker: who, pitch: 0, pace: 1, loudness: 1 }, emotion: line.emotion });
    const spokenIn = detectLanguage(line.text, language);
    // Each take asks for a fresh performance; Bulbul never says a line the same way twice.
    const said = await requestSpeech({ text: line.text, language: spokenIn, voice: voiceRequest(cast), trial: takes.filter((t) => t.text === line.text && t.speaker === who).length });
    const { asset, voiced } = await addAsset(said.blob, { text: line.text, speaker: said.speaker, model: said.model, language: spokenIn, latencyMs: said.latencyMs, source: "bulbul" });
    setTakes((t) => [{ id: asset.id, object, personality, text: line.text, emotion: line.emotion, speaker: who, asset, voiced }, ...t]);
    return asset.id;
  };
  const perform = () => guard("performing", async () => {
    const id = await say(voice);
    if (id) void previewBuffer(assetBuffers.get(id)!).catch(() => {});
  });
  /** The chosen voice and the two after it in the list. */
  const three = useMemo(() => { const k = voices.findIndex((v) => v.value === voice); return [0, 1, 2].map((i) => voices[(k + i) % Math.max(1, voices.length)]?.value).filter((v, i, l): v is string => Boolean(v) && l.indexOf(v) === i); }, [voices, voice]);
  const audition = () => guard("performing", async () => { for (const v of three) await say(v); });
  const shuffle = () => {
    const pick = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)];
    setObject(pick([...THINGS, ...PAIRS.map((p) => p[0])].filter((o) => o !== object)));
    setPersonality(pick([...JOBS, ...PAIRS.map((p) => p[1])].filter((o) => o !== personality)));
    setLine({ text: "", emotion: "neutral" });
  };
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

  const photo = PAIRS.find((p) => p[0] === object)?.[4] ?? "elsewhere";
  const voiceName = (id: string) => voices.find((v) => v.value === id)?.label ?? id.replaceAll("_", " ");
  const big = "min-w-0 rounded-md border-b-2 border-[#FFCA58] bg-[#0E1020]/60 px-2 font-display font-extrabold text-[#FFCA58] focus:outline-2 focus:outline-[#FFCA58]";

  return (
    <div className="space-y-12">
      <section aria-label="Heard on the show">
        <h2 className="font-display text-2xl font-bold">Three that made it into the show</h2>
        <ul className="mt-4 grid gap-3 md:grid-cols-3">
          {HEARD.map((h) => (
            <li key={h.id} className="relative isolate flex min-h-64 flex-col justify-end overflow-hidden rounded-2xl p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/sets/${h.photo}.jpg`} alt="" loading="lazy" className="absolute inset-0 -z-20 h-full w-full object-cover" />
              <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,#0E1020_30%,#0E1020cc_60%,#0E102040)]" />
              <h3 className="font-display text-2xl font-extrabold leading-tight">{h.object}<span className="block text-base font-bold text-[#FFCA58]">as {h.as}</span></h3>
              <p className="mb-3 mt-1 line-clamp-3 text-sm text-[#FFF1D6]/90">{SAID[h.id]}</p>
              <Wave id={`take-${h.id}`} label={`${h.object} as ${h.as}`} load={() => loadTake(h.id)} onError={setError} />
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Cast your own">
        <h2 className="font-display text-2xl font-bold">Now give something else the wrong job</h2>
        <div role="group" aria-label="Ready-made miscastings" className="mt-4 flex flex-wrap gap-2">
          {PAIRS.map((q) => (
            <button key={q[0]} type="button" aria-pressed={object === q[0] && personality === q[1]} onClick={() => cast(q)} className="rounded-lg bg-[#1C2040] px-3.5 py-2 text-left hover:bg-[#2A2F57] focus-visible:outline-2 focus-visible:outline-[#FFCA58] aria-pressed:bg-[#FFF1D6] aria-pressed:text-[#15172B]">
              <span className="block font-display text-lg font-bold capitalize leading-tight">{q[0]}</span><span className="text-xs opacity-85">as {an(q[1])}</span>
            </button>
          ))}
        </div>

        <div className="relative isolate mt-5 overflow-hidden rounded-2xl p-5 sm:p-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/sets/${photo}.jpg`} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover" />
          <span aria-hidden className="absolute inset-0 -z-10 bg-[#0E1020]/80" />
          <form onSubmit={(e) => { e.preventDefault(); void write(); }}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 font-display text-2xl font-extrabold sm:text-4xl">
              <span aria-hidden>A</span><input required aria-label="The object" className={big} style={{ width: `${Math.max(5, object.length + 2)}ch`, maxWidth: "100%" }} value={object} maxLength={60} onChange={(e) => setObject(e.target.value)} />
              <span aria-hidden>as {an(personality).split(" ")[0]}</span><input required aria-label="Cast as" className={big} style={{ width: `${Math.max(6, personality.length + 2)}ch`, maxWidth: "100%" }} value={personality} maxLength={120} onChange={(e) => setPersonality(e.target.value)} />
              <Button className="!min-h-10" onClick={shuffle}><Shuffle className="h-4 w-4" aria-hidden />Surprise me</Button>
            </div>
            <label className="mt-6 block text-sm text-[#FFF1D6]/85">The line. Edit it, or write your own.
              <textarea className={`${inputClass} mt-1.5 !bg-[#0E1020]/80 p-4 font-display !text-xl leading-snug sm:!text-2xl`} rows={3} maxLength={400} placeholder="Write what it would say, or have one written." value={line?.text ?? ""} onChange={(e) => setLine({ text: e.target.value, emotion: line?.emotion ?? "neutral" })} />
            </label>
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <div className="w-full sm:w-64"><Field label="Voice"><Select value={voice} options={voices} onChange={setSpeaker} /></Field></div>
              <Button tone="main" className="!min-h-11 !px-5 !text-base" disabled={!live || busy !== "" || !line?.text.trim()} onClick={() => void perform()}>{busy === "performing" ? "Performing…" : takes.some((t) => t.text === line?.text) ? "Perform it again" : "Perform it"}</Button>
              <Button className="!min-h-11" disabled={!live || busy !== "" || !line?.text.trim() || three.length < 2} onClick={() => void audition()}>Hear {three.length} voices try it ({three.length} requests)</Button>
            </div>
            <fieldset className="mt-6 flex flex-wrap items-end gap-3 border-t border-[#FFF1D6]/15 pt-4">
              <legend className="sr-only">Have a line written</legend>
              <div className="w-32"><Field label="Language"><Select value={language} options={LANGUAGE_OPTIONS} onChange={setLanguage} /></Field></div>
              <div className="w-36"><Field label="Style"><Select value={style} options={["comedy", "melodrama", "thriller", "news bulletin", "bedtime story"]} onChange={setStyle} /></Field></div>
              <div className="w-40"><Slider label="Length" value={seconds} min={2} max={15} step={1} show={(v) => `about ${v} s`} onChange={setSeconds} /></div>
              <Button type="submit" className="!min-h-9" disabled={!live || busy !== ""}>{busy === "writing" ? "Writing…" : "Write a new line"}</Button>
            </fieldset>
          </form>
          {!live && <p className="mt-4 text-sm text-[#FFCA58]">New lines and performances need live Sarvam access on the server. The three above play without it.</p>}
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-[#FF8B92]">{error}</p>}
      </section>

      {takes.length > 0 && (
        <section aria-label="Your takes">
          <h2 className="font-display text-2xl font-bold">Your takes</h2>
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {takes.map((t, i) => (
              <li key={t.id} className={`space-y-3 rounded-2xl bg-[#1C2040] p-4 ${best === t.id ? "outline outline-2 outline-[#FFCA58]" : ""}`}>
                <div className="flex items-start gap-2">
                  <p className="min-w-0 flex-1 text-sm"><b className="block truncate font-display text-lg capitalize leading-tight">{t.object}</b>{voiceName(t.speaker)}. <span className="text-[#FFF1D6]/70">Take {takes.length - i}, {(t.voiced.end - t.voiced.start).toFixed(1)} s</span></p>
                  <Button tone="quiet" aria-pressed={best === t.id} aria-label={`Best take: take ${takes.length - i}`} onClick={() => setBest(best === t.id ? "" : t.id)}><Star className={`h-5 w-5 ${best === t.id ? "fill-[#FFCA58] text-[#FFCA58]" : ""}`} aria-hidden /></Button>
                </div>
                <p className="text-sm text-[#FFF1D6]/85">{t.text}</p>
                <Wave id={t.id} label={`take ${takes.length - i}`} color={best === t.id ? "#FFCA58" : "#54D6A5"} onError={setError} />
                <div className="flex flex-wrap items-center gap-2">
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
        </section>
      )}
    </div>
  );
}
