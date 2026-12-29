"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Bookmark, Clapperboard, Copy, Lock, MoveHorizontal, Spline, Repeat, Scissors, Trash2, ZoomIn, ZoomOut } from "lucide-react";
import { useMeters } from "@/lib/components/mix";
import { Button, clock } from "@/lib/components/ui";
import { MASTER } from "@/lib/audio/graph";
import { player } from "@/lib/audio/player";
import { deleteClip, duplicateClips, moveClip, patchClip, snap, snapPoints, splitClip, trimClip } from "@/lib/project/edit";
import { newId, projectEnd, type Clip, type Performer, type Project } from "@/lib/project/schema";
import { planShots, SHOT_NAME, shotLines } from "@/lib/project/shots";
import { rippleDelete, shift } from "@/lib/project/timeline";
import { peaks } from "@/lib/project/assets";
import { resolveEvents } from "@/lib/project/events";
import { Curves, LANE } from "./Curves";
import { studio, useStudio } from "@/lib/project/store";
import { tryShot } from "@/lib/stage/curtain";
import { ClipMenu, SHOT_ICON, type MenuAt } from "./ClipMenu";

const ROW = 44;
const HEAD = 128;
/** The ruler, and the camera track under it. */
const RULER = 24, TOP = RULER + 26;

type Drag = { id: string; mode: "move" | "start" | "end" | "fadeIn" | "fadeOut"; grab: number; pointerId: number };

export const timelineActions = {
  split: () => {
    const { clipId } = useStudio.getState();
    if (clipId) studio.edit((p) => splitClip(p, clipId, player.position));
  },
  duplicate: () => {
    const ids = studio.picked();
    if (ids.length) studio.edit((p) => duplicateClips(p, ids));
  },
  remove: () => {
    const { performerId } = useStudio.getState(), ids = studio.picked();
    if (!ids.length) return;
    studio.edit((p) => deleteClip(p, ...ids));
    studio.select(performerId);
  },
  ripple: () => {
    const { performerId } = useStudio.getState(), ids = studio.picked();
    if (!ids.length) return;
    studio.edit((p) => rippleDelete(p, ids));
    studio.select(performerId);
  },
  /** Cuts the picked clip's start or end to the playhead. */
  trim: (edge: "start" | "end") => {
    const { clipId } = useStudio.getState(), t = player.position;
    if (clipId) studio.edit((p) => { const c = p.clips.find((k) => k.id === clipId); return c && t > c.start && t < c.start + c.duration ? trimClip(p, clipId, edge, t) : p; });
  },
  /** Sets where the loop begins or ends. */
  bound: (edge: "start" | "end") => studio.edit((p) => {
    const t = player.position, last = projectEnd(p), old = p.loop;
    const loop = edge === "start" ? { start: t, end: old && old.end > t + 0.1 ? old.end : last } : { start: old && old.start < t - 0.1 ? old.start : 0, end: t };
    return loop.end - loop.start < 0.1 ? p : { ...p, loop };
  }),
  /** To the next or previous place where something starts or ends. */
  jump: (by: 1 | -1) => {
    const p = useStudio.getState().project, t = player.position;
    if (!p) return;
    const all = snapPoints({ ...p, clips: p.clips.filter((c) => !c.loop) }).sort((a, b) => a - b);
    const to = by > 0 ? all.find((k) => k > t + 0.02) : all.reverse().find((k) => k < t - 0.02);
    if (to !== undefined) player.seek(to);
  },
  marker: () => studio.edit((p) => ({ ...p, markers: [...p.markers, { id: newId("mark"), at: player.position, label: `Marker ${p.markers.length + 1}` }].slice(0, 50) })),
  loop: () => {
    const { clipId } = useStudio.getState();
    studio.edit((p) => {
      if (p.loop) return { ...p, loop: null };
      const c = p.clips.find((k) => k.id === clipId);
      const end = projectEnd(p);
      return end ? { ...p, loop: c ? { start: c.start, end: c.start + c.duration } : { start: 0, end } } : p;
    });
  },
};

