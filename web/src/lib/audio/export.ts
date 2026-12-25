import type { ActorState, Genre, LightingTheme } from "../types.ts";

export interface SceneRecipe {
  version: 1;
  title: string;
  genre: Genre;
  lighting: LightingTheme;
  exportedAt: string;
  mode: string;
  actors: Pick<ActorState, "id" | "role" | "gain" | "pan" | "rate" | "density" | "mute" | "solo" | "processed" | "source">[];
}

export function buildSceneRecipe(
  genre: Genre,
  lighting: LightingTheme,
  mode: string,
  actors: readonly ActorState[],
  title = "Platform Zero"
): SceneRecipe {
  return {
    version: 1,
    title,
    genre,
    lighting,
    exportedAt: new Date().toISOString(),
    mode,
    actors: actors.map((a) => ({
      id: a.id,
      role: a.role,
      gain: a.gain,
      pan: a.pan,
      rate: a.rate,
      density: a.density,
      mute: a.mute,
      solo: a.solo,
      processed: a.processed,
      source: a.source,
    })),
  };
}

export function downloadJson(filename: string, data: unknown): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function recordMixClip(stream: MediaStream | null, durationMs = 4500): Promise<Blob | null> {
  if (!stream || typeof MediaRecorder === "undefined") return Promise.resolve(null);
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];
  const mimeType = candidates.find((c) => MediaRecorder.isTypeSupported(c)) ?? "";
  return new Promise((resolve) => {
    try {
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onerror = () => resolve(null);
      recorder.onstop = () => {
        resolve(chunks.length ? new Blob(chunks, { type: mimeType || "audio/webm" }) : null);
      };
      recorder.start();
      setTimeout(() => {
        if (recorder.state !== "inactive") recorder.stop();
      }, durationMs);
    } catch {
      resolve(null);
    }
  });
}
