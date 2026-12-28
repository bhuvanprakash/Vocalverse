"use client";

import React, { useEffect, useState } from "react";

const KEY = "vv-timeline";
const keep = (n: number) => Math.round(Math.max(120, Math.min(window.innerHeight * 0.65, n)));

/** The line above the timeline, dragged to give the stage or the tracks more room. Remembered on this device. */
export function useTimelineHeight() {
  const [px, setPx] = useState<number | null>(null);
  useEffect(() => { const old = Number(localStorage.getItem(KEY)); if (old) setPx(keep(old)); }, []);
  const set = (n: number | null) => { const v = n === null ? null : keep(n); setPx(v); if (v === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, String(v)); };
  const handle = (
    <div
      role="separator" aria-orientation="horizontal" aria-label="Timeline height" tabIndex={0} title="Drag to resize. Double-click to reset."
      className="absolute inset-x-0 -top-1.5 z-30 hidden h-3 cursor-row-resize touch-none after:absolute after:inset-x-0 after:top-1 after:h-1 hover:after:bg-[#FFCA58] focus-visible:outline-none focus-visible:after:bg-[#FFCA58] lg:block"
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) set(window.innerHeight - e.clientY); }}
      onDoubleClick={() => set(null)}
      onKeyDown={(e) => { const by = e.key === "ArrowUp" ? 24 : e.key === "ArrowDown" ? -24 : 0; if (by) { e.preventDefault(); set(e.currentTarget.parentElement!.clientHeight + by); } }}
    />
  );
  return { css: px === null ? "minmax(11rem, 37%)" : `${px}px`, handle };
}