export function Timeline({ project }: { project: Project }) {
  const { clipId, also, performerId, tasks, advanced } = useStudio();
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const meters = useMeters<HTMLElement>();
  const shots = useMemo(() => shotLines(project), [project]);
  const [zoom, setZoom] = useState(26);
  const [curves, setCurves] = useState(false);
  const curved = curves && advanced ? project.performers.find((a) => a.id === performerId) ?? project.performers[0] : undefined;
  const cues = useMemo(() => resolveEvents(project).filter((r) => r.at !== null), [project]);
  const scroller = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const time = useRef<HTMLSpanElement>(null);
  const drag = useRef<Drag | null>(null);
  const scrubbing = useRef(false);
  const end = projectEnd(project);
  const span = Math.max(30, end + 8);
  const width = span * zoom;
  const step = zoom > 60 ? 1 : zoom > 24 ? 2 : zoom > 12 ? 5 : 10;

  // The playhead follows the audio clock directly, outside React.
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const t = player.position;
      if (head.current) head.current.style.transform = `translateX(${HEAD + t * zoom}px)`;
      if (time.current) time.current.textContent = `${clock(t)} / ${clock(end)}`;
      const box = scroller.current;
      if (box && player.playing) {
        const x = HEAD + t * zoom - box.scrollLeft;
        if (x > box.clientWidth - 40 || x < HEAD) box.scrollLeft = t * zoom - 40;
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [zoom, end]);

  const fit = () => { const box = scroller.current; if (box && end) { setZoom(Math.max(6, Math.min(240, (box.clientWidth - HEAD - 24) / end))); box.scrollLeft = 0; } };
  // Zoom keeps whatever is under the pointer under the pointer. React's own wheel handler cannot stop the page from zooming.
  useEffect(() => {
    const box = scroller.current;
    const wheel = (e: WheelEvent) => {
      if (!box || !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      const x = e.clientX - box.getBoundingClientRect().left - HEAD, t = (box.scrollLeft + x) / zoom, next = Math.max(6, Math.min(240, zoom * Math.exp(-e.deltaY / 300)));
      setZoom(next);
      requestAnimationFrame(() => { box.scrollLeft = t * next - x; });
    };
    box?.addEventListener("wheel", wheel, { passive: false });
    return () => box?.removeEventListener("wheel", wheel);
  }, [zoom]);

  const at = (e: React.PointerEvent) => {
    const box = scroller.current!;
    return Math.max(0, (e.clientX - box.getBoundingClientRect().left + box.scrollLeft - HEAD) / zoom);
  };
  const near = (t: number, id: string, extra = 0) => {
    const points = [...snapPoints(project, id), player.position];
    const a = snap(t, points, 8 / zoom);
    // Either edge of a moving clip may catch.
    return a !== t || !extra ? a : Math.max(0, snap(t + extra, points, 8 / zoom) - extra);
  };

  const begin = (e: React.PointerEvent, c: Clip, mode: Drag["mode"]) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setMenu(null);
    if (e.shiftKey) return studio.also(c.id);
    // Taking hold of one of several picked clips moves them all.
    if (mode !== "move" || !studio.picked().includes(c.id)) studio.select(c.performerId, c.id);
    drag.current = { id: c.id, mode, grab: at(e) - c.start, pointerId: e.pointerId };
  };
  const drive = (e: React.PointerEvent) => {
    const d = drag.current;
    const c = d && project.clips.find((k) => k.id === d.id);
    if (!d || !c || e.pointerId !== d.pointerId) return;
    const key = `drag:${d.id}:${d.mode}`;
    if (d.mode === "fadeIn" || d.mode === "fadeOut") {
      const into = at(e) - c.start, v = d.mode === "fadeIn" ? Math.max(0, Math.min(into, c.duration - c.fadeOut)) : Math.max(0, Math.min(c.duration - into, c.duration - c.fadeIn));
      return void studio.edit((p) => patchClip(p, d.id, { [d.mode]: v < 0.03 ? 0 : v }), key);
    }
    if (d.mode !== "move") return studio.edit((p) => trimClip(p, d.id, d.mode as "start" | "end", near(at(e), d.id)), key);
    const box = scroller.current!;
    const row = Math.floor((e.clientY - box.getBoundingClientRect().top + box.scrollTop - TOP) / ROW);
    const target = project.performers[Math.max(0, Math.min(project.performers.length - 1, row))];
    const start = near(Math.max(0, at(e) - d.grab), d.id, c.duration);
    const group = studio.picked();
    if (group.length > 1) return void (Math.abs(start - c.start) > 0.001 && studio.edit((p) => shift(p, p.clips.filter((k) => group.includes(k.id)), start - c.start), key));
    if (Math.abs(start - c.start) < 0.001 && target.id === c.performerId) return;
    studio.edit((p) => moveClip(p, d.id, start, target.id), key);
  };

  return (
    <section ref={meters} aria-label="Timeline" className="flex h-full min-h-0 flex-col bg-[#12142A]">
      <div className="flex flex-wrap items-center gap-1 border-b border-[#FFF1D6]/10 px-2 py-1">
        <span ref={time} className="w-28 text-xs tabular-nums text-[#FFF1D6]/85" />
        <Button tone="quiet" disabled={!clipId} onClick={timelineActions.split} title="Split at playhead (S)"><Scissors className="h-3.5 w-3.5" aria-hidden /><span className="hidden md:inline">Split</span><span className="sr-only md:hidden">Split</span></Button>
        <Button tone="quiet" disabled={!clipId} onClick={timelineActions.duplicate} title="Duplicate (Cmd+D)" aria-label="Duplicate clip"><Copy className="h-3.5 w-3.5" aria-hidden /></Button>
        <Button tone="quiet" disabled={!clipId} onClick={timelineActions.remove} title="Delete (Delete)" aria-label="Delete clip"><Trash2 className="h-3.5 w-3.5" aria-hidden /></Button>
        <Button tone="quiet" on={Boolean(project.loop)} onClick={timelineActions.loop} title="Loop the selected clip, or everything"><Repeat className="h-3.5 w-3.5" aria-hidden /><span className="hidden md:inline">Loop</span><span className="sr-only md:hidden">Loop</span></Button>
        <Button tone="quiet" onClick={timelineActions.marker} title="Add a marker at the playhead"><Bookmark className="h-3.5 w-3.5" aria-hidden /><span className="hidden md:inline">Marker</span><span className="sr-only md:hidden">Add marker</span></Button>
        {advanced && <Button tone="quiet" on={curves} disabled={!project.performers.length} onClick={() => { setCurves(!curves); requestAnimationFrame(() => scroller.current?.scrollTo({ top: curves ? 0 : scroller.current.scrollHeight })); }} title="Shape volume, position, speed and more over time"><Spline className="h-3.5 w-3.5" aria-hidden /><span className="hidden md:inline">Curves</span><span className="sr-only md:hidden">Curves</span></Button>}
        <span className="flex-1" />
        <span className="mr-2 flex items-center gap-2 text-xs text-[#FFF1D6]/70 max-sm:hidden" title="How loud the whole mix is right now">Mix<span data-level={MASTER} aria-hidden className="block h-2 w-24 overflow-hidden rounded-full bg-[#0E1020]"><span className="block h-full origin-left bg-[linear-gradient(90deg,#54D6A5_60%,#FFCA58_85%,#E4414C)]" style={{ clipPath: "inset(0 calc(100% - var(--level, 0) * 100%) 0 0)" }} /></span></span>
        <Button tone="quiet" disabled={!end} onClick={fit} title="Fit the whole scene"><MoveHorizontal className="h-3.5 w-3.5" aria-hidden /><span className="hidden md:inline">Fit</span><span className="sr-only md:hidden">Fit the whole scene</span></Button>
        <Button tone="quiet" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(6, z / 1.5))}><ZoomOut className="h-3.5 w-3.5" aria-hidden /></Button>
        <Button tone="quiet" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(240, z * 1.5))}><ZoomIn className="h-3.5 w-3.5" aria-hidden /></Button>
      </div>
      <div ref={scroller} className="relative min-h-0 flex-1 overflow-auto">
        <div className="relative min-w-full" style={{ width: HEAD + width, height: TOP + project.performers.length * ROW + (curved ? LANE + 34 : 0) }}>
          {/* Ruler */}
          <div
            className="sticky top-0 z-20 h-6 cursor-ew-resize touch-none border-b border-[#FFF1D6]/15 bg-[#1C2040]"
            role="slider" tabIndex={0} aria-label="Playhead" aria-valuemin={0} aria-valuemax={Math.round(end)} aria-valuenow={Math.round(player.position)}
            onPointerDown={(e) => { scrubbing.current = true; e.currentTarget.setPointerCapture(e.pointerId); player.seek(at(e)); }}
            onPointerMove={(e) => scrubbing.current && player.seek(at(e))}
            onPointerUp={() => { scrubbing.current = false; }}
            onKeyDown={(e) => {
              const by = e.key === "ArrowLeft" ? -0.5 : e.key === "ArrowRight" ? 0.5 : 0;
              if (by) { e.preventDefault(); player.seek(player.position + by); }
            }}
          >
            {Array.from({ length: Math.ceil(span / step) }, (_, i) => (
              <span key={i} className="pointer-events-none absolute top-1 border-l border-[#FFF1D6]/30 pl-1 text-[11px] tabular-nums text-[#FFF1D6]/65" style={{ left: HEAD + i * step * zoom }}>{i * step}s</span>
            ))}
            {project.loop && <span className="pointer-events-none absolute bottom-0 h-1.5 bg-[#54D6A5]" style={{ left: HEAD + project.loop.start * zoom, width: (project.loop.end - project.loop.start) * zoom }} />}
            {cues.map((r) => <span key={r.event.id} title={`${r.event.name}, ${r.why}`} className="pointer-events-none absolute bottom-0 h-2 w-2 -translate-x-1 rotate-45 bg-[#FFCA58]" style={{ left: HEAD + r.at! * zoom }} />)}
            {project.markers.map((m) => (
              <button
                key={m.id} type="button" title={`${m.label}. Double-click or press Delete to remove.`} aria-label={`Go to ${m.label}`}
                className="absolute top-0 h-6 w-2 -translate-x-1 bg-[#9B78FF] before:absolute before:inset-y-0 before:-inset-x-2" style={{ left: HEAD + m.at * zoom }}
                onPointerDown={(e) => e.stopPropagation()} onClick={() => player.seek(m.at)}
                onDoubleClick={() => studio.edit((p) => ({ ...p, markers: p.markers.filter((k) => k.id !== m.id) }))}
                onKeyDown={(e) => { if (e.key === "Delete" || e.key === "Backspace") { e.stopPropagation(); studio.edit((p) => ({ ...p, markers: p.markers.filter((k) => k.id !== m.id) })); } }}
              />
            ))}
          </div>
          {/* Camera */}
          <div className="absolute flex w-full border-b border-[#FFF1D6]/15 bg-[#0E1020]" style={{ top: RULER, height: TOP - RULER }}>
            <button type="button" disabled={!shots.length} title="Choose a shot for every line. You can change any of them, or undo." onClick={() => { tryShot(null); if (!studio.edit(planShots)) studio.notify("Every line already has its shot."); }} className="sticky left-0 z-10 flex shrink-0 items-center gap-1.5 bg-[#1C2040] px-3 text-left text-xs font-bold text-[#FFCA58] outline-none hover:bg-[#2A2F57] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FFCA58] disabled:text-[#FFF1D6]/40" style={{ width: HEAD }}><Clapperboard className="h-3.5 w-3.5" aria-hidden />Plan camera</button>
            <div className="relative flex-1">
              {shots.map((c, i) => {
                const Icon = SHOT_ICON[c.shot], until = shots[i + 1]?.start ?? c.start + c.duration, wide = Math.max(4, (until - c.start) * zoom - 2), who = project.performers.find((a) => a.id === c.performerId);
                return (
                  <button
                    key={c.id} type="button" aria-haspopup="menu" aria-label={`Camera for ${who?.name} at ${c.start.toFixed(1)} seconds: ${SHOT_NAME[c.shot]}`} title={`${SHOT_NAME[c.shot]}. Press to change.`}
                    className={`absolute inset-y-[3px] flex items-center gap-1 overflow-hidden rounded-[3px] px-1.5 text-[11px] outline-none hover:brightness-125 focus-visible:ring-2 focus-visible:ring-[#FFF1D6] ${c.shot === "auto" ? "bg-[#FFF1D6]/7 text-[#FFF1D6]/60" : "bg-[#9B78FF] font-bold text-[#15172B]"} ${clipId === c.id ? "ring-1 ring-[#FFCA58]" : ""}`}
                    style={{ left: c.start * zoom, width: wide }}
                    onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); studio.select(c.performerId, c.id); tryShot(c.id); setMenu({ x: Math.max(r.left, HEAD), y: r.bottom + 4, clipId: c.id, camera: true }); }}
                  >{wide > 18 && <Icon className="h-3 w-3 shrink-0" aria-hidden />}{wide > 74 && <span className="truncate">{SHOT_NAME[c.shot]}</span>}</button>
                );
              })}
            </div>
          </div>
          {project.performers.map((a, row) => (
            <div key={a.id} className={`absolute flex w-full border-b border-[#FFF1D6]/8 ${performerId === a.id ? "bg-[#FFF1D6]/7" : row % 2 ? "bg-[#FFF1D6]/[0.025]" : ""}`} style={{ top: TOP + row * ROW, height: ROW }}>
              <button type="button" onClick={() => studio.select(a.id)} className={`sticky left-0 z-10 shrink-0 bg-[#1C2040] px-3 text-left text-xs font-bold outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FFCA58] ${a.mute ? "text-[#FFF1D6]/55" : ""}`} style={{ width: HEAD }}>
                <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: a.color, opacity: a.mute ? 0.35 : 1 }} aria-hidden /><span className="truncate">{a.name}</span></span>
                <span data-level={a.id} aria-hidden className="mt-1.5 block h-[3px] overflow-hidden rounded-full bg-[#0E1020]"><span className="block h-full origin-left" style={{ background: a.color, transform: "scaleX(var(--level, 0))" }} /></span>
              </button>
              <div className="relative flex-1" style={{ backgroundImage: "linear-gradient(90deg, #FFF1D60d 1px, transparent 1px)", backgroundSize: `${step * zoom}px 100%` }} onPointerDown={() => studio.select(a.id)}>
                {project.clips.filter((c) => c.performerId === a.id).map((c) => (
                  <ClipView key={c.id} clip={c} performer={a} asset={c.assetId ? project.assets[c.assetId]?.duration : undefined} zoom={zoom} selected={clipId === c.id || also.includes(c.id)} onMenu={(x, y) => { if (!studio.picked().includes(c.id)) studio.select(c.performerId, c.id); setMenu({ x, y, clipId: c.id }); }} task={tasks[c.id]?.state} onBegin={begin} onMove={drive} onEnd={() => { drag.current = null; }} />
                ))}
              </div>
            </div>
          ))}
          {curved && <div className="absolute w-full" style={{ top: TOP + project.performers.length * ROW }}><Curves key={curved.id} project={project} performer={curved} zoom={zoom} head={HEAD} width={width} /></div>}
          <div ref={head} className="pointer-events-none absolute left-0 top-0 z-10 h-full w-px bg-[#FFF1D6]"><span className="absolute -left-1 top-0 h-2.5 w-2.5 bg-[#FFF1D6]" /></div>
        </div>
      </div>
      {menu && <ClipMenu at={menu} project={project} onClose={() => setMenu(null)} />}
    </section>
  );
}

