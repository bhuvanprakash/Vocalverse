"use client";

import React, { useEffect, useRef, useState } from "react";
import { Play, Square } from "lucide-react";
import { master } from "@/lib/audio/loudness";
import { decodeVoice, forged, forgeFrom, looped, record } from "@/lib/audio/performance";
import { encodeWav } from "@/lib/audio/render";
import { SOLO, subjectOf, type SubjectId } from "@/lib/audio/subjects";
import { BecomeSlider, SUBJECT_ICON } from "@/lib/components/BecomeSlider";
import { Button, Modal, Slider } from "@/lib/components/ui";
import { addAsset, previewBuffer, stopPreview } from "@/lib/project/assets";
import { db } from "@/lib/project/db";
import { attachVoice, patchClip } from "@/lib/project/edit";
import type { Clip, Performer } from "@/lib/project/schema";
import { studio, useStudio } from "@/lib/project/store";
import { addTake } from "@/lib/project/takes";

/** Which sound a line is already trying to make. */
const NAMED: [SubjectId, RegExp][] = [
  ["train", /छुक|chh?uk|train|ट्रेन|रेल/i], ["rain", /टिप|टप|झम|rain|बारिश/i], ["thunder", /गड़|धड़ाम|कड़|thunder|बिजली|बादल/i], ["wind", /हू|साँय|सांय|wind|whoosh|हवा/i],
  ["sea", /लहर|समुद्र|sea\b|wave|ocean/i], ["horse", /खट|टाप|टप टप|horse|घोड़/i], ["heart", /धक|धड़क|heart|दिल/i], ["cooker", /सीटी|सीई|सीऽ|cooker|कुकर|kettle/i],
];
const guess = (text: string) => NAMED.find(([, r]) => r.test(text))?.[0] ?? "train";
const mono = ([a, b]: Float32Array[]) => a.map((x, i) => (x + (b?.[i] ?? x)) / 2);

