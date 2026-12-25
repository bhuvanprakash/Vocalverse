"use client";

import React from "react";
import { Volume2 } from "lucide-react";
import { wakeVoices } from "@/lib/audio/liveCast";
import { useShowStore } from "@/lib/store/show";

/** Browsers need a click before sound; this is that click on pages without the opening curtain. */
export function SoundButton() {
  const voices = useShowStore((s) => s.voices);
  if (voices === "ready") return null;
  return (
    <button
      type="button"
      disabled={voices === "loading"}
      onClick={() => void wakeVoices()}
      className="inline-flex items-center gap-1.5 rounded-full bg-[#54D6A5] px-3 py-2 text-xs font-black text-[#15172B] focus:outline-none focus:ring-2 focus:ring-[#FFCA58] disabled:opacity-60"
    >
      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
      {voices === "loading" ? "Waking the cast…" : voices === "silent" ? "Retry voices" : "Turn on voices"}
    </button>
  );
}
