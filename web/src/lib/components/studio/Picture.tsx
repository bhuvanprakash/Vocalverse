"use client";

import React from "react";
import { Slider } from "@/lib/components/ui";
import { FILMS } from "@/lib/project/film";
import { FILM_LOOKS, type Project } from "@/lib/project/schema";
import { studio } from "@/lib/project/store";
import { placeOf, SetPicture } from "./SetPicker";

/** How the scene is filmed. The stage, the full-screen show and the recorded video all use it. */
export function PicturePanel({ project }: { project: Project }) {
  const { picture } = project, set = (change: Partial<Project["picture"]>, key = "") => studio.edit((p) => ({ ...p, picture: { ...p.picture, ...change } }), key);
  return (
    <fieldset className="space-y-3">
      <legend className="mb-1.5 text-xs text-[#FFF1D6]/75">Film look</legend>
      <div className="grid grid-cols-4 items-start gap-x-2 gap-y-2.5">
        {FILM_LOOKS.map((l) => (
          <button key={l} type="button" aria-pressed={picture.look === l} onClick={() => set({ look: l })} className="group rounded text-center text-[11px] leading-tight outline-none">
            <span className={`block overflow-hidden rounded ring-offset-2 ring-offset-[#1A1D38] group-focus-visible:ring-2 group-focus-visible:ring-[#FFF1D6] ${picture.look === l ? "ring-2 ring-[#FFCA58]" : "group-hover:ring-1 group-hover:ring-[#FFF1D6]/50"}`} style={{ filter: FILMS[l].css }}><SetPicture of={placeOf(project)} className="!aspect-square !rounded-none" /></span>
            <span className={`mt-1.5 block ${picture.look === l ? "font-bold text-[#FFCA58]" : "text-[#FFF1D6]/80"}`}>{FILMS[l].name}</span>
          </button>
        ))}
      </div>
      {picture.look !== "natural" && <Slider label="Strength of the look" value={picture.strength} min={0.1} max={1} step={0.05} show={(v) => `${Math.round(v * 100)}%`} onChange={(strength) => set({ strength }, "film")} />}
      <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={picture.bars} onChange={(e) => set({ bars: e.target.checked })} />Cinema bars above and below</label>
      <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={picture.cuts} onChange={(e) => set({ cuts: e.target.checked })} />Camera cuts between shots instead of gliding</label>
    </fieldset>
  );
}