const ClipView = React.memo(function ClipView({ clip: c, performer: a, asset, zoom, selected, task, onMenu, onBegin, onMove, onEnd }: {
  clip: Clip; performer: Performer; asset?: number; zoom: number; selected: boolean; task?: string; onMenu: (x: number, y: number) => void;
  onBegin: (e: React.PointerEvent, c: Clip, mode: Drag["mode"]) => void; onMove: (e: React.PointerEvent) => void; onEnd: () => void;
}) {
  const width = Math.max(6, c.duration * zoom);
  return (
    <div
      role="button" tabIndex={0} aria-label={`${a.name}: ${c.text || "imported sound"}, starts at ${c.start.toFixed(1)} seconds${c.locked ? ", locked" : ""}`} aria-pressed={selected}
      className={`absolute inset-y-1 cursor-grab touch-none overflow-hidden rounded-[5px] outline-none transition-shadow hover:brightness-110 focus-visible:ring-2 focus-visible:ring-[#FFF1D6] ${selected ? "shadow-lg ring-2 ring-[#FFCA58]" : ""} ${a.mute ? "opacity-35" : ""} ${task === "failed" ? "ring-2 ring-[#E4414C]" : ""}`}
      style={{ left: c.start * zoom, width, background: c.assetId ? `linear-gradient(${a.color}80 0 16px, ${a.color}38 16px)` : `${a.color}12`, border: `1px ${c.assetId && !c.stale ? "solid" : "dashed"} ${a.color}` }}
      onPointerDown={(e) => onBegin(e, c, "move")} onPointerMove={onMove} onPointerUp={onEnd} onPointerCancel={onEnd}
      onContextMenu={(e) => { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); onMenu(e.clientX || r.left + 8, e.clientY || r.bottom); }}
      onKeyDown={(e) => {
        const by = e.key === "ArrowLeft" ? -0.1 : e.key === "ArrowRight" ? 0.1 : 0;
        if (e.key === "Enter") { if (e.shiftKey) studio.also(c.id); else studio.select(a.id, c.id); }
        if (by) { e.preventDefault(); const group = studio.picked(); studio.edit((p) => (group.length > 1 && group.includes(c.id) ? shift(p, p.clips.filter((k) => group.includes(k.id)), by) : moveClip(p, c.id, c.start + by)), `nudge:${c.id}`); }
      }}
    >
      {c.assetId && asset && <Wave clip={c} rate={c.rate * a.rate} source={asset} width={width} color={a.color} />}
      <span className="pointer-events-none absolute left-1.5 top-0 max-w-full truncate text-[11px] leading-4 text-[#FFF1D6] [text-shadow:0_1px_2px_#0008]">{c.locked && <Lock className="mr-1 inline h-2.5 w-2.5" aria-hidden />}{task === "working" ? "Performing…" : task === "queued" ? "Waiting…" : c.text}</span>
      {selected && width > 44 && (["fadeIn", "fadeOut"] as const).map((k) => (
        <span
          key={k} data-fade={k} title={k === "fadeIn" ? "Drag to fade in" : "Drag to fade out"} className="absolute bottom-0.5 z-10 h-3 w-3 cursor-ew-resize rounded-full border-2 border-[#15172B] bg-[#FFCA58]"
          style={{ [k === "fadeIn" ? "left" : "right"]: Math.min(width / 2 - 12, Math.max(7, c[k] * zoom - 6)) }}
          onPointerDown={(e) => onBegin(e, c, k)} onPointerMove={onMove} onPointerUp={onEnd} onPointerCancel={onEnd}
        />
      ))}
      <span className="absolute inset-y-0 left-0 w-1.5 cursor-ew-resize" onPointerDown={(e) => onBegin(e, c, "start")} onPointerMove={onMove} onPointerUp={onEnd} />
      <span className="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize" onPointerDown={(e) => onBegin(e, c, "end")} onPointerMove={onMove} onPointerUp={onEnd} />
    </div>
  );
});

