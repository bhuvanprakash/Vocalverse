"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { Headphones, Subtitles, Volume2, VolumeX, ArrowRight } from "lucide-react";
import type { AppMode } from "@/lib/types";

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
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#090A12] text-[#FFF1D6] px-6 text-center"
      role="dialog"
      aria-label="VOCALVERSE Platform Zero opening curtain"
    >
      <motion.div
        initial={{ opacity: 0.95, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="max-w-xl flex flex-col items-center gap-6"
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-[#FFCA58]/30 bg-[#15172B] px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#FFCA58]">
          <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Platform Zero · Episode 01</span>
        </div>

        <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.08] text-[#FFF1D6]">
          Put on your headphones.
        </h1>

        <p className="text-base sm:text-lg text-[#FFF1D6]/75 max-w-md leading-relaxed">
          Everything you&apos;re about to hear is a voice.
        </p>

        {mode === "rehearsal" && (
          <div className="rounded-xl border border-[#9B78FF]/40 bg-[#15172B]/90 px-4 py-2.5 text-xs text-[#FFF1D6]/85 max-w-md">
            <span className="font-bold text-[#FFCA58] uppercase tracking-wider">Silent rehearsal mode</span> —{" "}
            {missingCount > 0 ? `${missingCount} approved vocal takes missing.` : "No approved clips loaded yet."}{" "}
            Timed captions, 3D cast reveal, mixer, and director controls are fully interactive.
          </div>
        )}
        {mode === "approved" && missingCount > 0 && (
          <p className="max-w-md text-sm text-[#FFF1D6]/75">{missingCount} of 10 performers have no approved recording yet. They need live voices. Captions always run.</p>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={handleEnter}
            disabled={entering}
            className="group inline-flex items-center gap-2.5 rounded-full bg-[#E4414C] hover:bg-[#f04f5a] disabled:opacity-60 px-8 py-3.5 text-sm font-black uppercase tracking-[0.18em] text-[#FFF1D6] shadow-[0_0_32px_rgba(228,65,76,0.45)] focus:outline-none focus:ring-2 focus:ring-[#FFCA58] transition"
          >
            <span>{entering ? "Waking the cast…" : "Enter Platform Zero"}</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onSkipToStage}
            className="rounded-full border border-[#FFF1D6]/25 hover:border-[#FFCA58]/60 px-5 py-3.5 text-xs font-semibold uppercase tracking-widest text-[#FFF1D6]/80 hover:text-[#FFF1D6] focus:outline-none focus:ring-2 focus:ring-[#FFCA58] transition"
          >
            Skip to stage
          </button>
        </div>

        <p className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm">
          <Link href="/studio" className="py-2 font-bold text-[#FFCA58] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-[#FFCA58]">Create my own world</Link>
          <Link href="/lab" className="py-2 font-bold text-[#FFCA58] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-[#FFCA58]">Explore the voice lab</Link>
        </p>

        {error && (
          <div role="alert" className="text-xs text-[#E4414C] font-medium">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-6 pt-6 text-xs text-[#FFF1D6]/70">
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
      </motion.div>
    </div>
  );
}
