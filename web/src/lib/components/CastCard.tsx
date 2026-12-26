"use client";

import React from "react";
import { X, Volume2, VolumeX, Sparkles } from "lucide-react";
import { Movable } from "@/lib/components/Movable";
import type { ActorState } from "@/lib/types";

interface CastCardProps {
  actor: ActorState | null;
  onClose: () => void;
  onSolo: () => void;
  onMute: () => void;
  onToggleProcessed: () => void;
  onRoleChange: (role: string) => void;
  onReveal: () => void;
}

export function CastCard({
  actor,
  onClose,
  onSolo,
  onMute,
  onToggleProcessed,
  onRoleChange,
  onReveal,
}: CastCardProps) {
  if (!actor) return null;

  return (
    <Movable id="cast" label="character card" minWidth={220} className="left-3 top-[350px] z-30 w-64 border-[#FFCA58]/35 bg-[#15172B]/92 text-[#FFF1D6] sm:left-4 md:left-[452px] md:top-16">
      <div className="px-4 pb-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="inline-block rounded bg-[#9B78FF]/25 px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-[#9B78FF]">
            {actor.source}
          </span>
          <h3 className="mt-1 text-lg font-black uppercase tracking-wide leading-tight">
            {actor.id}
          </h3>
          <p className="text-xs text-[#FFF1D6]/70">{actor.personality}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close cast card"
          className="rounded-lg p-1 text-[#FFF1D6]/60 hover:text-[#FFF1D6]"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={onSolo}
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-black ${
            actor.solo ? "bg-[#FFCA58] text-[#15172B]" : "bg-[#1F2342] text-[#FFF1D6]"
          }`}
        >
          <Volume2 className="w-3 h-3" aria-hidden="true" />
          {actor.solo ? "Soloing" : "Solo"}
        </button>
        <button
          type="button"
          onClick={onMute}
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-black ${
            actor.mute ? "bg-[#E4414C] text-[#FFF1D6]" : "bg-[#1F2342] text-[#FFF1D6]"
          }`}
        >
          <VolumeX className="w-3 h-3" aria-hidden="true" />
          {actor.mute ? "Muted" : "Mute"}
        </button>
        <button
          type="button"
          onClick={onToggleProcessed}
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-black ${
            actor.processed ? "bg-[#54D6A5] text-[#15172B]" : "bg-[#1F2342] text-[#FFF1D6]"
          }`}
        >
          <Sparkles className="w-3 h-3" aria-hidden="true" />
          {actor.processed ? "DSP" : "RAW"}
        </button>
      </div>

      <button type="button" onClick={onReveal} className="mt-3 min-h-9 w-full rounded-lg bg-[#FFCA58] px-2.5 text-xs font-black text-[#15172B]">
        Reveal the voice
      </button>

      <div className="mt-3 pt-3 border-t border-[#FFF1D6]/10">
        <div className="text-[10px] font-bold uppercase tracking-wider text-[#FFF1D6]/60 mb-1.5">
          Quick Role
        </div>
        <div className="flex flex-wrap gap-1">
          {["default", "cheerful", "leading actor", "stage fright", "shy"].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onRoleChange(r)}
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                actor.role === r ? "bg-[#FFCA58] text-[#15172B]" : "bg-[#1F2342] text-[#FFF1D6]/80 hover:text-[#FFF1D6]"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>
      </div>
    </Movable>
  );
}
