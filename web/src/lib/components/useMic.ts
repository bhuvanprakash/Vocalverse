"use client";

import { openMic } from "@/lib/audio/session";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";

/** Push to talk. The microphone is opened by a click, closed by the next one, and never left on. */
export function useMic(onText: (text: string) => void, onProblem: (message: string) => void) {
  const [state, setState] = useState<"idle" | "listening" | "transcribing">("idle");
  const recorder = useRef<MediaRecorder | null>(null);
  const limit = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);

  const stop = () => {
    if (limit.current) clearTimeout(limit.current);
    if (recorder.current?.state === "recording") recorder.current.stop();
  };
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stop();
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const start = async () => {
    try {
      const stream = await openMic(true);
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(stream);
      recorder.current = rec;
      rec.ondataavailable = (e) => void (e.data.size && chunks.push(e.data));
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (!alive.current) return;
        setState("transcribing");
        const form = new FormData();
        form.append("audio", new Blob(chunks, { type: rec.mimeType }), "direction.webm");
        try {
          const res = await api("/api/audition", { method: "POST", body: form });
          const json = (await res.json()) as { transcript?: string; error?: string };
          if (json.transcript) onText(json.transcript);
          else onProblem(json.error ?? "Nothing was heard. Try again, or type it.");
        } catch {
          onProblem("Could not transcribe that. Type your direction instead.");
        }
        if (alive.current) setState("idle");
      };
      rec.start();
      setState("listening");
      // Saaras accepts 30 seconds at most.
      limit.current = setTimeout(stop, 25_000);
    } catch {
      onProblem("The microphone is blocked. Allow it in your browser, or type your direction.");
    }
  };
  return { state, toggle: () => (state === "listening" ? stop() : state === "idle" ? void start() : undefined) };
}
