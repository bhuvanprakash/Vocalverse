"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Play, Square } from "lucide-react";
import { SOLO } from "@/lib/audio/subjects";
import { BecomeSliders } from "./BecomeSlider";
import { LIVES, Turning } from "./playground/Turning";
import { Backdrop, GLASS } from "./studio/Room";
import { Button } from "./ui";
import { useBecoming } from "./useBecoming";

/** The front page's own try of it: pick a sound, drag a person into it. */
export function Turnstile() {
  const at = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  // The recordings are read only when somebody scrolls this far, so the show above opens as fast as before.
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) { seen.disconnect(); setNear(true); } }, { rootMargin: "0px 0px -20% 0px" });
    seen.observe(at.current!);
    return () => seen.disconnect();
  }, []);
  return <section ref={at} aria-label="Turn a voice into a sound" className="relative isolate min-h-[46rem] scroll-mt-0 overflow-hidden bg-[#15172B]">{near && <Try />}</section>;
}

function Try() {
  const b = useBecoming(), { subject: s, mode } = b, playing = mode === "scene";
  return (
    <>
      <Backdrop of={LIVES[s.id].place} />
      <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-40 bg-gradient-to-b from-[#15172B] to-transparent" />
      <div className="mx-auto max-w-6xl px-4 pb-20 pt-16 sm:px-8 lg:pt-20">
        <div className="flex flex-wrap items-end justify-between gap-x-8">
          <div className="max-w-lg pb-6 md:self-center">
            <h2 className="text-balance font-display text-4xl font-extrabold leading-[1.05] sm:text-6xl">Now drag a person into the {s.name.toLowerCase()}.</h2>
            <p className="mt-4 text-lg text-[#FFF1D6]/90">The whole sound is cut from one recorded voice. Nothing else is mixed in.</p>
          </div>
          <div aria-hidden className="mx-auto h-64 md:mx-0 md:h-96"><Turning id={s.id} value={b.become} ear={() => b.ears.current[s.id]} /></div>
        </div>
        <div className={`${GLASS} !bg-[#0E1020]/85 p-4 sm:p-6`}>
          <BecomeSliders id={s.id} value={b.become} disabled={!b.ready} onChange={(v) => b.move({ become: v })} />
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-4">
            <Button tone="main" className="!min-h-14 !rounded-full !px-7 !text-lg max-sm:w-full" disabled={!b.ready} onClick={() => (playing ? b.stop() : void b.start("scene"))}>{playing ? <Square className="h-5 w-5 fill-current" aria-hidden /> : <Play className="h-5 w-5 fill-current" aria-hidden />}{playing ? "Stop" : s.watch}</Button>
            <div role="group" aria-label="What they turn into" className="grid grid-cols-4 gap-2 max-sm:w-full sm:flex">
              {SOLO.map((k) => (
                <button key={k.id} type="button" aria-pressed={k.id === s.id} aria-label={k.name} title={k.name} onClick={() => b.choose(k.id)} className={`grid h-14 place-items-center rounded-lg px-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFCA58] sm:w-14 ${k.id === s.id ? "bg-[#FFCA58]" : "bg-[#2A2F57]/70 hover:bg-[#2A2F57]"}`}><img src={`/band/${k.id}.webp`} alt="" className="h-11 w-11 object-contain" /></button>
              ))}
            </div>
            <Link href="/playground#become" className="text-sm font-bold text-[#FFCA58] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-[#FFCA58] lg:ml-auto">Do it with your own voice</Link>
          </div>
          {b.error && <p role="alert" className="mt-3 text-sm text-[#FF8B92]">{b.error}</p>}
        </div>
      </div>
    </>
  );
}
