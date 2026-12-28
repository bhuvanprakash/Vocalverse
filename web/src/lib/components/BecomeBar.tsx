"use client";

import React, { useEffect, useRef } from "react";
import { Bell, Play, Square, X } from "lucide-react";
import { BecomeSliders, SUBJECT_ICON } from "@/lib/components/BecomeSlider";
import { Button } from "@/lib/components/ui";
import { useBecoming } from "@/lib/components/useBecoming";
import { YourVoice } from "@/lib/components/YourVoice";
import { controls } from "@/lib/audio/controls";
import { vocalEngine } from "@/lib/audio/engine";
import { subjectOf, SUBJECTS, type SubjectId } from "@/lib/audio/subjects";

/** Those who have somebody on this platform to play them. */
const HERE = SUBJECTS.filter((s) => s.actor && s.id !== "wind");

/** The reveal, wound back by hand: as a voice turns into the thing, its person goes back inside. */
export function BecomeBar({ onClose }: { onClose: () => void }) {
  const b = useBecoming(), { subject: s, mode, hand, ears, start } = b;
  const box = useRef<HTMLElement>(null);

  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    void start("scene", "train");
    return () => { controls.becoming = null; vocalEngine.borrow([]); };
    // Only once: pressing the button that opens this is what asked for the sound.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const each = (id: SubjectId) => hand.current.each?.[id] ?? 0;
    controls.becoming = { who: s.actor!, amount: () => (s.cast ? each("train") : hand.current.become), sky: s.cast && (() => ({ rain: each("rain"), thunder: each("thunder") })) };
    vocalEngine.borrow(mode ? Object.entries(ears.current).map(([id, analyser]) => ({ id: subjectOf(id as SubjectId).actor!, analyser })) : []);
  }, [s, mode, hand, ears]);

  const pick = (id: SubjectId) => { b.choose(id); void start("scene", id); };
  return (
    <section ref={box} tabIndex={-1} aria-label="Voice to sound" onKeyDown={(e) => { if (e.key === "Escape") onClose(); }} className="absolute inset-x-3 bottom-4 z-30 mx-auto max-w-3xl rounded-2xl border border-[#FFF1D6]/15 bg-[#15172B]/92 p-4 shadow-2xl outline-none sm:p-5">
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <h2 className="mr-auto w-full font-display text-lg font-bold leading-tight sm:w-auto sm:text-xl">{b.mine ? `This ${s.name.toLowerCase()} is you.` : s.title}</h2>
        {HERE.map((k) => { const Icon = SUBJECT_ICON[k.id]; return <Button key={k.id} aria-pressed={k.id === s.id} className={`!min-h-10 ${k.id === s.id ? "!bg-[#FFF1D6] !text-[#15172B]" : ""}`} onClick={() => pick(k.id)}><Icon className="h-4 w-4" aria-hidden />{k.name}</Button>; })}
      </div>
      <BecomeSliders id={s.id} value={b.become} each={b.each} disabled={!b.ready} onChange={(v, who) => { b.move({ become: v }, who); if (!mode) void start("free"); }} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button tone="main" className="!min-h-10" disabled={!b.ready} onClick={() => (mode ? b.stop() : void start("scene"))}>{mode ? <Square className="h-4 w-4 fill-current" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}{mode ? "Stop" : s.watch}</Button>
        {s.call && <Button className="!min-h-10" disabled={!mode} onClick={b.call}><Bell className="h-4 w-4" aria-hidden />{s.call}</Button>}
        <p className="hidden flex-1 text-xs text-[#FFF1D6]/75 md:block">No sound effects. {b.mine ? "It is all cut from your voice." : "It is all cut from Bulbul voices."}</p>
        <Button tone="quiet" className="!min-h-10 max-md:ml-auto" onClick={onClose}><X className="h-4 w-4" aria-hidden />Back to the show</Button>
      </div>
      {s.say && <div className="mt-3 border-t border-[#FFF1D6]/12 pt-3"><YourVoice subject={s} mine={b.mine} disabled={!b.ready} onQuiet={b.stop} onVoice={b.recast} /></div>}
      {b.error && <p role="alert" className="mt-2 text-sm text-[#FF8B92]">{b.error}</p>}
    </section>
  );
}
