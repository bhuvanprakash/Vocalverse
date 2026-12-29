"use client";

import React, { useState } from "react";
import { Clapperboard, Undo2, Download, Mic, MicOff, Send } from "lucide-react";
import { encodeShare } from "@/lib/director/share";
import { Movable } from "@/lib/components/Movable";
import { useMic } from "@/lib/components/useMic";
import { PRESETS } from "@/lib/director/presets";
import { requestDirection } from "@/lib/director/request";
import { buildSceneRecipe, downloadJson, recordMixClip } from "@/lib/audio/export";
import { vocalEngine } from "@/lib/audio/engine";
import type { SceneState } from "@/lib/director/scene";
import type { ActorState, DirectorPatch, Genre, LightingTheme } from "@/lib/types";

/** One of each kind of thing that can be said, for somebody who has never been here. */
const IDEAS = ["Add 10 butterflies", "Put a tiger on the train", "Make it snow", "Take us to the moon", "Add a dragon", "Make it morning", "Paint the train blue", "Take us underwater", "Add a flying elephant", "Back to the station"];

interface DirectorProps {
  genre: Genre;
  lighting: LightingTheme;
  mode: string;
  revision: number;
  actors: ActorState[];
  scene: SceneState;
  canUndo: boolean;
  statusMessage: string | null;
  onApplyPatch: (patch: DirectorPatch) => void;
  onUndo: () => void;
  onStudio: () => void;
  saving: boolean;
  onStatus: (msg: string) => void;
}

