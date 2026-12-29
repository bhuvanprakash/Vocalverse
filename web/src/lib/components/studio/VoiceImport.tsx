"use client";

import { openMic } from "@/lib/audio/session";
import React, { useEffect, useRef, useState } from "react";
import { Mic } from "lucide-react";
import { GLASS, Heading, Steps } from "./Room";
import { Button, clock, Field, LANGUAGE_OPTIONS, Select } from "@/lib/components/ui";
import { toParagraphs, type DictationState, type Source } from "@/lib/project/source";
import { ask, wait } from "./DocumentImport";
import { api, UPLOAD_LIMIT } from "@/lib/api";

const LONGEST = 600;
const LANGUAGES = [{ value: "auto", label: "Work it out" }, ...LANGUAGE_OPTIONS];
export interface Heard { transcript: string; corrections: { heard: string; wrote: string }[]; raw: boolean }

const lengthOf = (url: string) => new Promise<number>((done) => {
  const a = new Audio();
  // A recording made in the browser says "Infinity" until it is read to the end.
  a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? a.duration : 0);
  a.onerror = () => done(0);
  a.src = url;
});

/** For telling a whole story. Short commands to the director use the microphone in the studio, and Saaras. */
export function VoiceImport({ live, onSource, onBack }: { live: boolean; onSource: (s: Source, heard: Heard) => void; onBack: () => void }) {
  const [state, setState] = useState<"idle" | "recording" | "paused">("idle");
  const [seconds, setSeconds] = useState(0);
  const [take, setTake] = useState<{ blob: Blob; url: string; seconds: number } | null>(null);
  const [language, setLanguage] = useState("auto");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const rec = useRef<MediaRecorder | null>(null), stop = useRef<AbortController | null>(null), drop = useRef(false), told = useRef(0);

  const wave = useRef<HTMLCanvasElement>(null), ears = useRef<{ ctx: AudioContext; ear: AnalyserNode } | null>(null);

  const release = () => { rec.current?.stream.getTracks().forEach((t) => t.stop()); void ears.current?.ctx.close(); ears.current = null; };
  useEffect(() => () => { drop.current = true; if (rec.current && rec.current.state !== "inactive") rec.current.stop(); release(); stop.current?.abort(); }, []);
  useEffect(() => () => { if (take) URL.revokeObjectURL(take.url); }, [take]);
  useEffect(() => {
    if (state !== "recording") return;
    const t = setInterval(() => {
      told.current += 0.25;
      setSeconds(told.current);
      if (told.current >= LONGEST) rec.current?.stop();
    }, 250);
    return () => clearInterval(t);
  }, [state]);

  // What the microphone hears, newest on the right, so it is plain that it is hearing.
  useEffect(() => {
    if (state !== "recording" || !ears.current) return;
    const { ear } = ears.current, data = new Uint8Array(ear.fftSize), step = 12;
    const timer = setInterval(() => {
      const c = wave.current, g = c?.getContext("2d");
      if (!c || !g) return;
      ear.getByteTimeDomainData(data);
      const loud = Math.min(1, data.reduce((m, x) => Math.max(m, Math.abs(x - 128)), 0) / 80), h = Math.max(6, loud * c.height);
      g.globalCompositeOperation = "copy";
      g.drawImage(c, -step, 0);
      g.globalCompositeOperation = "source-over";
      g.fillStyle = "#FFCA58";
      g.fillRect(c.width - step, (c.height - h) / 2, step - 5, h);
    }, 60);
    return () => clearInterval(timer);
  }, [state]);

  const start = async () => {
    setError("");
    try {
      const stream = await openMic(true);
      const chunks: Blob[] = [], r = new MediaRecorder(stream, { audioBitsPerSecond: 48_000 }); // Ten minutes then fits in one upload.
      if (drop.current && !document.body.contains(anchor.current)) return stream.getTracks().forEach((t) => t.stop());
      rec.current = r;
      drop.current = false;
      told.current = 0;
      setSeconds(0);
      r.ondataavailable = (e) => void (e.data.size && chunks.push(e.data));
      r.onstop = () => {
        release();
        setState("idle");
        if (drop.current) return;
        const blob = new Blob(chunks, { type: r.mimeType });
        setTake({ blob, url: URL.createObjectURL(blob), seconds: told.current });
      };
      r.start(1000);
      try {
        const ctx = new AudioContext(), ear = ctx.createAnalyser();
        ear.fftSize = 1024;
        ctx.createMediaStreamSource(stream).connect(ear);
        ears.current = { ctx, ear };
      } catch { /* Without the picture it still records. */ }
      setState("recording");
    } catch {
      setError("The microphone is blocked or missing. Allow it in the browser, upload a recording, or go back and paste the story.");
    }
  };
  const anchor = useRef<HTMLElement | null>(null);
  const choose = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > UPLOAD_LIMIT) return setError("That recording is over 4.3 MB. Send a shorter one, or save it as MP3 or M4A.");
    const url = URL.createObjectURL(file);
    setError("");
    setTake({ blob: file, url, seconds: await lengthOf(url) });
  };

  const send = async () => {
    if (!take) return;
    const ctl = (stop.current = new AbortController()), signal = ctl.signal;
    setError("");
    setStatus("Sending the recording");
    try {
      const form = new FormData();
      form.append("audio", take.blob); form.append("language", language); form.append("seconds", String(Math.ceil(take.seconds)));
      const first = await ask<{ job: string } | DictationState>("/api/import/dictate", { method: "POST", body: form, signal });
      let now: DictationState = "job" in first ? { state: "reading" } : first;
      while (now.state !== "done" && "job" in first) {
        setStatus("Dictate is writing it down");
        await wait(5000, signal);
        now = await ask<DictationState>(`/api/import/dictate?job=${first.job}`, { signal });
      }
      if (now.state !== "done") return;
      // The words are here, so Sarvam's copy can go. If this fails, theirs expires after seven days.
      if ("job" in first) void api(`/api/import/dictate?job=${first.job}`, { method: "DELETE" }).catch(() => {});
      if (!now.text) throw new Error("No speech was heard in that recording.");
      onSource({ from: "voice", paragraphs: toParagraphs(now.text) }, { transcript: now.transcript, corrections: now.corrections, raw: now.raw });
    } catch (err) {
      setError(signal.aborted ? "Stopped. Your recording is still here." : err instanceof Error ? err.message : "That recording could not be read.");
    } finally {
      setStatus("");
    }
  };

  return (
    <section ref={anchor} aria-label="Tell your story">
      <Heading title="Tell it as you would to a friend" onBack={!status && state === "idle" ? onBack : undefined}>In any language you like. The microphone is on only between Record and Stop, for ten minutes at most.</Heading>
      <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className={`${GLASS} grid min-h-[27rem] content-center justify-items-center gap-6 p-5 text-center sm:p-8`}>
          {state === "idle" && !take && (
            <>
              <button type="button" onClick={() => void start()} className="grid h-40 w-40 place-content-center justify-items-center gap-1 rounded-full bg-[#E4414C] font-display text-2xl font-bold text-white shadow-[0_0_0_12px_#E4414C33] transition-transform hover:scale-[1.03] focus-visible:outline-[3px] focus-visible:outline-offset-[16px] focus-visible:outline-[#FFCA58] motion-reduce:transform-none"><Mic className="h-10 w-10" aria-hidden />Record</button>
              <label className="mt-2 inline-flex min-h-11 cursor-pointer items-center rounded-md px-4 text-sm font-bold text-[#FFCA58] underline underline-offset-4 focus-within:outline-2 focus-within:outline-[#FFCA58] hover:bg-[#FFF1D6]/10">
                Upload a recording<input type="file" accept="audio/*" className="sr-only" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            </>
          )}
          {state !== "idle" && (
            <>
              <p role="status" className="font-display text-6xl font-extrabold tabular-nums">{clock(seconds)} <span className="block font-sans text-base font-normal text-[#FFF1D6]/80">{state === "recording" ? "listening" : "paused"}</span></p>
              <canvas ref={wave} width={900} height={140} aria-hidden className="h-24 w-full max-w-xl" />
              <div className="flex gap-3">
                {state === "recording" ? <Button className="!min-h-12 !px-6 !text-base" onClick={() => { rec.current?.pause(); setState("paused"); }}>Pause</Button> : <Button className="!min-h-12 !px-6 !text-base" onClick={() => { rec.current?.resume(); setState("recording"); }}>Resume</Button>}
                <Button tone="main" className="!min-h-12 !px-8 !text-base" onClick={() => rec.current?.stop()}>Stop</Button>
              </div>
            </>
          )}
          {take && (
            <>
              <p className="font-display text-2xl font-bold">Got it{take.seconds ? `, ${clock(take.seconds)}` : ""}.</p>
              <audio controls src={take.url} className="w-full max-w-xl" aria-label="Your recording" />
              <div className="w-full max-w-xs text-left"><Field label="Language you spoke"><Select value={language} disabled={Boolean(status)} options={LANGUAGES} onChange={setLanguage} /></Field></div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {status ? <><p role="status" className="text-sm">{status}</p><Button onClick={() => stop.current?.abort()}>Stop</Button></> : (
                  <><Button tone="main" className="!min-h-12 !px-6 !text-base" disabled={!live} onClick={() => void send()}>Write it down</Button><Button tone="danger" className="!min-h-12 !px-5" onClick={() => { setTake(null); setError(""); }}>Delete the recording</Button></>
                )}
              </div>
            </>
          )}
          {error && <p role="alert" className="max-w-md text-sm text-[#FF8B92]">{error}</p>}
          {!live && <p className="max-w-md text-sm text-[#FFCA58]">Writing down a recording needs live Sarvam access on the server. You can paste the story instead.</p>}
        </div>
        <div className={`${GLASS} space-y-5 p-4 sm:p-5`}>
          <div>
            <h2 className="font-display text-xl font-bold">Not sure how to begin?</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[#FFF1D6]/90 marker:text-[#FFCA58]"><li>Where are we, and what time is it?</li><li>Who is there? Things can talk too.</li><li>What does one of them want?</li><li>What goes wrong?</li></ul>
          </div>
          <div className="border-t border-[#FFF1D6]/12 pt-5"><Steps of={["Sarvam Dictate writes it down.", "You fix anything it got wrong.", "It becomes scenes, a cast and lines."]} /></div>
          <p className="text-xs leading-relaxed text-[#FFF1D6]/75">The recording goes to Sarvam Dictate, at ₹0.50 a minute, and only when you press Write it down. VOCALVERSE keeps no copy of it. For recordings over half a minute Sarvam stores the text, and this app asks it to delete that as soon as you have it.</p>
        </div>
      </div>
    </section>
  );
}
