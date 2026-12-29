"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";

interface Box { x: number; y: number; w: number; h: number }
const EDGE = 8, MIN_H = 120, STEP = 16;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/**
 * A panel that can be put anywhere and made any size, and is found there next time. Dragged by its bar, or by any empty part with a mouse.
 * `h` is the most height it may take: past that it scrolls. Double-click the bar or the corner to put it back.
 */
export function Movable({ id, label, minWidth, className, children }: { id: string; label: string; minWidth: number; /** Where it is and how wide, until it is moved. */ className: string; children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null), key = `vocalverse:panel:${id}`;
  const [box, setBox] = useState<Box | null>(null);
  const live = useRef<Box | null>(null);

  /** Always wholly on the screen, however small the screen has become. */
  const put = (next: Box | null) => {
    const room = root.current?.offsetParent;
    if (next && room) {
      const w = clamp(next.w, Math.min(minWidth, room.clientWidth - 2 * EDGE), room.clientWidth - 2 * EDGE), h = clamp(next.h, MIN_H, room.clientHeight - 2 * EDGE);
      const tall = Math.min(h, root.current!.offsetHeight);
      next = { w, h, x: clamp(next.x, EDGE, room.clientWidth - EDGE - w), y: clamp(next.y, EDGE, Math.max(EDGE, room.clientHeight - EDGE - tall)) };
    }
    live.current = next;
    setBox(next);
  };
  const here = (): Box => {
    const el = root.current!;
    return live.current ?? { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetParent?.clientHeight ?? el.offsetHeight };
  };
  const save = () => { try { if (live.current) localStorage.setItem(key, JSON.stringify(live.current)); else localStorage.removeItem(key); } catch { /* It simply is not remembered. */ } };

  useLayoutEffect(() => {
    try {
      const was = JSON.parse(localStorage.getItem(key) ?? "null") as Box | null;
      if (was && [was.x, was.y, was.w, was.h].every(Number.isFinite)) put(was);
    } catch { /* Nothing usable was saved. */ }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const fit = () => { if (live.current) put(live.current); };
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const start = (e: React.PointerEvent, sizing: boolean) => {
    if (e.button !== 0) return;
    const from = here(), tall = root.current!.offsetHeight, { clientX, clientY, pointerId } = e, grip = e.currentTarget as HTMLElement;
    let moved = false;
    const move = (m: PointerEvent) => {
      if (m.pointerId !== pointerId) return;
      const dx = m.clientX - clientX, dy = m.clientY - clientY;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      if (!moved) { moved = true; grip.setPointerCapture(pointerId); }
      const room = root.current?.offsetParent;
      // The edge under the pointer moves and the opposite one stays, so a panel stops growing at the side of the screen.
      put(sizing && room ? { ...from, w: Math.min(from.w + dx, room.clientWidth - EDGE - from.x), h: Math.min(tall + dy, room.clientHeight - EDGE - from.y) } : { ...from, x: from.x + dx, y: from.y + dy });
    };
    const stop = (m: PointerEvent) => {
      if (m.pointerId !== pointerId) return;
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", stop); window.removeEventListener("pointercancel", stop);
      if (moved) save();
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", stop); window.addEventListener("pointercancel", stop);
  };
  const nudge = (e: React.KeyboardEvent, sizing: boolean) => {
    const by = ARROWS[e.key];
    if (!by) return;
    e.preventDefault(); e.stopPropagation();
    const b = here();
    put(sizing ? { ...b, w: b.w + by[0], h: root.current!.offsetHeight + by[1] } : { ...b, x: b.x + by[0], y: b.y + by[1] });
    save();
  };
  const reset = () => { put(null); save(); };
  /** The panel last touched is in front. */
  const raise = () => { document.querySelectorAll<HTMLElement>("[data-movable]").forEach((el) => { el.style.zIndex = el === root.current ? "31" : ""; }); };

  return (
    <div
      ref={root} data-movable={id} role="group" aria-label={label} onPointerDownCapture={raise}
      onPointerDown={(e) => { if (e.pointerType === "mouse" && !(e.target as HTMLElement).closest("button, input, a")) start(e, false); }}
      className={`pointer-events-auto absolute flex select-none flex-col overflow-hidden rounded-2xl border shadow-2xl backdrop-blur-md ${className}`}
      style={box ? { left: box.x, top: box.y, right: "auto", width: box.w, maxHeight: box.h } : undefined}
    >
      <button
        type="button" aria-label={`Move ${label}`} title="Drag to move. Double-click to put it back."
        onPointerDown={(e) => start(e, false)} onKeyDown={(e) => nudge(e, false)} onDoubleClick={reset}
        className="group flex h-5 w-full shrink-0 cursor-grab touch-none items-center justify-center active:cursor-grabbing focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#FFCA58]"
      ><span className="h-1 w-10 rounded-full bg-[#FFF1D6]/30 group-hover:bg-[#FFCA58]" /></button>
      <div className="min-h-0 overflow-y-auto">{children}</div>
      <button
        type="button" aria-label={`Resize ${label}`} title="Drag to resize. Double-click to put it back."
        onPointerDown={(e) => start(e, true)} onKeyDown={(e) => nudge(e, true)} onDoubleClick={reset}
        className="absolute bottom-0 right-0 h-6 w-6 cursor-nwse-resize touch-none text-[#FFF1D6]/70 hover:text-[#FFCA58] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#FFCA58]"
      ><svg viewBox="0 0 24 24" className="h-full w-full" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M18 10 10 18M18 15l-3 3" /></svg></button>
    </div>
  );
}
