"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronDown, Headphones, Subtitles, Volume2, VolumeX } from "lucide-react";
import type { AppMode } from "@/lib/types";
import { SiteNav } from "./SiteNav";
import { Turnstile } from "./Turnstile";

/** What people come to do, in their words. Each opens the studio at that step. */
const DOORS = [
  { href: "/studio?start=document", name: "Upload a page", note: "A photo or a PDF becomes a play. Handwriting too.", by: "Read by Sarvam Document AI", place: "post-office", who: "pigeon" },
  { href: "/studio?start=voice", name: "Tell a story aloud", note: "Speak, and it is written down and given a cast.", by: "Written down by Sarvam Dictate", place: "village", who: "person-horse" },
  { href: "/studio?start=describe", name: "Describe a world", note: "A few lines become a set, a script and voices.", by: "Cast by Sarvam 105B, voiced by Bulbul", place: "ship", who: "person-sea" },
  { href: "/lab", name: "Test the voices", note: "Listen blind, measure Bulbul and write a report.", by: "60 recordings, every one listened to", place: "lab", who: "person-heart" },
];

const SECOND = "inline-flex min-h-14 items-center rounded-full border-2 border-[#FFF1D6]/40 bg-[#090A12]/50 px-6 text-base font-bold hover:border-[#FFCA58] hover:text-[#FFCA58] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFCA58]";

/** What the studio does with a finished scene. Every one of these is a control in the picture above it. */
const POWERS = [
  { name: "Change any line", note: "Rewrite it or pick another voice, and Bulbul says it again." },
  { name: "Direct in plain words", note: "Type \u201cmake it rain\u201d in English, Hindi or Hinglish." },
  { name: "Take it with you", note: "Export a video, the sound mix or the subtitles." },
];

interface PrologueProps {
  mode: AppMode;
  captionsEnabled: boolean;
  masterVolume: number;
  missingCount: number;
  onToggleCaptions: () => void;
  onVolumeChange: (vol: number) => void;
  onEnter: () => Promise<void>;
  onSkipToStage: () => void;
}

