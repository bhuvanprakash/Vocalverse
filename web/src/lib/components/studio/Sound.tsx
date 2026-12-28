"use client";

import React from "react";
import { FINISHES, ROOMS } from "@/lib/audio/finish";
import { Field, Select, Slider } from "@/lib/components/ui";
import { FINISH_IDS, ROOM_IDS, type Project } from "@/lib/project/schema";
import { studio } from "@/lib/project/store";

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** How the whole scene is heard. Playing, the recorded video and every WAV go through it. */
export function SoundPanel({ project }: { project: Project }) {
  const { sound } = project, set = (change: Partial<Project["sound"]>, key = "") => studio.edit((p) => ({ ...p, sound: { ...p.sound, ...change } }), key);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Field label="Heard in"><Select value={sound.room} options={ROOM_IDS.map((r) => ({ value: r, label: ROOMS[r].name }))} onChange={(room) => set({ room })} /></Field>
        <Field label="Finish"><Select value={sound.finish} options={FINISH_IDS.map((f) => ({ value: f, label: FINISHES[f] }))} onChange={(finish) => set({ finish })} /></Field>
      </div>
      {sound.room !== "none" && <Slider label="Echo of the place" value={sound.amount} min={0.05} max={1} step={0.05} show={pct} onChange={(amount) => set({ amount }, "room")} />}
      <Slider label="Backgrounds step back for speech" value={sound.duck} min={0} max={1} step={0.02} show={pct} onChange={(duck) => set({ duck }, "duck")} />
      <Slider label="Master volume" value={project.master} min={0} max={1} step={0.01} show={pct} onChange={studio.setMaster} />
    </div>
  );
}
