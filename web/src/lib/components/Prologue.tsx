"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Headphones, Subtitles, Volume2, VolumeX } from "lucide-react";
import type { AppMode } from "@/lib/types";

/** What people come to do, in their words. Each opens the studio at that step. */
const DOORS = [
  { href: "/studio?start=document", name: "Upload a page", note: "a photo or PDF, handwriting too, becomes a play" },
  { href: "/studio?start=voice", name: "Tell a story aloud", note: "speak, and it is written down and cast" },
  { href: "/studio?start=describe", name: "Describe a world", note: "a few lines become a set, a script and voices" },
  { href: "/lab", name: "Test the voices", note: "measure Bulbul, listen blind, report what you find" },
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end overflow-y-auto bg-gradient-to-t from-[#090A12] from-55% via-[#090A12]/85 via-70% to-transparent text-[#FFF1D6] lg:items-center lg:bg-gradient-to-r lg:from-[#090A12] lg:from-25% lg:via-[#090A12]/75 lg:via-45% lg:to-70%"
      role="dialog"
      aria-label="VOCALVERSE Platform Zero opening curtain"
    >
      <div className="flex w-full max-w-xl flex-col items-start gap-5 px-6 pb-8 pt-[34vh] sm:px-12 lg:py-10 lg:pl-[max(3rem,6vw)] lg:pr-0">
        <p className="font-display text-xl font-bold text-[#FFCA58]">VOCALVERSE</p>
        <h1 className="font-display text-4xl font-bold leading-[1.05] sm:text-6xl">Every sound here is an actor.</h1>
        <p className="max-w-md text-base leading-relaxed text-[#FFF1D6]/80 sm:text-lg">
          Bring a story in any of eleven Indian languages, English included. Sarvam casts it, voices it, and gives you a stage to direct.
        </p>

        {mode === "rehearsal" && (
          <p className="max-w-md text-sm text-[#FFF1D6]/75">
            Silent rehearsal mode. {missingCount > 0 ? `${missingCount} approved vocal takes missing.` : "No approved clips loaded yet."} Captions, the reveal and the director still work.
          </p>
        )}
        {mode === "approved" && missingCount > 0 && (
          <p className="max-w-md text-sm text-[#FFF1D6]/75">The whole show is recorded. {missingCount} of the 10 performers you direct afterwards have no approved recording yet.</p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleEnter}
            disabled={entering}
            className="inline-flex min-h-12 items-center gap-2.5 rounded-full bg-[#E4414C] px-7 text-base font-bold text-white transition-colors hover:bg-[#cf3540] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFCA58] disabled:opacity-60"
          >
            <Headphones className="h-5 w-5" aria-hidden="true" />
            {entering ? "Waking the cast…" : "Enter Platform Zero"}
          </button>
          <button
            type="button"
            onClick={onSkipToStage}
            className="min-h-12 rounded-full border border-[#FFF1D6]/35 px-5 text-sm font-semibold text-[#FFF1D6]/90 hover:border-[#FFCA58] focus-visible:outline-2 focus-visible:outline-[#FFCA58]"
          >
            Skip to stage
          </button>
        </div>
        <p className="text-sm text-[#FFF1D6]/70">A one-minute show, best with headphones. Then you direct it.</p>

        <nav aria-label="Make your own" className="w-full max-w-md border-t border-[#FFF1D6]/20 pt-4">
          <p className="mb-1 text-sm font-bold">Or make your own</p>
          <ul>
            {DOORS.map((d) => (
              <li key={d.href}>
                <Link href={d.href} className="flex flex-wrap items-baseline gap-x-2 rounded py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-[#FFCA58] [&:hover>b]:underline">
                  <b className="text-[#FFCA58] underline-offset-4">{d.name}</b> <span className="text-[#FFF1D6]/75">{d.note}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {error && (
          <div role="alert" className="text-xs text-[#E4414C] font-medium">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-6 text-sm text-[#FFF1D6]/75">
          <button
            type="button"
            onClick={onToggleCaptions}
            className="inline-flex items-center gap-2 hover:text-[#FFF1D6] focus:outline-none focus:ring-2 focus:ring-[#FFCA58] rounded px-2 py-1"
            aria-pressed={captionsEnabled}
          >
            <Subtitles className="w-4 h-4 text-[#54D6A5]" aria-hidden="true" />
            <span>Captions: {captionsEnabled ? "ON" : "OFF"}</span>
          </button>

          <label className="inline-flex items-center gap-2">
            {masterVolume > 0 ? (
              <Volume2 className="w-4 h-4 text-[#FFCA58]" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#E4414C]" aria-hidden="true" />
            )}
            <span className="sr-only">Master volume</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={masterVolume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              className="w-24 accent-[#FFCA58]"
              aria-label="Master volume"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
