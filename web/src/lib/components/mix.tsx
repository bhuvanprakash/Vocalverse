"use client";

import React, { useEffect, useRef } from "react";
import { vocalEngine } from "@/lib/audio/engine";

/** Moves every `data-level` meter inside with the sound that is actually playing. One loop for a whole mixer, and nothing re-renders. */
export function useMeters<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      ref.current?.querySelectorAll<HTMLElement>("[data-level]").forEach((el) => el.style.setProperty("--level", (vocalEngine.levels[el.dataset.level!] ?? 0).toFixed(3)));
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, []);
  return ref;
}

/** How loud somebody is right now, over how loud they are set. */
export function Fader({ id, name, value, color, off, onChange }: { id: string; name: string; value: number; color: string; off: boolean; onChange: (v: number) => void }) {
  return (
    <label className="relative block h-6">
      <span className="sr-only">Volume of {name}</span>
      <span data-level={id} aria-hidden className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 overflow-hidden rounded-full bg-[#0E1020]">
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${value * 100}%`, background: color, opacity: off ? 0.12 : 0.32 }} />
        <span className="absolute inset-0 origin-left" style={{ background: color, transform: "scaleX(var(--level, 0))" }} />
      </span>
      <input type="range" className="fader absolute inset-0 h-full w-full cursor-pointer" min={0} max={1} step={0.01} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export interface Spot { id: string; name: string; color: string; off: boolean; /** 0 to 1 from left to right, and from the back to the front. */ x: number; y: number }

/** The stage seen from the seats. Everyone stands where they are heard; drag them, or use the arrow keys. */
export function SoundStage({ spots, selected, near, far, onSelect, onMove }: { spots: Spot[]; selected: string | null; near: string; far: string; onSelect: (id: string) => void; onMove: (id: string, x: number, y: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const clip = (n: number) => Math.max(0, Math.min(1, n));
  return (
    <div ref={box} role="group" aria-label="Where everyone is heard" className="relative h-44 w-full touch-none overflow-hidden rounded-lg bg-[radial-gradient(ellipse_at_50%_115%,#3a3f74_0%,#20244a_45%,#0E1020_100%)]">
      <svg aria-hidden viewBox="0 0 100 50" preserveAspectRatio="none" className="absolute inset-0 h-full w-full text-[#FFF1D6]">
        {[16, 30, 44].map((r) => <ellipse key={r} cx="50" cy="55" rx={r * 1.35} ry={r} fill="none" stroke="currentColor" strokeOpacity="0.13" vectorEffect="non-scaling-stroke" />)}
        <line x1="50" y1="0" x2="50" y2="50" stroke="currentColor" strokeOpacity="0.13" vectorEffect="non-scaling-stroke" />
      </svg>
      {([["left-2 bottom-1.5", "Left"], ["right-2 bottom-1.5", "Right"], ["left-1/2 top-1.5 -translate-x-1/2", far], ["left-1/2 bottom-1.5 -translate-x-1/2", near]] as const).map(([at, t]) => <span key={t} aria-hidden className={`pointer-events-none absolute text-[11px] text-[#FFF1D6]/65 ${at}`}>{t}</span>)}
      {spots.map((s) => (
        <button
          key={s.id} type="button" title={s.name} data-level={s.id} aria-label={`${s.name}, ${Math.abs(s.x - 0.5) < 0.04 ? "centre" : `${Math.round(Math.abs(s.x - 0.5) * 200)}% ${s.x < 0.5 ? "left" : "right"}`}`}
          onClick={() => onSelect(s.id)}
          onKeyDown={(e) => {
            const d = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, -0.05], ArrowDown: [0, 0.05] }[e.key];
            if (d) { e.preventDefault(); onMove(s.id, clip(s.x + d[0]), clip(s.y + d[1])); }
          }}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); onSelect(s.id); }}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId) || (!e.movementX && !e.movementY)) return;
            const b = box.current!.getBoundingClientRect();
            onMove(s.id, clip((e.clientX - b.left - 18) / (b.width - 36)), clip((e.clientY - b.top - 26) / (b.height - 58)));
          }}
          className={`absolute grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-[#FFCA58] active:cursor-grabbing ${s.off ? "opacity-35" : ""} ${selected === s.id ? "z-10" : ""}`}
          style={{ left: `calc(18px + (100% - 36px) * ${s.x})`, top: `calc(26px + (100% - 58px) * ${s.y})` }}
        >
          <span aria-hidden className="absolute inset-1 rounded-full" style={{ background: s.color, opacity: 0.4, transform: "scale(calc(1 + var(--level, 0) * 2.2))" }} />
          <span aria-hidden className={`relative grid h-7 w-7 place-items-center rounded-full text-xs font-bold text-[#15172B] ${selected === s.id ? "outline-2 outline-offset-2 outline-[#FFF1D6]" : ""}`} style={{ background: s.color }}>{[...s.name][0]}</span>
        </button>
      ))}
    </div>
  );
}