/** Drawn from the clip's own samples, trimmed and faded exactly as it will be heard. */
function Wave({ clip: c, rate, source, width, color }: { clip: Clip; rate: number; source: number; width: number; color: string }) {
  const ready = peaks(c.assetId!);
  const path = useMemo(() => {
    if (!ready) return "";
    const n = Math.min(500, Math.ceil(width / 2));
    let top = "";
    let bottom = "";
    for (let i = 0; i <= n; i += 1) {
      const t = (i / n) * c.duration;
      const s = c.loop ? (t * rate) % source : c.offset + t * rate;
      const fade = Math.min(1, c.fadeIn ? t / c.fadeIn : 1, c.fadeOut ? (c.duration - t) / c.fadeOut : 1);
      const h = Math.min(0.5, (ready[Math.floor((s / source) * ready.length)] ?? 0) * 0.55 * c.gain * Math.max(0, fade));
      top += `L${i} ${(0.68 - h * 0.6).toFixed(3)}`;
      bottom = `L${i} ${(0.68 + h * 0.6).toFixed(3)}` + bottom;
    }
    return { d: `M0 .68${top}${bottom}Z`, n };
  }, [ready, width, c.duration, c.offset, c.loop, c.gain, c.fadeIn, c.fadeOut, rate, source]);
  if (!path) return null;
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${path.n} 1`} preserveAspectRatio="none" aria-hidden>
      <path d={path.d} fill={color} />
    </svg>
  );
}
