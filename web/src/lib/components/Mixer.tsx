"use client";

import React from "react";
import { RotateCcw, SlidersHorizontal, Upload, X } from "lucide-react";
import show from "@content/platform-zero.json";
import { vocalEngine } from "@/lib/audio/engine";
import type { ActorId, ActorState } from "@/lib/types";
import { Fader, SoundStage, useMeters } from "./mix";
import { Button, Slider } from "./ui";

const NAMES = Object.fromEntries(show.actors.map((a) => [a.id, a.name])) as Record<ActorId, string>;
const COLORS: Record<ActorId, string> = { train: "#e07a5f", rain: "#6cc3e8", bell: "#FFCA58", pigeon: "#b9a7ff", steps: "#d8b18a", thunder: "#8fa0ff", clock: "#f2a65a", wind: "#9fe0d0", chai: "#54D6A5", announcer: "#FF8B92" };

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

export function Mixer(props: MixerProps) {
  return (
    <>
      <button
        type="button"
        onClick={props.onToggleOpen}
        className="inline-flex items-center gap-2 rounded-full border border-[#FFF1D6]/25 bg-[#15172B]/90 px-3.5 py-2 text-xs font-bold text-[#FFF1D6] hover:border-[#FFCA58] focus:outline-none focus:ring-2 focus:ring-[#FFCA58]"
        aria-expanded={props.open}
      >
        <SlidersHorizontal className="h-3.5 w-3.5 text-[#FFCA58]" aria-hidden="true" />
        <span>Mixer</span>
      </button>
      {props.open && <Desk {...props} />}
    </>
  );
}

function Desk({ actors, selectedActor, onToggleOpen, onSelect, onUpdate, onSolo, onMute, onReset, onLocalImport }: MixerProps) {
  const meters = useMeters<HTMLElement>();
  const soloed = actors.some((a) => a.solo);
  const off = (a: ActorState) => a.mute || (soloed && !a.solo);
  const take = async (id: ActorId, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    const loaded = file && (await vocalEngine.importLocalFile(id, file));
    if (loaded) onLocalImport(id, loaded.url, loaded.key);
  };
  return (
    <aside ref={meters} aria-label="Vocal ensemble mixer" className="fixed inset-x-0 bottom-0 z-40 flex max-h-[72vh] flex-col overflow-hidden rounded-t-2xl border border-[#FFCA58]/30 bg-[#15172B]/96 text-left shadow-2xl sm:inset-x-auto sm:bottom-24 sm:right-4 sm:top-16 sm:max-h-none sm:w-96 sm:rounded-xl">
      <div className="flex items-center justify-between px-4 pb-2 pt-3">
        <h2 className="font-display text-2xl font-extrabold">Mixer</h2>
        <div className="flex items-center gap-1">
          <Button tone="quiet" onClick={onReset}><RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />Reset</Button>
          <Button tone="quiet" className="px-2" onClick={onToggleOpen} aria-label="Close mixer"><X className="h-4 w-4" aria-hidden="true" /></Button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        <SoundStage
          spots={actors.map((a) => ({ id: a.id, name: NAMES[a.id], color: COLORS[a.id], off: off(a), x: (a.pan + 1) / 2, y: a.gain }))}
          selected={selectedActor} near="Loud" far="Quiet"
          onSelect={(id) => onSelect(id as ActorId)} onMove={(id, x, y) => onUpdate(id as ActorId, { pan: Math.round((x * 2 - 1) * 20) / 20, gain: Math.round(y * 100) / 100 })}
        />
        <ul className="mt-3">
          {actors.map((a) => {
            const on = selectedActor === a.id;
            return (
              <li key={a.id} className={`-mx-2 rounded-lg px-2 py-1.5 ${on ? "bg-[#FFF1D6]/8" : ""}`}>
                <div className="flex items-center gap-2">
                  <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ background: COLORS[a.id], opacity: off(a) ? 0.35 : 1 }} />
                  <button type="button" aria-expanded={on} onClick={() => onSelect(a.id)} className={`min-w-0 flex-1 truncate py-1 text-left text-sm font-bold hover:text-[#FFCA58] focus-visible:outline-2 focus-visible:outline-[#FFCA58] ${off(a) ? "text-[#FFF1D6]/50" : ""}`}>{NAMES[a.id]}</button>
                  <span className="text-xs tabular-nums text-[#FFF1D6]/70">{Math.round(a.gain * 100)}%</span>
                  <button type="button" onClick={() => onSolo(a.id)} aria-pressed={a.solo} aria-label={`Solo ${NAMES[a.id]}`} className={`h-7 w-7 rounded text-xs font-bold ${a.solo ? "bg-[#FFCA58] text-[#15172B]" : "bg-[#2A2F57] hover:bg-[#363c6e]"}`}>S</button>
                  <button type="button" onClick={() => onMute(a.id)} aria-pressed={a.mute} aria-label={`Mute ${NAMES[a.id]}`} className={`h-7 w-7 rounded text-xs font-bold ${a.mute ? "bg-[#E4414C]" : "bg-[#2A2F57] hover:bg-[#363c6e]"}`}>M</button>
                </div>
                <Fader id={a.id} name={NAMES[a.id]} value={a.gain} color={COLORS[a.id]} off={off(a)} onChange={(gain) => onUpdate(a.id, { gain })} />
                {on && (
                  <div className="space-y-2 pb-1 pt-1">
                    <p className="text-xs text-[#FFF1D6]/70">Plays the {a.id}: {a.personality}.</p>
                    <Slider label="Left to right" value={a.pan} min={-1} max={1} step={0.05} show={(v) => (Math.abs(v) < 0.03 ? "centre" : `${Math.round(Math.abs(v) * 100)}% ${v < 0 ? "left" : "right"}`)} onChange={(pan) => onUpdate(a.id, { pan })} />
                    <Slider label="Speed (pitch follows)" value={a.rate} min={0.5} max={2} step={0.02} show={(v) => `${v.toFixed(2)}×`} onChange={(rate) => onUpdate(a.id, { rate })} />
                    <Slider label="How often it repeats" value={a.density} min={0.2} max={2} step={0.05} show={(v) => `${v.toFixed(2)}×`} onChange={(density) => onUpdate(a.id, { density })} />
                    <div className="flex flex-wrap items-center gap-2">
                      <Button on={a.processed} onClick={() => onUpdate(a.id, { processed: !a.processed })}>{a.processed ? "Sound treatment on" : "Raw voice"}</Button>
                      <label className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs font-bold text-[#FFF1D6]/80 focus-within:outline-2 focus-within:outline-[#FFCA58] hover:bg-[#FFF1D6]/10">
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />Try your own voice
                        <input type="file" accept="audio/*" className="sr-only" onChange={(e) => void take(a.id, e)} />
                      </label>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}
