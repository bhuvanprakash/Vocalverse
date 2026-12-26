"use client";

import React, { useRef, useState } from "react";
import { Button, Select } from "@/lib/components/ui";
import { player } from "@/lib/audio/player";
import { laneOf, PARAM_INFO, setLane, valueAt } from "@/lib/project/automation";
import { PARAMS, projectEnd, type Param, type Performer, type Point, type Project } from "@/lib/project/schema";
import { studio } from "@/lib/project/store";

export const LANE = 92;
/** Kept outside the project: copying a curve is a gesture, not an edit. */
let copied: { param: Param; points: Point[] } | null = null;

/** One automation curve on the timeline's own time axis. Click the line to add a point, drag to shape it. */
export function Curves({ project, performer: a, zoom, head, width }: { project: Project; performer: Performer; zoom: number; head: number; width: number }) {
  const [param, setParam] = useState<Param>("volume");
  const [picked, setPicked] = useState<number | null>(null);
  const drag = useRef<{ i: number; id: number } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const info = PARAM_INFO[param];
  const points = laneOf(project, a.id, param)?.points ?? [];
  const pad = 8;
  const frac = (v: number) => (info.log ? Math.log(v / info.min) / Math.log(info.max / info.min) : (v - info.min) / (info.max - info.min));
  const unfrac = (f: number) => (info.log ? info.min * (info.max / info.min) ** f : info.min + f * (info.max - info.min));
  const y = (v: number) => pad + (1 - frac(v)) * (LANE - 2 * pad);
  const read = (e: React.PointerEvent): Point => {
    const r = svg.current!.getBoundingClientRect();
    const f = Math.max(0, Math.min(1, 1 - (e.clientY - r.top - pad) / (LANE - 2 * pad)));
    const v = unfrac(f);
    return { t: Math.max(0, Math.round(((e.clientX - r.left) / zoom) * 100) / 100), v: info.log ? Math.round(v) : Math.round(v / info.step) * info.step, smooth: false };
  };
  const write = (next: Point[], key = "") => studio.edit((p) => setLane(p, a.id, param, next), key ? `curve:${a.id}:${param}:${key}` : "");
  const chosen = picked === null ? undefined : points[picked];

  const end = Math.max(projectEnd(project), points[points.length - 1]?.t ?? 0, 1);
  let d = "";
  if (points.length) {
    const n = Math.min(600, Math.ceil(width / 3));
    for (let i = 0; i <= n; i += 1) {
      const t = (i / n) * (width / zoom);
      d += `${i ? "L" : "M"}${(t * zoom).toFixed(1)} ${y(valueAt(points, t)).toFixed(1)}`;
    }
  }

  return (
    <div className="absolute flex w-full border-t border-[#9B78FF]/40 bg-[#0E1020]" style={{ height: LANE + 34 }}>
      <div className="sticky left-0 z-20 flex shrink-0 flex-col gap-1 bg-[#1C2040] p-1.5" style={{ width: head }}>
        <span className="truncate text-xs font-bold">{a.name}</span>
        <Select aria-label="What the curve controls" value={param} options={PARAMS.map((v) => ({ value: v, label: PARAM_INFO[v].label }))} onChange={(v) => { setParam(v); setPicked(null); }} />
        <span className="text-[11px] tabular-nums text-[#FFF1D6]/75">{chosen ? info.show(chosen.v) : points.length ? `${points.length} points` : "No curve yet"}</span>
      </div>
      <div className="relative flex-1">
        <div className="sticky z-10 flex h-[34px] w-max items-center gap-1 px-1" style={{ left: head }}>
          <Button tone="quiet" onClick={() => { const t = Math.round(player.position * 100) / 100; write([...points.filter((q) => q.t !== t), { t, v: points.length ? valueAt(points, t) : info.rest, smooth: false }]); }}>Point at playhead</Button>
          <Button tone="quiet" disabled={!chosen} on={chosen?.smooth} onClick={() => write(points.map((q, i) => (i === picked ? { ...q, smooth: !q.smooth } : q)))}>Smooth</Button>
          <Button tone="quiet" disabled={!chosen} onClick={() => { write(points.filter((_, i) => i !== picked)); setPicked(null); }}>Delete point</Button>
          <Button tone="quiet" disabled={!points.length} onClick={() => { copied = { param, points }; studio.notify(`Copied the ${info.label.toLowerCase()} curve.`); }}>Copy</Button>
          <Button tone="quiet" onClick={() => (copied?.param === param ? write(copied.points) : studio.notify(copied ? `The copied curve is for ${PARAM_INFO[copied.param].label.toLowerCase()}.` : "Copy a curve first.", true))}>Paste</Button>
          <Button tone="quiet" disabled={!points.length} onClick={() => { write([]); setPicked(null); }}>Reset</Button>
        </div>
        <svg
          ref={svg} width={width} height={LANE} className="touch-none" role="group" aria-label={`${info.label} curve for ${a.name}`}
          onPointerDown={(e) => {
            if (e.button !== 0 || (e.target as Element).tagName === "circle") return;
            const q = read(e);
            const next = [...points, q].sort((l, r) => l.t - r.t);
            write(next);
            setPicked(next.indexOf(q));
          }}
        >
          <line x1={0} x2={end * zoom} y1={y(info.rest)} y2={y(info.rest)} stroke="#FFF1D6" strokeOpacity={0.25} strokeDasharray="4 4" />
          {d && <path d={d} fill="none" stroke={a.color} strokeWidth={2} />}
          {points.map((q, i) => (
            <circle
              key={i} cx={q.t * zoom} cy={y(q.v)} r={picked === i ? 7 : 5} fill={picked === i ? "#FFCA58" : a.color} stroke="#15172B" strokeWidth={1.5} className="cursor-grab outline-none focus-visible:stroke-[#FFF1D6]"
              tabIndex={0} role="slider" aria-label={`Point ${i + 1} at ${q.t.toFixed(1)} seconds`} aria-valuemin={info.min} aria-valuemax={info.max} aria-valuenow={q.v} aria-valuetext={info.show(q.v)}
              onFocus={() => setPicked(i)}
              onPointerDown={(e) => { e.stopPropagation(); setPicked(i); drag.current = { i, id: e.pointerId }; e.currentTarget.setPointerCapture(e.pointerId); }}
              onPointerMove={(e) => {
                if (drag.current?.id !== e.pointerId) return;
                const at = drag.current.i;
                const to = read(e);
                // A point stays between its neighbours, so dragging can never reorder the curve.
                const t = Math.max((points[at - 1]?.t ?? -0.01) + 0.01, Math.min((points[at + 1]?.t ?? 301) - 0.01, to.t));
                write(points.map((k, n) => (n === at ? { ...k, t, v: to.v } : k)), String(at));
              }}
              onPointerUp={() => { drag.current = null; }}
              onKeyDown={(e) => {
                const step = info.log ? q.v * 0.1 : info.step;
                const by = { ArrowUp: [0, step], ArrowDown: [0, -step], ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0] }[e.key];
                if (e.key === "Delete" || e.key === "Backspace") {
                  e.stopPropagation();
                  write(points.filter((_, n) => n !== i));
                  setPicked(null);
                }
                if (!by) return;
                e.preventDefault();
                write(points.map((k, n) => (n === i ? { ...k, t: Math.max(0, k.t + by[0]), v: k.v + by[1] } : k)), String(i));
              }}
            />
          ))}
        </svg>
      </div>
    </div>
  );
}