export function Director({
  genre,
  lighting,
  mode,
  revision,
  actors,
  scene,
  canUndo,
  statusMessage,
  onApplyPatch,
  onUndo,
  onStatus,
  onStudio,
  saving,
}: DirectorProps) {
  const [command, setCommand] = useState("");
  const [busy, setBusy] = useState(false);

  const submitCommand = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    try {
      onApplyPatch(await requestDirection(trimmed, revision, genre, actors, scene));
      setCommand("");
    } finally {
      setBusy(false);
    }
  };

  const mic = useMic((t) => { setCommand(t); onStatus(`Heard: "${t}". Edit it or send it.`); }, onStatus);
  const recording = mic.state === "listening";

  const copyLink = async () => {
    const a = actors.map(({ id, role, gain, pan, rate, density, mute, solo, processed }) => ({ id, role, gain, pan, rate, density, mute, solo, processed }));
    const changed = scene.guests.length || scene.weather.length || scene.place || scene.sky || scene.paint;
    const url = `${window.location.origin}/?w=${encodeShare({ b: "", g: genre, l: lighting, a, ...(changed && { s: scene }) })}`;
    await navigator.clipboard.writeText(url).then(() => onStatus("Link copied. It opens this exact scene."), () => onStatus(url));
  };

  const handleExport = async () => {
    const recipe = { ...buildSceneRecipe(genre, lighting, mode, actors), scene };
    downloadJson(`platform-zero-${genre}.json`, recipe);
    if (vocalEngine.hasRealAudioLoaded) {
      onStatus("Recording 15s mixdown...");
      const blob = await recordMixClip(vocalEngine.getRecordingStream(), 15_000);
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `platform-zero-${genre}.webm`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        onStatus("Downloaded scene recipe JSON and audio mixdown.");
        return;
      }
    }
    onStatus("Downloaded scene recipe JSON (audio export activates when approved clips are loaded).");
  };

  return (
    <Movable id="director" label="Director panel" minWidth={280} className="left-3 right-3 top-28 z-20 border-[#FFF1D6]/15 bg-[#15172B]/85 sm:left-4 sm:right-auto sm:top-16 sm:w-[420px]">
      <div className="px-2.5 pb-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 font-display text-base font-bold text-[#FFCA58]">
            <Clapperboard className="hidden sm:block w-3.5 h-3.5" aria-hidden="true" />
            <span>Your turn, Director.</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              className="inline-flex items-center gap-1 rounded-lg bg-[#2A2F57] disabled:opacity-40 min-h-7 px-2 py-1 text-xs font-bold text-[#FFF1D6] hover:bg-[#363C6E]"
            >
              <Undo2 className="w-3 h-3" aria-hidden="true" />
              Undo
            </button>
            <button
              type="button"
              onClick={() => void copyLink()}
              className="whitespace-nowrap rounded-lg bg-[#2A2F57] min-h-7 px-2 py-1 text-xs font-bold text-[#FFF1D6] hover:bg-[#363C6E]"
            >
              Copy link
            </button>
            <button
              type="button"
              onClick={() => void handleExport()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#2A2F57] min-h-7 px-2 py-1 text-xs font-bold text-[#54D6A5] hover:bg-[#363C6E]"
            >
              <Download className="w-3 h-3" aria-hidden="true" />
              Export
            </button>
          </div>
        </div>

        {/* Six instant genre presets */}
        <div className="flex flex-wrap gap-1.5 mb-2">
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              title={preset.tagline}
              aria-pressed={genre === preset.genre}
              onClick={() =>
                onApplyPatch({
                  revision: revision + 1,
                  genre: preset.genre,
                  lighting: preset.lighting,
                  summary: `${preset.label}: ${preset.tagline}`,
                  changes: preset.changes,
                  origin: "local-preset",
                })
              }
              className={`min-h-7 rounded-full px-2.5 py-1 text-[11px] font-bold transition focus:outline-none focus:ring-2 focus:ring-[#FFCA58] ${
                genre === preset.genre
                  ? "bg-[#E4414C] text-[#FFF1D6]"
                  : "bg-[#2A2F57] text-[#FFF1D6]/80 hover:text-[#FFF1D6]"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Free-text & optional Saaras push-to-talk command */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitCommand(command);
          }}
          className="flex items-center gap-1.5"
        >
          <input
            type="text"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            maxLength={800}
            aria-label="Tell the stage what to do"
            placeholder="Add anything, or say where, when and how"
            className="flex-1 min-w-0 rounded-xl border border-[#FFF1D6]/15 bg-[#0E1020] px-3 py-1.5 text-xs text-[#FFF1D6] placeholder:text-[#FFF1D6]/60 focus:border-[#FFCA58] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => mic.toggle()}
            aria-label={recording ? "Stop microphone" : "Push to talk via Saaras"}
            className={`rounded-xl p-2 ${recording ? "bg-[#E4414C] text-[#FFF1D6]" : "bg-[#2A2F57] text-[#FFF1D6]/80 hover:text-[#FFF1D6]"}`}
          >
            {recording ? <MicOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Mic className="w-3.5 h-3.5" aria-hidden="true" />}
          </button>
          <button
            type="submit"
            disabled={busy || !command.trim()}
            aria-label="Send direction"
            className="rounded-xl bg-[#FFCA58] hover:bg-[#ffd985] disabled:opacity-40 p-2 text-[#15172B]"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </form>

        <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]" aria-label="Things to try">
          {IDEAS.map((idea) => (
            <button
              key={idea}
              type="button"
              disabled={busy}
              onClick={() => void submitCommand(idea)}
              className="shrink-0 rounded-full border border-[#FFCA58]/35 px-2.5 py-1 text-[11px] font-semibold text-[#FFF1D6] hover:border-[#FFCA58] hover:bg-[#FFCA58]/10 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[#FFCA58]"
            >
              {idea}
            </button>
          ))}
        </div>

        <div className="mt-2 flex items-center justify-between gap-3">
          <p role="status" className="text-xs text-[#54D6A5] leading-snug">{busy ? "Sarvam 105B is working on it. Something new takes a few seconds." : statusMessage}</p>
          <button
            type="button"
            disabled={saving}
            onClick={onStudio}
            className="whitespace-nowrap rounded-md bg-[#54D6A5] px-3 py-1.5 text-xs font-bold text-[#15172B] disabled:opacity-50"
          >
            {saving ? "Saving…" : "Edit in Studio"}
          </button>
        </div>
      </div>
    </Movable>
  );
}
