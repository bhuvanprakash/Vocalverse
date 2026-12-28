"use client";

import React from "react";
import { CloudLightning, CloudRain, CookingPot, HeartPulse, PawPrint, Tornado, TrainFront, UserRound, Waves, Wind, type LucideIcon } from "lucide-react";
import { subjectOf, type SubjectId } from "@/lib/audio/subjects";

export const SUBJECT_ICON: Record<SubjectId, LucideIcon> = { train: TrainFront, rain: CloudRain, thunder: CloudLightning, wind: Wind, sea: Waves, horse: PawPrint, heart: HeartPulse, cooker: CookingPot, storm: Tornado };

/** The person at one end, what they turn into at the other. */
export function BecomeSlider({ id, value, disabled, small, onChange }: { id: SubjectId; value: number; disabled: boolean; small?: boolean; onChange: (v: number) => void }) {
  const Icon = SUBJECT_ICON[id], name = subjectOf(id).name, percent = Math.round(value * 100), size = small ? "h-5 w-5" : "h-8 w-8", text = small ? "flex items-center gap-1.5 text-sm" : "grid justify-items-center gap-1 text-lg";
  return (
    <div className={`grid items-center ${small ? "grid-cols-[auto_1fr_6rem] gap-3" : "grid-cols-[auto_1fr_auto] gap-3 sm:gap-5"}`}>
      <span className={`${text} font-display font-bold`} style={{ opacity: 1 - value * 0.45 }}><UserRound className={`${size} text-[#FFCA58]`} aria-hidden /><span className={small ? "sr-only" : ""}>Person</span></span>
      <input type="range" min={0} max={100} value={percent} disabled={disabled} aria-label={`From person to ${name.toLowerCase()}`} aria-valuetext={`${percent}% ${name.toLowerCase()}`} onChange={(e) => onChange(Number(e.target.value) / 100)} className={`${small ? "h-8" : "h-11"} w-full min-w-0 cursor-pointer accent-[#FFCA58]`} />
      <span className={`${text} min-w-16 text-center font-display font-bold leading-tight`} style={{ opacity: 0.55 + value * 0.45 }}><Icon className={`${size} shrink-0 text-[#FF8B92]`} aria-hidden />{name}</span>
    </div>
  );
}

/** One slider, or one for each person in the scene. */
export function BecomeSliders({ id, value, each, disabled, onChange }: { id: SubjectId; value: number; each?: Partial<Record<SubjectId, number>>; disabled: boolean; onChange: (v: number, who?: SubjectId) => void }) {
  const cast = subjectOf(id).cast;
  if (!cast) return <BecomeSlider id={id} value={value} disabled={disabled} onChange={onChange} />;
  return <div className="space-y-1">{cast.map((c) => <BecomeSlider key={c} small id={c} value={each?.[c] ?? 0} disabled={disabled} onChange={(v) => onChange(v, c)} />)}</div>;
}
