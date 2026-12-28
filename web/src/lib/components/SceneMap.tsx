"use client";

import React from "react";
import { clock } from "@/lib/components/ui";
import { projectEnd, type Project } from "@/lib/project/schema";

/** The whole scene at a glance: who speaks when, and which lines still have no voice. While it can play, press anywhere to go there. */
export function SceneMap({ project: p, head, onSeek }: { project: Project; head?: React.Ref<HTMLSpanElement>; onSeek?: (t: number) => void }) {
  const end = projectEnd(p) || 1, cast = p.performers.filter((a) => p.clips.some((c) => c.performerId === a.id));
  if (!cast.length) return null;
  return (
    <div className="relative rounded-md bg-[#0E1020] p-2 focus-within:outline-2 focus-within:outline-[#FFCA58]">
      <div className="relative space-y-[3px]" aria-hidden>
        {cast.map((a) => (
          <div key={a.id} className="relative h-1.5">
            {p.clips.filter((c) => c.performerId === a.id).map((c) => (
              <span key={c.id} className="absolute inset-y-0 rounded-full" style={{ left: `${(c.start / end) * 100}%`, width: `max(4px, calc(${(c.duration / end) * 100}% - 1px))`, ...(c.assetId && !c.stale ? { background: a.color } : { boxShadow: `inset 0 0 0 1px ${a.color}` }) }} />
            ))}
          </div>
        ))}
        {head && <span ref={head} className="absolute -inset-y-1 left-0 w-0.5 bg-[#FFF1D6]" />}
      </div>
      {onSeek && <input type="range" aria-label={`Position in ${p.name}`} min={0} max={end} step={0.1} defaultValue={0} aria-valuetext={clock(0)} onChange={(e) => { e.target.setAttribute("aria-valuetext", clock(Number(e.target.value))); onSeek(Number(e.target.value)); }} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />}
    </div>
  );
}
