"use client";

import React, { useEffect, useLayoutEffect, useRef } from "react";
import { ArrowDownToLine, ArrowUpToLine, Copy, FoldHorizontal, Lock, Maximize, Play, RotateCw, Scissors, Trash2, UserRound, UsersRound, Wand2, type LucideIcon } from "lucide-react";
import { player } from "@/lib/audio/player";
import { SHOTS, type Project, type Shot } from "@/lib/project/schema";
import { SHOT_NAME } from "@/lib/project/shots";
import { studio, useStudio } from "@/lib/project/store";
import { tryShot } from "@/lib/stage/curtain";
import { timelineActions } from "./Timeline";

export const SHOT_ICON: Record<Shot, LucideIcon> = { auto: Wand2, close: UserRound, wide: Maximize, low: ArrowUpToLine, high: ArrowDownToLine, two: UsersRound, circle: RotateCw };

/** Films those lines this way, and shows it on the stage at once when nothing is playing. */
export function setShot(ids: readonly string[], shot: Shot): void {
  if (studio.edit((p) => ({ ...p, clips: p.clips.map((c) => (ids.includes(c.id) && !c.loop && c.shot !== shot ? { ...c, shot } : c)) })) || ids.length) tryShot(ids[0]);
}

export interface MenuAt { x: number; y: number; clipId: string; /** Only the camera part, from the camera track. */ camera?: boolean }

export function ClipMenu({ at, project, onClose }: { at: MenuAt; project: Project; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null), close = useRef(onClose);
  close.current = onClose;
  useStudio((s) => s.also);
  const c = project.clips.find((k) => k.id === at.clipId), ids = studio.picked(), many = ids.length > 1;
  useLayoutEffect(() => {
    const el = box.current!, back = document.activeElement as HTMLElement | null;
    el.style.left = `${Math.max(8, Math.min(at.x, innerWidth - el.offsetWidth - 8))}px`;
    el.style.top = `${Math.max(8, Math.min(at.y, innerHeight - el.offsetHeight - 8))}px`;
    (el.querySelector<HTMLElement>("[aria-checked=true]") ?? el.querySelector<HTMLElement>("button:not(:disabled)"))?.focus();
    return () => back?.isConnected ? back.focus({ preventScroll: true }) : undefined;
  }, [at]);
  useEffect(() => {
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) close.current(); };
    addEventListener("pointerdown", away, true);
    addEventListener("wheel", away, true);
    return () => { removeEventListener("pointerdown", away, true); removeEventListener("wheel", away, true); };
  }, []);
  if (!c) return null;
  const item = "flex w-full items-center gap-2.5 rounded px-2.5 py-1.5 text-left text-sm outline-none hover:bg-[#FFF1D6]/10 focus-visible:bg-[#FFF1D6]/15 disabled:opacity-40";
  const run = (what: () => void) => () => { onClose(); what(); };
  const locked = project.clips.filter((k) => ids.includes(k.id)).every((k) => k.locked);
  return (
    <div
      ref={box} role="menu" aria-label={at.camera ? "Camera for this line" : many ? `${ids.length} clips` : "Clip"} className="fixed z-50 w-56 rounded-lg border border-[#FFF1D6]/15 bg-[#1C2040] p-1.5 text-[#FFF1D6] shadow-2xl"
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); return onClose(); }
        const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
        if (!by) return;
        e.preventDefault();
        const all = [...box.current!.querySelectorAll<HTMLElement>("button:not(:disabled)")];
        all[(all.indexOf(document.activeElement as HTMLElement) + by + all.length) % all.length]?.focus();
      }}
    >
      {!at.camera && <>
        <button type="button" role="menuitem" className={item} onClick={run(() => { player.seek(c.start); if (!player.playing) void studio.toggle(); })}><Play className="h-4 w-4" aria-hidden />Play from here</button>
        <button type="button" role="menuitem" className={item} disabled={many || player.position <= c.start || player.position >= c.start + c.duration} onClick={run(timelineActions.split)}><Scissors className="h-4 w-4" aria-hidden />Split at the playhead</button>
        <button type="button" role="menuitem" className={item} onClick={run(timelineActions.duplicate)}><Copy className="h-4 w-4" aria-hidden />Duplicate{many ? ` ${ids.length} clips` : ""}</button>
        <button type="button" role="menuitem" className={item} onClick={run(() => studio.edit((p) => ({ ...p, clips: p.clips.map((k) => (ids.includes(k.id) ? { ...k, locked: !locked } : k)) })))}><Lock className="h-4 w-4" aria-hidden />{locked ? "Unlock" : "Lock"}</button>
        <button type="button" role="menuitem" className={`${item} text-[#FF8B92]`} onClick={run(timelineActions.remove)}><Trash2 className="h-4 w-4" aria-hidden />Delete{many ? ` ${ids.length} clips` : ""}</button>
        {!c.loop && <button type="button" role="menuitem" className={`${item} text-[#FF8B92]`} onClick={run(timelineActions.ripple)}><FoldHorizontal className="h-4 w-4" aria-hidden />Delete and close the gap</button>}
      </>}
      {!c.loop && (
        <div role="group" aria-label="Camera" className={at.camera ? "" : "mt-1.5 border-t border-[#FFF1D6]/12 pt-1.5"}>
          {SHOTS.map((s) => { const Icon = SHOT_ICON[s]; return <button key={s} type="button" role="menuitemradio" aria-checked={c.shot === s} className={`${item} ${c.shot === s ? "font-bold text-[#FFCA58]" : ""}`} onClick={run(() => setShot(ids.length ? ids : [c.id], s))}><Icon className="h-4 w-4" aria-hidden />{SHOT_NAME[s]}</button>; })}
        </div>
      )}
    </div>
  );
}
