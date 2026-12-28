"use client";

import React, { useEffect, useRef, useState } from "react";
import { Play, Square } from "lucide-react";
import { assetBuffers, peaks, previewBuffer, stopPreview } from "@/lib/project/assets";

const BARS = 64;

/** A recording you can see and press. `load` fetches it the first time it is needed. */
export function Wave({ id, label, color = "#FFCA58", big, load, onError }: { id: string; label: string; color?: string; big?: boolean; load?: () => Promise<unknown>; onError: (message: string) => void }) {
  const [playing, setPlaying] = useState(false);
  const [, drawn] = useState(0);
  const bars = useRef<HTMLSpanElement>(null);
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  // Drawn as soon as it is here, so every recording shows its own shape before it is played.
  useEffect(() => { let gone = false; void load?.().then(() => { if (!gone) drawn((n) => n + 1); }, () => {}); return () => { gone = true; }; }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const shape = peaks(id, 400), top = shape ? Math.max(...shape) || 1 : 1;
  const height = (i: number) => { if (!shape) return 0.06; let m = 0; for (let k = Math.floor((i * shape.length) / BARS); k < ((i + 1) * shape.length) / BARS; k += 1) m = Math.max(m, shape[k]); return Math.max(0.06, m / top); };
  const press = async () => {
    if (playing) return stopPreview();
    try {
      await load?.();
      const b = assetBuffers.get(id);
      if (!b) throw new Error("That recording is not in this browser any more.");
      setPlaying(true);
      await previewBuffer(b, undefined, { onStart: (clock) => {
        const step = () => {
          const at = (clock() / b.duration) * BARS;
          bars.current?.querySelectorAll<HTMLElement>("i").forEach((el, i) => { el.style.opacity = i <= at ? "1" : "0.35"; });
          raf.current = requestAnimationFrame(step);
        };
        step();
      } });
    } catch (e) {
      onError(e instanceof Error ? e.message : "It could not be played.");
    }
    cancelAnimationFrame(raf.current);
    bars.current?.querySelectorAll<HTMLElement>("i").forEach((el) => { el.style.opacity = "0.6"; });
    setPlaying(false);
  };
  const Icon = playing ? Square : Play;
  return (
    <button type="button" onClick={() => void press()} aria-label={`${playing ? "Stop" : "Play"} ${label}`} className="group flex w-full min-w-0 items-center gap-3 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFCA58]">
      <span className={`grid shrink-0 place-items-center rounded-full text-[#15172B] transition-transform group-hover:scale-105 motion-reduce:transition-none ${big ? "h-14 w-14" : "h-10 w-10"}`} style={{ background: color }}><Icon className={`${big ? "h-6 w-6" : "h-4 w-4"} fill-current ${playing ? "" : "translate-x-px"}`} aria-hidden /></span>
      <span ref={bars} aria-hidden className={`flex min-w-0 flex-1 items-center gap-[2px] ${big ? "h-14" : "h-9"}`}>{Array.from({ length: BARS }, (_, i) => <i key={i} className="min-w-0 flex-1 rounded-full" style={{ height: `${height(i) * 100}%`, background: color, opacity: 0.6 }} />)}</span>
    </button>
  );
}
