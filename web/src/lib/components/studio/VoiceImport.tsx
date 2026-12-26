"use client";

import React, { useEffect, useRef, useState } from "react";
import { Button, clock, Field, LANGUAGE_OPTIONS, Select } from "@/lib/components/ui";
import { toParagraphs, type DictationState, type Source } from "@/lib/project/source";
import { ask, wait } from "./DocumentImport";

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

  const release = () => rec.current?.stream.getTracks().forEach((t) => t.stop());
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

  const start = async () => {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [], r = new MediaRecorder(stream);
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
      setState("recording");
    } catch {
      setError("The microphone is blocked or missing. Allow it in the browser, upload a recording, or go back and paste the story.");
    }
  };
  const anchor = useRef<HTMLElement | null>(null);
  const choose = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 25_000_000) return setError("That recording is over 25 MB. MP3 or M4A is much smaller.");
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
      if ("job" in first) void fetch(`/api/import/dictate?job=${first.job}`, { method: "DELETE" }).catch(() => {});
      if (!now.text) throw new Error("No speech was heard in that recording.");
      onSource({ from: "voice", paragraphs: toParagraphs(now.text) }, { transcript: now.transcript, corrections: now.corrections, raw: now.raw });
    } catch (err) {
      setError(signal.aborted ? "Stopped. Your recording is still here." : err instanceof Error ? err.message : "That recording could not be read.");
    } finally {
      setStatus("");
    }
  };

  return (
    <section ref={anchor} aria-label="Tell your story" className="space-y-5">
      <div>
        <h2 className="font-display text-xl font-bold">Tell it as you would to a friend</h2>
        <p className="mt-1 max-w-xl text-sm text-[#FFF1D6]/75">Say who speaks and where it happens. The microphone is on only between Record and Stop, for ten minutes at most.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {state === "idle" && !take && <Button tone="main" className="min-h-11" onClick={() => void start()}>Record</Button>}
        {state === "recording" && <Button className="min-h-11" onClick={() => { rec.current?.pause(); setState("paused"); }}>Pause</Button>}
        {state === "paused" && <Button className="min-h-11" onClick={() => { rec.current?.resume(); setState("recording"); }}>Resume</Button>}
        {state !== "idle" && <Button tone="main" className="min-h-11" onClick={() => rec.current?.stop()}>Stop</Button>}
        {state !== "idle" && <p role="status" className="font-display text-xl font-bold tabular-nums">{clock(seconds)} <span className="font-sans text-sm font-normal text-[#FFF1D6]/75">{state === "recording" ? "listening" : "paused"}</span></p>}
        {state === "idle" && !take && (
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-md bg-[#2A2F57] px-3 text-xs font-bold focus-within:outline-2 focus-within:outline-[#FFCA58]">
            Upload a recording<input type="file" accept="audio/*" className="sr-only" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
        )}
      </div>
      {take && (
        <div className="space-y-4">
          <audio controls src={take.url} className="w-full max-w-xl" aria-label="Your recording" />
          <div className="max-w-xs"><Field label="Language you spoke"><Select value={language} disabled={Boolean(status)} options={LANGUAGES} onChange={setLanguage} /></Field></div>
          <div className="flex flex-wrap items-center gap-3">
            {status ? <><p role="status" className="text-sm">{status}</p><Button onClick={() => stop.current?.abort()}>Stop</Button></> : (
              <><Button tone="main" disabled={!live} onClick={() => void send()}>Write it down</Button><Button tone="danger" onClick={() => { setTake(null); setError(""); }}>Delete the recording</Button></>
            )}
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
      {!status && state === "idle" && <Button onClick={onBack}>Back</Button>}
      {!live && <p className="text-sm text-[#FFCA58]">Writing down a recording needs live Sarvam access on the server. You can paste the story instead.</p>}
      <p className="max-w-2xl text-xs text-[#FFF1D6]/65">The recording goes to Sarvam Dictate, at ₹0.50 a minute, and only when you press Write it down. VOCALVERSE keeps no copy of it. For recordings over half a minute Sarvam stores the text, and this app asks it to delete that as soon as you have it.</p>
    </section>
  );
}
