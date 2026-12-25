"use client";

import React from "react";
import { RotateCcw, SlidersHorizontal, Upload, X } from "lucide-react";
import show from "@content/platform-zero.json";
import { vocalEngine } from "@/lib/audio/engine";
import type { ActorId, ActorState } from "@/lib/types";

const NAMES = Object.fromEntries(show.actors.map((a) => [a.id, a.name])) as Record<ActorId, string>;

interface MixerProps {
  open: boolean;
  actors: ActorState[];
  selectedActor: ActorId | null;
  onToggleOpen: () => void;
  onSelect: (id: ActorId) => void;
  onUpdate: (id: ActorId, partial: Partial<ActorState>) => void;
  onSolo: (id: ActorId) => void;
  onMute: (id: ActorId) => void;
  onReset: () => void;
  onLocalImport: (id: ActorId, url: string, key: string) => void;
}

export function Mixer({
  open,
  actors,
  selectedActor,
  onToggleOpen,
  onSelect,
  onUpdate,
  onSolo,
  onMute,
  onReset,
  onLocalImport,
}: MixerProps) {
  const handleFile = async (id: ActorId, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const loaded = await vocalEngine.importLocalFile(id, file);
    if (loaded) {
      onLocalImport(id, loaded.url, loaded.key);
    }
    e.target.value = "";
  };

  return (
    <>
      <button
        type="button"
        onClick={onToggleOpen}
        className="inline-flex items-center gap-2 rounded-full border border-[#FFF1D6]/25 bg-[#15172B]/90 hover:border-[#FFCA58] px-3.5 py-2 text-xs font-bold text-[#FFF1D6] focus:outline-none focus:ring-2 focus:ring-[#FFCA58]"
        aria-expanded={open}
      >
        <SlidersHorizontal className="w-3.5 h-3.5 text-[#FFCA58]" aria-hidden="true" />
        <span>Mixer</span>
      </button>

      {open && (
        <aside
          aria-label="Vocal ensemble mixer"
          className="fixed inset-x-0 bottom-0 sm:inset-x-auto sm:right-4 sm:top-16 sm:bottom-24 z-40 sm:w-88 max-h-[68vh] sm:max-h-none flex flex-col rounded-t-3xl sm:rounded-2xl border border-[#FFCA58]/30 bg-[#15172B]/95 backdrop-blur-md shadow-2xl overflow-hidden"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#FFF1D6]/10">
            <div>
              <h2 className="text-xs font-black uppercase tracking-[0.18em] text-[#FFCA58]">
                Cast Mixer
              </h2>
              <p className="text-[10px] text-[#FFF1D6]/60">
                Rate couples playback speed and audible pitch.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center gap-1 rounded-lg border border-[#FFF1D6]/20 hover:border-[#54D6A5] px-2 py-1 text-[10px] font-bold text-[#FFF1D6]"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                Reset
              </button>
              <button
                type="button"
                onClick={onToggleOpen}
                aria-label="Close mixer"
                className="rounded-lg p-1 text-[#FFF1D6]/70 hover:text-[#FFF1D6]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#FFF1D6]/10 p-2 space-y-1.5">
            {actors.map((a) => {
              const isSel = selectedActor === a.id;
              return (
                <div
                  key={a.id}
                  onClick={() => onSelect(a.id)}
                  className={`rounded-xl p-2.5 transition cursor-pointer ${
                    isSel ? "bg-[#9B78FF]/20 border border-[#9B78FF]/50" : "bg-[#1C1F38]/70 border border-transparent hover:border-[#FFF1D6]/15"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-black uppercase tracking-wider text-[#FFF1D6]">
                          {NAMES[a.id]}
                        </span>
                        <span className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase bg-[#15172B] text-[#FFCA58]">
                          {a.role}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#FFF1D6]/55 truncate">
                        {a.id}, {a.personality}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => onSolo(a.id)}
                        aria-pressed={a.solo}
                        aria-label={`Solo ${NAMES[a.id]}`}
                        className={`rounded px-2 py-1 text-[10px] font-black ${
                          a.solo ? "bg-[#FFCA58] text-[#15172B]" : "bg-[#15172B] text-[#FFF1D6]/75 hover:text-[#FFF1D6]"
                        }`}
                      >
                        S
                      </button>
                      <button
                        type="button"
                        onClick={() => onMute(a.id)}
                        aria-pressed={a.mute}
                        aria-label={`Mute ${NAMES[a.id]}`}
                        className={`rounded px-2 py-1 text-[10px] font-black ${
                          a.mute ? "bg-[#E4414C] text-[#FFF1D6]" : "bg-[#15172B] text-[#FFF1D6]/75 hover:text-[#FFF1D6]"
                        }`}
                      >
                        M
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdate(a.id, { processed: !a.processed })}
                        aria-pressed={a.processed}
                        title="Toggle DSP filter processing vs raw voice"
                        className={`rounded px-1.5 py-1 text-[9px] font-bold uppercase ${
                          a.processed ? "bg-[#54D6A5] text-[#15172B]" : "bg-[#15172B] text-[#FFF1D6]/65"
                        }`}
                      >
                        {a.processed ? "DSP" : "RAW"}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px] text-[#FFF1D6]/75" onClick={(e) => e.stopPropagation()}>
                    <label className="flex flex-col gap-0.5">
                      <span className="flex justify-between">
                        <span>Vol</span>
                        <span className="font-mono">{Math.round(a.gain * 100)}%</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={a.gain}
                        onChange={(e) => onUpdate(a.id, { gain: Number(e.target.value) })}
                        className="accent-[#FFCA58]"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="flex justify-between">
                        <span>Pan</span>
                        <span className="font-mono">{a.pan.toFixed(2)}</span>
                      </span>
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.05}
                        value={a.pan}
                        onChange={(e) => onUpdate(a.id, { pan: Number(e.target.value) })}
                        className="accent-[#54D6A5]"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="flex justify-between">
                        <span>Rate/Pitch</span>
                        <span className="font-mono">{a.rate.toFixed(2)}×</span>
                      </span>
                      <input
                        type="range"
                        min={0.5}
                        max={2}
                        step={0.02}
                        value={a.rate}
                        onChange={(e) => onUpdate(a.id, { rate: Number(e.target.value) })}
                        className="accent-[#9B78FF]"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="flex justify-between">
                        <span>Density</span>
                        <span className="font-mono">{a.density.toFixed(2)}</span>
                      </span>
                      <input
                        type="range"
                        min={0.2}
                        max={2}
                        step={0.05}
                        value={a.density}
                        onChange={(e) => onUpdate(a.id, { density: Number(e.target.value) })}
                        className="accent-[#E4414C]"
                      />
                    </label>
                  </div>

                  <div className="mt-2 flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
                    <label className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[9px] font-semibold text-[#FFF1D6]/70 hover:text-[#FFCA58] cursor-pointer">
                      <Upload className="w-3 h-3" aria-hidden="true" />
                      <span>Import local test voice</span>
                      <input
                        type="file"
                        accept="audio/*"
                        className="sr-only"
                        onChange={(e) => void handleFile(a.id, e)}
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
      )}
    </>
  );
}
