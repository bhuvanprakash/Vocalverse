"use client";

import React, { useState } from "react";
import { Clapperboard, Undo2, Download, Mic, MicOff, Send } from "lucide-react";
import { encodeShare } from "@/lib/director/share";
import { useMic } from "@/lib/components/useMic";
import { PRESETS } from "@/lib/director/presets";
import { requestDirection } from "@/lib/director/request";
import { buildSceneRecipe, downloadJson, recordMixClip } from "@/lib/audio/export";
import { vocalEngine } from "@/lib/audio/engine";
import type { ActorState, DirectorPatch, Genre, LightingTheme } from "@/lib/types";

interface DirectorProps {
  genre: Genre;
  lighting: LightingTheme;
  mode: string;
  revision: number;
  actors: ActorState[];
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
      onApplyPatch(await requestDirection(trimmed, revision, genre, actors));
    } finally {
      setBusy(false);
      setCommand("");
    }
  };

  const mic = useMic((t) => { setCommand(t); onStatus(`Heard: "${t}". Edit it or send it.`); }, onStatus);
  const recording = mic.state === "listening";

  const copyLink = async () => {
    const a = actors.map(({ id, role, gain, pan, rate, density, mute, solo, processed }) => ({ id, role, gain, pan, rate, density, mute, solo, processed }));
    const url = `${window.location.origin}/?w=${encodeShare({ b: "", g: genre, l: lighting, a })}`;
    await navigator.clipboard.writeText(url).then(() => onStatus("Link copied. It opens this exact mix."), () => onStatus(url));
  };

  const handleExport = async () => {
    const recipe = buildSceneRecipe(genre, lighting, mode, actors);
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
    <div className="pointer-events-auto absolute left-3 right-3 sm:left-4 sm:right-auto top-16 z-20 sm:w-[420px] flex flex-col gap-2">
      <div className="rounded-2xl border border-[#FFF1D6]/15 bg-[#15172B]/85 backdrop-blur-md p-2.5 shadow-xl">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#FFCA58]">
            <Clapperboard className="hidden sm:block w-3.5 h-3.5" aria-hidden="true" />
            <span>Your turn, Director.</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              className="inline-flex items-center gap-1 rounded-lg bg-[#1F2342] disabled:opacity-40 px-2 py-1 text-[10px] font-bold text-[#FFF1D6] hover:bg-[#2C315A]"
            >
              <Undo2 className="w-3 h-3" aria-hidden="true" />
              Undo
            </button>
            <button
              type="button"
              onClick={() => void copyLink()}
              className="whitespace-nowrap rounded-lg bg-[#1F2342] px-2 py-1 text-[10px] font-bold text-[#FFF1D6] hover:bg-[#2C315A]"
            >
              Copy link
            </button>
            <button
              type="button"
              onClick={() => void handleExport()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#1F2342] px-2 py-1 text-[10px] font-bold text-[#54D6A5] hover:bg-[#2C315A]"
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
              className={`rounded-full px-2.5 py-1 text-[10px] font-bold transition focus:outline-none focus:ring-2 focus:ring-[#FFCA58] ${
                genre === preset.genre
                  ? "bg-[#E4414C] text-[#FFF1D6]"
                  : "bg-[#1F2342] text-[#FFF1D6]/80 hover:text-[#FFF1D6]"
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
            placeholder='Try: "Make it horror but keep the train cheerful"'
            className="flex-1 min-w-0 rounded-xl border border-[#FFF1D6]/15 bg-[#0E1020] px-3 py-1.5 text-xs text-[#FFF1D6] placeholder:text-[#FFF1D6]/35 focus:border-[#FFCA58] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => mic.toggle()}
            aria-label={recording ? "Stop microphone" : "Push to talk via Saaras"}
            className={`rounded-xl p-2 ${recording ? "bg-[#E4414C] text-[#FFF1D6]" : "bg-[#1F2342] text-[#FFF1D6]/80 hover:text-[#FFF1D6]"}`}
          >
            {recording ? <MicOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Mic className="w-3.5 h-3.5" aria-hidden="true" />}
          </button>
          <button
            type="submit"
            disabled={busy || !command.trim()}
            aria-label="Send direction"
            className="rounded-xl bg-[#FFCA58] hover:bg-[#ffd577] disabled:opacity-40 p-2 text-[#15172B]"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </form>

        <div className="mt-2 flex items-center justify-between gap-3">
          <p role="status" className="text-xs text-[#54D6A5] leading-snug">{statusMessage}</p>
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
    </div>
  );
}