export function Prologue({
  mode,
  captionsEnabled,
  masterVolume,
  missingCount,
  onToggleCaptions,
  onVolumeChange,
  onEnter,
  onSkipToStage,
}: PrologueProps) {
  const [entering, setEntering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleEnter = async () => {
    if (entering) return;
    setEntering(true);
    setError(null);
    try {
      await onEnter();
    } catch {
      setError("Audio could not start. Retry or skip straight to the silent stage.");
      setEntering(false);
    }
  };

  const enter = (label: string) => (
    <button type="button" onClick={handleEnter} disabled={entering} className="inline-flex min-h-14 items-center gap-2.5 rounded-full bg-[#FFCA58] px-8 text-lg font-bold text-[#15172B] transition-colors hover:bg-[#ffd985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFF1D6] disabled:opacity-60">
      <Headphones className="h-5 w-5" aria-hidden />{entering ? "Waking the cast…" : label}
    </button>
  );
  const problem = error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>;

  return (
    // The stage is live behind the first screen. The rest of the page slides up over it.
    <div className="fixed inset-0 z-50 overflow-y-auto overflow-x-hidden text-[#FFF1D6]" role="dialog" aria-label="VOCALVERSE Platform Zero opening curtain">
      <div className="relative flex min-h-dvh flex-col justify-end bg-gradient-to-t from-[#090A12] from-35% via-[#090A12]/80 via-60% to-transparent lg:justify-center lg:bg-gradient-to-r lg:from-20% lg:via-[#090A12]/70 lg:via-42% lg:to-70%">
        <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#15172B] to-transparent" />
        <header className="absolute inset-x-0 top-0 flex items-center justify-between gap-3 px-4 py-4 sm:px-8 lg:px-[max(3rem,6vw)]">
          <p className="font-display text-xl font-extrabold text-[#FFCA58] [text-shadow:0_1px_8px_#090A12]">VOCALVERSE</p>
          <SiteNav current="experience" />
        </header>
        <div className="relative flex max-w-2xl flex-col items-start gap-5 px-5 pb-6 pt-[29vh] sm:px-12 lg:py-24 lg:pl-[max(3rem,6vw)] lg:pr-0">
          <h1 className="text-balance font-display text-5xl font-extrabold leading-[1] sm:text-7xl">Every sound here is an actor.</h1>
          <p className="max-w-xl text-lg font-bold leading-snug sm:text-2xl">Write a story. Sarvam voices it.<br />You get a 3D scene to play and share.</p>
          <p className="max-w-md leading-relaxed text-[#FFF1D6]/90">See one first: a station where the train, the rain and the clock are all somebody&rsquo;s voice, and the train goes on strike.</p>
          {mode === "rehearsal" && (
            <p className="max-w-md text-sm text-[#FFF1D6]/75">Silent rehearsal mode. {missingCount > 0 ? `${missingCount} approved vocal takes missing.` : "No approved clips loaded yet."} Captions, the reveal and the director still work.</p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            {enter("Enter Platform Zero")}
            <Link href="/studio" className={SECOND}>Make your own</Link>
            <button type="button" onClick={onSkipToStage} className="min-h-12 rounded-full px-4 text-sm font-bold text-[#FFF1D6]/90 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-[#FFCA58]">Skip to stage</button>
          </div>
          <p className="text-sm text-[#FFF1D6]/80">A one-minute show, best with headphones. Then you make your own.</p>
          {problem}
          <div className="flex flex-wrap items-center gap-5 text-sm text-[#FFF1D6]/80">
            <button type="button" onClick={onToggleCaptions} aria-pressed={captionsEnabled} className="-ml-1 inline-flex items-center gap-2 rounded px-1 py-1 hover:text-[#FFF1D6] focus-visible:outline-2 focus-visible:outline-[#FFCA58]">
              <Subtitles className="h-4 w-4 text-[#54D6A5]" aria-hidden />Captions {captionsEnabled ? "on" : "off"}
            </button>
            <label className="inline-flex items-center gap-2">
              {masterVolume > 0 ? <Volume2 className="h-4 w-4 text-[#FFCA58]" aria-hidden /> : <VolumeX className="h-4 w-4 text-[#FF8B92]" aria-hidden />}
              <input type="range" min={0} max={1} step={0.01} value={masterVolume} onChange={(e) => onVolumeChange(Number(e.target.value))} className="w-24 accent-[#FFCA58]" aria-label="Master volume" />
            </label>
          </div>
        </div>
        <button type="button" onClick={(e) => e.currentTarget.parentElement!.nextElementSibling!.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })} className="relative mb-4 inline-flex items-center gap-2 self-center rounded-full bg-[#0E1020]/80 px-4 py-2 text-sm font-bold hover:text-[#FFCA58] focus-visible:outline-2 focus-visible:outline-[#FFCA58] lg:absolute lg:bottom-4 lg:left-1/2 lg:mb-0 lg:-translate-x-1/2">
          <ChevronDown className="h-4 w-4 text-[#FFCA58]" aria-hidden />Turn a voice into a sound yourself
        </button>
      </div>

      <Turnstile />

      <section aria-label="What you get" className="bg-[#15172B]">
        <div className="mx-auto max-w-6xl px-4 pb-20 sm:px-8">
          <h2 className="text-balance font-display text-4xl font-extrabold leading-[1.05] sm:text-5xl">A whole scene, and every part is yours.</h2>
          <p className="mt-3 max-w-2xl text-[#FFF1D6]/90">Your story opens in the Studio with its cast, set, voices and camera already in place.</p>
          <Link href="/studio" aria-label="Open the Studio" className="mt-8 block overflow-hidden rounded-2xl ring-1 max-sm:aspect-[4/3] ring-[#FFF1D6]/20 shadow-[0_24px_60px_#0009] hover:ring-2 hover:ring-[#FFCA58] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFCA58]">
            <img src="/studio.webp" width={1800} height={1075} alt="The Studio: puppets performing on a station platform, with the cast on the left, scene settings on the right and a timeline of voices below" loading="lazy" className="h-auto w-full max-w-none max-sm:-ml-[28%] max-sm:w-[165%]" />
          </Link>
          <ul className="mt-8 grid gap-x-8 gap-y-5 sm:grid-cols-3">
            {POWERS.map((p) => <li key={p.name}><b className="font-display text-xl font-extrabold">{p.name}</b><p className="mt-1 text-[#FFF1D6]/85">{p.note}</p></li>)}
          </ul>
        </div>
      </section>

      <div className="bg-[#15172B]">
        <nav aria-label="Make your own" className="mx-auto max-w-6xl px-4 pb-20 sm:px-8">
          <h2 className="text-balance font-display text-4xl font-extrabold leading-[1.05] sm:text-5xl">Pick a way in.</h2>
          <p className="mt-3 max-w-xl text-[#FFF1D6]/90">Write or speak in any of eleven Indian languages, English included.</p>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {DOORS.map((d) => (
              <li key={d.href}>
                <Link href={d.href} className="group relative isolate flex h-60 flex-col justify-end overflow-hidden rounded-2xl p-5 ring-1 ring-[#FFF1D6]/12 hover:ring-2 hover:ring-[#FFCA58] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFCA58] sm:h-[25rem]">
                  <img src={`/sets/${d.place}.jpg`} alt="" loading="lazy" className="absolute inset-0 -z-20 h-full w-full object-cover brightness-75" />
                  <img src={`/band/${d.who}.webp`} alt="" loading="lazy" className="absolute bottom-[7.75rem] left-1/2 -z-10 h-24 w-auto max-w-none origin-bottom -translate-x-1/2 drop-shadow-[0_6px_8px_#0008] transition-transform duration-300 group-hover:scale-110 motion-reduce:transform-none max-sm:left-auto max-sm:right-5 max-sm:translate-x-0 sm:bottom-[9.5rem] sm:h-48" />
                  <span aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-3/5 bg-gradient-to-t from-[#0E1020] from-55% to-transparent" />
                  <b className="font-display text-2xl font-extrabold leading-tight group-hover:text-[#FFCA58]">{d.name}</b>
                  <span className="mt-1 text-sm text-[#FFF1D6]/90 lg:min-h-10">{d.note}</span>
                  <span className="mt-2 text-xs text-[#54D6A5] lg:min-h-8">{d.by}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <section aria-label="The show" className="relative isolate overflow-hidden bg-[#0E1020]">
        <img src="/sets/station.jpg" alt="" loading="lazy" className="absolute inset-0 -z-20 h-full w-full object-cover" />
        <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,#0E1020e6,#0E1020a6_50%,#15172B)]" />
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-x-10 px-4 pt-16 sm:px-8 md:flex-row md:items-end">
          <div className="space-y-5 md:pb-16">
            <h2 className="max-w-xl text-balance font-display text-4xl font-extrabold leading-[1.05] sm:text-5xl">The train is waiting. It is not happy.</h2>
            <div className="flex flex-wrap gap-3">{enter("Start the show")}<Link href="/studio" className={SECOND}>Make your own</Link></div>
            {problem}
            {mode !== "rehearsal" && missingCount > 0 && <p className="max-w-md text-sm text-[#FFF1D6]/80">The whole show is recorded. {missingCount} of the 10 performers you direct afterwards have no approved recording yet.</p>}
          </div>
          <img src="/band/train.webp" alt="" loading="lazy" className="h-56 w-auto max-w-none self-end drop-shadow-[0_8px_12px_#0008] md:h-80" />
        </div>
      </section>
    </div>
  );
}
