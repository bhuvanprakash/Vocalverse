"use client";

import { openMic } from "@/lib/audio/session";
import React, { useEffect, useRef, useState } from "react";
import { Mic, Square, UserRound } from "lucide-react";
import { decodeVoice } from "@/lib/audio/performance";
import type { Subject } from "@/lib/audio/perform";
import { Button } from "@/lib/components/ui";

const SECONDS = 6;

/** Records a few seconds and hands them over. The microphone opens on a press, closes by itself, and nothing leaves the page. */
export function YourVoice({ subject, mine, disabled, onQuiet, onVoice }: { subject: Subject; mine: boolean; disabled?: boolean; /** The room has to be quiet first. */ onQuiet: () => void; onVoice: (voice: Float32Array | null) => void }) {
  const [state, setState] = useState<"" | "asking" | "listening" | "making">("");
  const [error, setError] = useState("");
  const open = useRef<{ stream: MediaStream; rec: MediaRecorder; ctx: AudioContext; timer: ReturnType<typeof setTimeout>; raf: number } | null>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const alive = useRef(true);
  const last = useRef(subject.id);
  const close = () => {
    const o = open.current;
    if (!o) return;
    open.current = null;
    clearTimeout(o.timer);
    cancelAnimationFrame(o.raf);
    o.stream.getTracks().forEach((t) => t.stop());
    void o.ctx.close();
  };
  // Leaving, or picking another sound, closes the microphone and drops what it heard.
  useEffect(() => { alive.current = true; return () => { alive.current = false; close(); }; }, []);
  if (last.current !== subject.id) { last.current = subject.id; if (open.current) { open.current.rec.onstop = null; close(); } if (state) setState(""); if (error) setError(""); }
  if (!subject.say) return null;

  const listen = async () => {
    onQuiet();
    setError("");
    setState("asking");
    const who = subject.id;
    try {
      const stream = await openMic({ echoCancellation: false, autoGainControl: true, noiseSuppression: true });
      if (!alive.current || last.current !== who) return stream.getTracks().forEach((t) => t.stop());
      const rec = new MediaRecorder(stream), chunks: Blob[] = [], ctx = new AudioContext(), ear = ctx.createAnalyser(), data = new Uint8Array(1024);
      ear.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(ear);
      rec.ondataavailable = (e) => void (e.data.size && chunks.push(e.data));
      rec.onstop = async () => {
        close();
        if (!alive.current) return;
        setState("making");
        try {
          const voice = await decodeVoice(await new Blob(chunks, { type: rec.mimeType }).arrayBuffer());
          if (alive.current && last.current === who) onVoice(voice);
        } catch (e) {
          setError(e instanceof Error && /voice/.test(e.message) ? e.message : "That recording could not be read. Try once more.");
        }
        if (alive.current) setState("");
      };
      const began = performance.now();
      const draw = () => {
        if (!open.current) return;
        ear.getByteTimeDomainData(data);
        const loud = Math.min(1, data.reduce((m, x) => Math.max(m, Math.abs(x - 128)), 0) / 70);
        if (bar.current) { bar.current.style.width = `${Math.min(100, ((performance.now() - began) / (SECONDS * 1000)) * 100)}%`; bar.current.style.opacity = String(0.35 + 0.65 * loud); }
        open.current.raf = requestAnimationFrame(draw);
      };
      open.current = { stream, rec, ctx, raf: 0, timer: setTimeout(() => rec.state === "recording" && rec.stop(), SECONDS * 1000) };
      rec.start();
      setState("listening");
      draw();
    } catch {
      setState("");
      setError("The microphone is blocked or missing. Allow it in the browser and press again.");
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {state === "listening"
          ? <Button tone="main" className="!min-h-10" onClick={() => open.current?.rec.stop()}><Square className="h-4 w-4 fill-current" aria-hidden />Done</Button>
          : <Button className="!min-h-10" disabled={disabled || state !== ""} onClick={() => void listen()}><Mic className="h-4 w-4 text-[#FFCA58]" aria-hidden />{state === "asking" ? "Allow the microphone…" : state === "making" ? "Building it from your voice…" : mine ? "Record again" : "Use my voice"}</Button>}
        {mine && !state && <Button tone="quiet" className="!min-h-10" onClick={() => onVoice(null)}><UserRound className="h-4 w-4" aria-hidden />Give the part back</Button>}
        {!state && !error && <p className="text-xs text-[#FFF1D6]/75">{mine ? "This is made of your voice. It stays on this page." : `Say “${subject.say}” and become the ${subject.name.toLowerCase()}.`}</p>}
      </div>
      {state === "listening" && (
        <div role="status">
          <p className="font-display text-2xl font-extrabold leading-snug">Say it now: {subject.say}</p>
          <p className="text-xs text-[#FFF1D6]/75">Close to the microphone, and leave gaps. It stops after {SECONDS} seconds and never leaves this page.</p>
          <span className="mt-2 block h-2.5 overflow-hidden rounded-full bg-[#0E1020]" aria-hidden><span ref={bar} className="block h-full w-0 rounded-full bg-[#FFCA58]" /></span>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
    </div>
  );
}
