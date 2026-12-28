"use client";

import React, { useEffect, useRef } from "react";
import type { SubjectId } from "@/lib/audio/subjects";

/** Where each sound lives, and how its thing stands there. Pictures of this show's own 3D models. */
export const LIVES: Record<SubjectId, { place: string; stands: string }> = {
  train: { place: "station", stands: "bottom-0 h-[88%]" }, rain: { place: "street", stands: "bottom-[34%] h-[52%]" }, thunder: { place: "mountain", stands: "bottom-[34%] h-[52%]" }, storm: { place: "ship", stands: "" },
  wind: { place: "desert", stands: "bottom-[4%] h-[94%]" }, sea: { place: "beach", stands: "bottom-0 h-[80%]" }, horse: { place: "village", stands: "bottom-0 h-[96%]" }, heart: { place: "hospital", stands: "bottom-[10%] h-[76%]" }, cooker: { place: "kitchen", stands: "bottom-0 h-[84%]" },
};

/** One person turning into the thing, from the feet up, as far as `value` says. Both jump with the sound. */
export function Turning({ id, value, ear, narrow }: { id: SubjectId; value: number; /** Whoever is heard now, or nobody. */ ear: () => AnalyserNode | undefined; narrow?: boolean }) {
  const body = useRef<HTMLDivElement>(null), listen = useRef(ear);
  listen.current = ear;
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0, up = 0;
    const data = new Uint8Array(1024);
    const draw = () => {
      const e = listen.current();
      let loud = 0;
      if (e) { e.getByteTimeDomainData(data); loud = Math.min(1, data.reduce((m, x) => Math.max(m, Math.abs(x - 128)), 0) / 70); }
      up = Math.max(loud, up * 0.86);
      if (body.current) body.current.style.transform = up < 0.01 ? "" : `translateY(${-up * 5}%) scale(${1 - up * 0.03}, ${1 + up * 0.07})`;
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);
  const edge = `calc(${value * 125}% - 25%), COLOR ${value * 125}%`, img = "absolute left-1/2 w-auto max-w-none -translate-x-1/2 drop-shadow-[0_6px_10px_rgba(0,0,0,.55)]";
  const fade = (from: string, to: string) => ({ maskImage: `linear-gradient(to top, ${from} ${edge.replace("COLOR", to)})` });
  return (
    <div data-turning={id} className={`relative h-full ${narrow ? "w-[6.75rem] sm:w-48" : "w-72"}`}>
      <div ref={body} className="absolute inset-0 origin-bottom">
        <div className="absolute -inset-x-1/2 -top-3 bottom-0" style={fade("transparent", "#000")}><img src={`/band/person-${id}.webp`} alt="" draggable={false} className={`${img} bottom-0 h-[calc(100%-0.75rem)]`} /></div>
        <div className="absolute -inset-x-1/2 -top-3 bottom-0" style={fade("#000", "transparent")}><img src={`/band/${id}.webp`} alt="" draggable={false} className={`${img} ${LIVES[id].stands}`} /></div>
        <span aria-hidden className="absolute inset-x-[12%] h-10 translate-y-1/2 rounded-[50%] bg-[radial-gradient(closest-side,#FFCA58aa,transparent)] mix-blend-screen" style={{ bottom: `${value * 100}%`, opacity: Math.sin(value * Math.PI) }} />
      </div>
    </div>
  );
}
