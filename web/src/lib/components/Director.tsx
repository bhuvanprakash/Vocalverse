"use client";

import React, { useRef, useState } from "react";
import { Clapperboard, Undo2, Download, Mic, MicOff, Send } from "lucide-react";
import { PRESETS } from "@/lib/director/presets";
import { matchLocalCommand, validateDirectorPatch } from "@/lib/director/plan";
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
}: DirectorProps) {
  const [command, setCommand] = useState("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);

  const submitCommand = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/direct", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: trimmed, revision }),
      });
      if (!res.ok) {
        onApplyPatch(matchLocalCommand(trimmed, revision + 1, genre));
        return;
      }
      const json = await res.json();
      const validated = validateDirectorPatch(json, revision + 1);
      if (validated.ok) {
        onApplyPatch(validated.patch);
      } else {
        onApplyPatch({
          ...matchLocalCommand(trimmed, revision + 1, genre),
          unsupportedNote: `Server patch rejected (${validated.error}); applied local rule matcher.`,
        });
      }
    } catch {
      onApplyPatch(matchLocalCommand(trimmed, revision + 1, genre));
    } finally {
      setBusy(false);
      setCommand("");
    }
  };

  const toggleMic = async () => {
    if (recording) {
      recorderRef.current?.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(stream);
      recorderRef.current = rec;
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: "audio/webm" });
        const form = new FormData();
        form.append("audio", blob, "direction.webm");
        try {
          const res = await fetch("/api/audition", { method: "POST", body: form });
          const data = await res.json();
          if (res.ok && data.transcript) {
            setCommand(data.transcript);
            onStatus(`Transcript ready to edit: "${data.transcript}"`);
          } else {
            onStatus(data.error ?? "Saaras STT unavailable. Type your direction instead.");
          }
        } catch {
          onStatus("Speech transcription unavailable. Type your direction instead.");
        }
      };
      rec.start();
      setRecording(true);
      onStatus("Listening... tap mic again to transcribe.");
    } catch {
      onStatus("Microphone permission blocked. Type your direction instead.");
      setRecording(false);
    }
  };

  const handleExport = async () => {
    const recipe = buildSceneRecipe(genre, lighting, mode, actors);
    downloadJson(`platform-zero-${genre}.json`, recipe);
    if (vocalEngine.hasRealAudioLoaded) {
      onStatus("Recording 4.5s mixdown...");
      const blob = await recordMixClip(vocalEngine.getRecordingStream(), 4500);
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
          <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.2em] text-[#FFCA58]">
            <Clapperboard className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Director · {genre}</span>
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
            onClick={() => void toggleMic()}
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

        {statusMessage && (
          <p className="mt-1.5 text-[10px] text-[#54D6A5] leading-snug">{statusMessage}</p>
        )}
      </div>
    </div>
  );
}
