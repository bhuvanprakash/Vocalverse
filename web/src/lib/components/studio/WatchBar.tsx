"use client";

import React, { useEffect, useRef, useState } from "react";
import { Pause, Play, Users, X } from "lucide-react";
import { player } from "@/lib/audio/player";
import { clock } from "@/lib/components/ui";
import { projectEnd, type Project } from "@/lib/project/schema";
import { studio, useStudio } from "@/lib/project/store";
import { setCurtain, useCurtain } from "@/lib/stage/curtain";

const round = "grid h-11 w-11 shrink-0 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFF1D6]";

/** The show with nothing else around it. The controls step back while it plays. */
export function WatchBar({ project, onClose }: { project: Project; onClose: () => void }) {
  const playing = useStudio((s) => s.playing);
  const open = useCurtain((c) => c.open);
  const end = projectEnd(project);
  const seek = useRef<HTMLInputElement>(null);
  const time = useRef<HTMLSpanElement>(null);
  const [awake, setAwake] = useState(true);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      if (seek.current) seek.current.value = String(player.position);
      if (time.current) time.current.textContent = `${clock(player.position)} / ${clock(end)}`;
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [end]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const wake = () => { setAwake(true); clearTimeout(timer); timer = setTimeout(() => setAwake(false), 2500); };
    wake();
    for (const e of ["pointermove", "pointerdown", "keydown"]) addEventListener(e, wake);
    return () => { clearTimeout(timer); for (const e of ["pointermove", "pointerdown", "keydown"]) removeEventListener(e, wake); };
  }, []);

  const away = playing && !awake;
  return (
    <section aria-label="Watching" className={`absolute inset-0 z-20 transition-opacity duration-500 motion-reduce:transition-none ${away ? "cursor-none opacity-0 has-[:focus-visible]:opacity-100" : "pointer-events-none"}`} onClick={() => away && setAwake(true)}>
      <div className="pointer-events-auto absolute inset-x-0 top-0 flex items-start justify-between gap-4 bg-gradient-to-b from-[#0E1020]/80 to-transparent p-4 pb-10 sm:p-6 sm:pb-12">
        <h1 className="font-display text-2xl font-extrabold sm:text-3xl">{project.name}</h1>
        <button type="button" aria-label="Back to editing" title="Back to editing (Escape)" onClick={onClose} className={`${round} bg-[#1C2040]/90 hover:bg-[#2A2F57]`}><X className="h-5 w-5" aria-hidden /></button>
      </div>
      <div className="pointer-events-auto absolute inset-x-0 bottom-0 flex items-center gap-3 bg-gradient-to-t from-[#0E1020]/90 to-transparent p-4 pt-12 sm:gap-4 sm:p-6 sm:pt-14">
        <button type="button" aria-label={playing ? "Pause the show" : "Play the show"} onClick={() => void studio.toggle()} className={`${round} !h-14 !w-14 bg-[#FFCA58] text-[#15172B] hover:bg-[#ffd985]`}>{playing ? <Pause className="h-6 w-6" aria-hidden /> : <Play className="h-6 w-6 translate-x-px" aria-hidden />}</button>
        <input ref={seek} type="range" aria-label="Place in the show" className="min-w-0 flex-1 accent-[#FFCA58]" min={0} max={end || 1} step={0.05} defaultValue={0} onInput={(e) => player.seek(Number(e.currentTarget.value))} />
        <span ref={time} className="text-xs tabular-nums max-sm:hidden" />
        {project.performers.length > 0 && <button type="button" onClick={() => setCurtain(!open)} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-[#1C2040]/90 px-4 text-sm font-bold hover:bg-[#2A2F57] focus-visible:outline-2 focus-visible:outline-[#FFF1D6]"><Users className="h-4 w-4" aria-hidden /><span className="max-sm:sr-only">{open ? "Hide the cast" : "Reveal the cast"}</span></button>}
      </div>
    </section>
  );
}