/** Makes a take of this line in which the person turns into the thing they are saying. The earlier take stays. */
export function BecomeDialog({ clip: c, performer: a, onClose }: { clip: Clip; performer: Performer; onClose: () => void }) {
  const [id, setId] = useState<SubjectId>(() => guess(`${c.text} ${a.name} ${a.object}`));
  const [own, setOwn] = useState(Boolean(c.assetId));
  const [from, setFrom] = useState(c.loop ? 1 : 0);
  const [to, setTo] = useState(1);
  const [seconds, setSeconds] = useState(Math.round(Math.min(30, Math.max(6, c.duration))));
  const [busy, setBusy] = useState<"" | "making" | "playing">("");
  const [error, setError] = useState("");
  /** Which press is the latest. An older one that is still being made is dropped when it is done. */
  const turn = useRef(0);
  const hush = () => { turn.current += 1; stopPreview(); setBusy(""); };
  useEffect(() => () => { turn.current += 1; stopPreview(); }, []);
  const s = subjectOf(id);

  const make = async () => {
    const blob = own && c.assetId ? await db.get<Blob>("audio", c.assetId) : null;
    if (own && !blob) throw new Error("This line has no recording in this browser yet.");
    const voice = blob && (await decodeVoice(await blob.arrayBuffer()));
    const f = voice ? forgeFrom(s, c.loop ? voice : voice.slice(Math.floor(c.offset * 22050), Math.ceil((c.offset + c.duration * c.rate * a.rate) * 22050))) : await forged(s);
    // A bed that stays the same all through can go round without a seam.
    const bed = c.loop && from === to;
    const audio = await record(s, f, { seconds: seconds + (bed ? 1 : 0), calls: s.call && s.id !== "thunder" && !c.loop ? [seconds * 0.55] : [], moment: (t) => {
      // A moment to hear who it is, and a moment to hear what they became.
      const k = Math.max(0, Math.min(1, (t / seconds - 0.12) / 0.6));
      return { become: from + (to - from) * k * k * (3 - 2 * k), speed: s.pace.start, side: 0, away: 0 };
    } });
    const one = { sampleRate: audio.sampleRate, channels: [mono((bed ? looped(audio) : audio).channels)] };
    master(one, -18);
    return new Blob([encodeWav(one)], { type: "audio/wav" });
  };
  const run = async (what: "making" | "playing", work: () => Promise<void>) => {
    hush();
    const mine = turn.current;
    setBusy(what);
    setError("");
    try { await work(); } catch (e) { if (mine === turn.current) setError(e instanceof Error ? e.message.replace("Come closer to the microphone and say it louder.", "Try our recording instead.") : "It could not be made."); }
    if (mine === turn.current) setBusy("");
  };
  const hear = () => run("playing", async () => {
    const mine = turn.current, blob = await make(), sound = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await blob.arrayBuffer());
    if (mine === turn.current) await previewBuffer(sound);
  });
  const put = () => run("making", async () => {
    const was = c.assetId ? useStudio.getState().project?.assets[c.assetId] : null;
    const { asset } = await addAsset(await make(), {
      text: c.text || s.say || s.name, language: was?.language ?? "hi-IN", latencyMs: null, source: own && was ? was.source : "bulbul",
      speaker: own && was ? was.speaker : "recorded voice", model: `${own && was ? was.model : "bulbul"}, turned into ${s.name.toLowerCase()} here`.slice(0, 120),
    });
    const whole = { start: 0, end: asset.duration };
    studio.edit((p) => {
      const kept = addTake(p, c.id, asset, whole, { direction: c.emotion ?? a.emotion, cached: true }).project;
      return patchClip(attachVoice(kept, c.id, asset, whole), c.id, { kind: "foley", fadeOut: Math.max(c.fadeOut, c.loop ? 0 : 0.4) });
    });
    studio.notify(`${a.name} turns into ${s.name.toLowerCase()}.${was ? " The earlier take is under Retake." : ""}`);
    onClose();
  });

  return (
    <Modal title="Turn it into the real sound" open onClose={onClose} wide>
      <div className="space-y-5">
        <p className="max-w-xl text-sm text-[#FFF1D6]/80">The person starts to say it and turns into the thing itself. It is cut from the voice, with no sound effects and no Bulbul requests.</p>
        <div role="group" aria-label="What they turn into" className="flex flex-wrap gap-1.5">
          {SOLO.map((k) => { const Icon = SUBJECT_ICON[k.id]; return <Button key={k.id} aria-pressed={k.id === id} className={`!min-h-10 ${k.id === id ? "!bg-[#FFF1D6] !text-[#15172B]" : ""}`} onClick={() => setId(k.id)}><Icon className="h-4 w-4" aria-hidden />{k.name}</Button>; })}
        </div>
        <fieldset className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <legend className="mb-1 text-xs text-[#FFF1D6]/75">Whose voice</legend>
          <label className="flex items-center gap-2"><input type="radio" name="whose" checked={own} disabled={!c.assetId} onChange={() => setOwn(true)} />{a.name}, from this line</label>
          <label className="flex items-center gap-2"><input type="radio" name="whose" checked={!own} onChange={() => setOwn(false)} />Our recording, “{s.title.match(/saying (.*)\.$/)?.[1]}”</label>
        </fieldset>
        <div className="rounded-xl bg-[#0E1020] p-4">
          <p className="text-xs text-[#FFF1D6]/75">At the start</p><BecomeSlider small id={id} value={from} disabled={false} onChange={setFrom} />
          <p className="mt-2 text-xs text-[#FFF1D6]/75">At the end</p><BecomeSlider small id={id} value={to} disabled={false} onChange={setTo} />
        </div>
        <Slider label="Length" value={seconds} min={4} max={30} step={1} show={(v) => `${v} s`} onChange={setSeconds} />
        {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button tone="main" className="!min-h-10" disabled={busy === "making"} onClick={() => void put()}>{busy === "making" ? "Making it…" : "Put it in the scene"}</Button>
          <Button className="!min-h-10" disabled={busy === "making"} onClick={() => (busy === "playing" ? hush() : void hear())}>{busy === "playing" ? <Square className="h-4 w-4 fill-current" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}{busy === "playing" ? "Stop" : "Hear it first"}</Button>
        </div>
      </div>
    </Modal>
  );
}
