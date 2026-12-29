"use client";

import React, { useEffect, useRef, useState } from "react";
import evaluations from "@content/evaluations.json";
import { loadAsset, peaks } from "@/lib/project/assets";
import { GLASS } from "@/lib/components/studio/Room";

/** The rhythm of a spelling: one bar for each beat, a gap at each comma. It shows what is written, not what will be heard. */
export function Beats({ text, on, className = "h-6 w-24" }: { text: string; on?: boolean; className?: string }) {
  const beats = text.split(/([,،।.!?…]+)/).flatMap((part, i) => (i % 2 ? [0] : part.trim().split(/[\s-]+/).filter(Boolean).map((w) => [...w].length)));
  return (
    <svg aria-hidden viewBox="0 0 96 24" preserveAspectRatio="xMinYMid meet" className={`${className} shrink-0 ${on ? "text-[#54D6A5]" : "text-[#9B78FF]"}`}>
      {beats.slice(0, 16).map((n, i) => n > 0 && <rect key={i} x={i * 6} y={12 - Math.min(11, 2 + n)} width="4" height={Math.min(22, 4 + n * 2)} rx="2" fill="currentColor" />)}
    </svg>
  );
}

/** The real shape of a recording. Read only once it is on screen. */
export function Wave({ id, color = "#9B78FF", className = "my-2 h-10" }: { id: string; color?: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shape, setShape] = useState<Float32Array | null>(null);
  useEffect(() => {
    let gone = false;
    const seen = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      seen.disconnect();
      void loadAsset(id).then((b) => { if (b && !gone) setShape(peaks(id, 96)); });
    });
    seen.observe(ref.current!);
    return () => { gone = true; seen.disconnect(); };
  }, [id]);
  return (
    <div ref={ref} aria-hidden className={className} style={{ color }}>
      {shape && <svg viewBox="0 0 288 40" preserveAspectRatio="none" className="h-full w-full">{Array.from(shape, (v, i) => { const h = Math.max(1.5, Math.min(38, v * 38)); return <rect key={i} x={i * 3} y={20 - h / 2} width="2" height={h} rx="1" fill="currentColor" />; })}</svg>}
    </div>
  );
}

const heard = evaluations.filter((e) => e.kind === "sound" && typeof e.rating === "number") as { id: string; text: string; rating: number }[];
const mean = (l: { rating: number }[]) => l.reduce((n, e) => n + e.rating, 0) / l.length;
const SOUNDS = Object.entries(Object.groupBy(heard, (e) => e.id.replace(/^sound-|-\d+$/g, "").replaceAll("-", " ")))
  .map(([name, list]) => ({ name, list: list!, mean: mean(list!) })).sort((a, b) => b.mean - a.mean);

/** The project's own listening test, one dot for each recording. */
export function Ratings() {
  const [at, setAt] = useState<(typeof heard)[number] | null>(null);
  if (!heard.length) return null;
  return (
    <figure className={`${GLASS} p-4 sm:p-7`}>
      <figcaption>
        <h3 className="font-display text-2xl font-bold">{heard.some((e) => e.rating > 3) ? "What sounded real" : "No spelling has passed 3 out of 5 yet"}</h3>
        <p className="mb-4 text-sm text-[#FFF1D6]/75">{heard.length} recordings made with this app, rated by one listener. Average {mean(heard).toFixed(1)}. Each dot is one recording. The tinted side is where a sound would pass for the real thing.</p>
      </figcaption>
      <div className="grid grid-cols-[5.5rem_repeat(5,minmax(0,1fr))] sm:grid-cols-[7.5rem_repeat(5,minmax(0,1fr))] text-sm" onPointerLeave={() => setAt(null)}>
        {SOUNDS.map((s) => (
          <React.Fragment key={s.name}>
            <span className="border-t border-[#FFF1D6]/10 py-1.5 capitalize">{s.name}</span>
            {[1, 2, 3, 4, 5].map((n) => (
              <span key={n} className={`flex flex-wrap items-center sm:gap-0.5 border-l border-t border-[#FFF1D6]/10 pl-1.5 ${n > 3 ? "bg-[#54D6A5]/8" : ""}`}>
                {s.list.filter((e) => e.rating === n).map((e) => (
                  <button key={e.id} type="button" aria-label={`${s.name}: ${e.text} Rated ${n} of 5`} onPointerEnter={() => setAt(e)} onFocus={() => setAt(e)} className="grid h-7 w-5 sm:w-6 place-items-center focus-visible:outline-2 focus-visible:outline-[#FFCA58]"><span className={`h-3 w-3 rounded-full bg-[#54D6A5] ${at?.id === e.id ? "ring-2 ring-[#FFF1D6]" : ""}`} /></button>
                ))}
              </span>
            ))}
          </React.Fragment>
        ))}
        <span className="border-t border-[#FFF1D6]/25" />
        {[["1", "not real"], ["2"], ["3"], ["4"], ["5", "real"]].map(([n, t]) => <span key={n} className="border-l border-t border-[#FFF1D6]/25 pl-1.5 pt-1 text-xs text-[#FFF1D6]/75">{n}{t && <span className="block">{t}</span>}</span>)}
      </div>
      <p className="mt-3 min-h-5 text-sm" aria-live="polite">{at ? <><b>{at.text}</b> {at.rating} of 5</> : <span className="text-[#FFF1D6]/65">Point at a dot to see the spelling.</span>}</p>
    </figure>
  );
}
