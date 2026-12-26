"use client";

import React, { useMemo, useState } from "react";
import { Field, LANGUAGE_OPTIONS, Select, Slider } from "@/lib/components/ui";
import { VOICE_LIBRARY } from "@/lib/project/cast";
import { useStudio } from "@/lib/project/store";

/** A model, language, voice and settings that belong together: only configured speakers, only ones the model has. */
export function useVoice() {
  const models = useStudio((s) => s.models);
  const [pick, setPick] = useState({ model: "", speaker: "", language: "hi-IN", settings: { pitch: 0, pace: 1, loudness: 1, temperature: 0.6 } });
  const model = pick.model || models[0] || "bulbul:v4-flash";
  const voices = useMemo(() => {
    const family = model.startsWith("bulbul:v3") ? "bulbul:v3" : "bulbul:v4";
    const all = VOICE_LIBRARY.filter((v) => v.family === family);
    const fits = all.filter((v) => v.language === "any" || v.language === pick.language);
    return (fits.length ? fits : all).map((v) => ({ value: v.speaker, label: `${v.name}, ${v.style}` }));
  }, [model, pick.language]);
  return {
    ...pick, model, models: models.length ? models : [model], voices, speaker: voices.some((v) => v.value === pick.speaker) ? pick.speaker : voices[0]?.value ?? "",
    set: (change: Partial<typeof pick>) => setPick((p) => ({ ...p, ...change })),
  };
}
export type VoicePick = ReturnType<typeof useVoice>;

export function VoiceForm({ v, onChange, languages = LANGUAGE_OPTIONS }: { v: VoicePick; onChange?: () => void; languages?: { value: string; label: string }[] }) {
  const set: VoicePick["set"] = (change) => { v.set(change); onChange?.(); };
  return (
    <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Model"><Select value={v.model} options={v.models} onChange={(m) => set({ model: m })} /></Field>
            <Field label="Language"><Select value={v.language} options={languages} onChange={(language) => set({ language })} /></Field>
          </div>
          <Field label="Voice"><Select value={v.speaker} options={v.voices} onChange={(speaker) => set({ speaker })} /></Field>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2">
            <Slider label="Pitch" value={v.settings.pitch} min={-0.5} max={0.5} step={0.05} onChange={(pitch) => set({ settings: { ...v.settings, pitch } })} />
            <Slider label="Pace" value={v.settings.pace} min={0.5} max={2} step={0.05} onChange={(pace) => set({ settings: { ...v.settings, pace } })} />
            <Slider label="Loudness" value={v.settings.loudness} min={0.1} max={2.5} step={0.1} onChange={(loudness) => set({ settings: { ...v.settings, loudness } })} />
            <Slider label="Temperature" value={v.settings.temperature} min={0.01} max={1} step={0.01} onChange={(temperature) => set({ settings: { ...v.settings, temperature } })} />
          </div>
    </div>
  );
}
