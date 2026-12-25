"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Download, Pause, Play, Redo2, Square, Undo2 } from "lucide-react";
import { Button, inputClass, Modal } from "@/lib/components/ui";
import { patchPerformer } from "@/lib/project/edit";
import { snapshotsOf, type Snapshot } from "@/lib/project/db";
import { X, Z, clamp } from "@/lib/project/schema";
import { studio, useStudio } from "@/lib/project/store";
import { CastPanel } from "./CastPanel";
import { DirectorBar } from "./DirectorBar";
import { ExportDialog } from "./ExportDialog";
import { Inspector } from "./Inspector";
import { Timeline, timelineActions } from "./Timeline";

const StudioStage = dynamic(() => import("@/lib/stage/StudioStage"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-[#FFF1D6]/60">Building the set…</div>,
});

type Tab = "cast" | "timeline" | "details";

export function Studio({ projectId }: { projectId: string }) {
  const s = useStudio();
  const { project } = s;
  const [tab, setTab] = useState<Tab>("timeline");
  const [exporting, setExporting] = useState(false);
  const [versions, setVersions] = useState<Snapshot[] | null>(null);
  const [still, setStill] = useState(false);

  useEffect(() => {
    void studio.checkLive();
    void studio.open(projectId);
    setStill(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    return () => studio.close();
  }, [projectId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input:not([type=range]):not([type=checkbox]), textarea, select, dialog, [contenteditable]")) return;
      const cmd = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      const run =
        key === " " ? () => void studio.toggle()
        : cmd && key === "z" ? (e.shiftKey ? studio.redo : studio.undo)
        : cmd && key === "d" ? timelineActions.duplicate
        : cmd ? null
        : key === "delete" || key === "backspace" ? timelineActions.remove
        : key === "s" ? timelineActions.split
        : key === "escape" ? () => studio.select(null)
        : key === "m" ? () => {
            const id = useStudio.getState().performerId;
            if (id) studio.edit((p) => patchPerformer(p, id, { mute: !p.performers.find((a) => a.id === id)?.mute }));
          }
        : null;
      if (!run) return;
      // Space on a focused button would also press it.
      e.preventDefault();
      if (el instanceof HTMLElement && key === " ") el.blur();
      run();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (s.loadError) {
    return (
      <main className="grid min-h-dvh place-items-center p-6 text-center">
        <div className="space-y-4">
          <h1 className="font-display text-2xl font-bold">This project did not open</h1>
          <p className="max-w-md text-[#FFF1D6]/75">{s.loadError}</p>
          <Link href="/projects" className="font-bold text-[#FFCA58] underline">See your projects</Link>
        </div>
      </main>
    );
  }
  if (!project) return <main className="grid min-h-dvh place-items-center text-[#FFF1D6]/60">Opening…</main>;

  const show = (t: Tab) => (tab === t ? "" : "max-lg:hidden");
  return (
    <main className="grid h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] overflow-hidden">
      <header className="flex items-center gap-x-1 sm:gap-x-3 border-b border-[#FFF1D6]/10 bg-[#1C2040] px-3 py-1.5">
        <Link href="/projects" className="font-display text-lg font-extrabold text-[#FFCA58]" aria-label="VOCALVERSE projects">V<span className="hidden sm:inline">OCALVERSE</span></Link>
        <input
          aria-label="Project name" className={`${inputClass} w-20 min-w-0 flex-1 sm:flex-none border-transparent bg-transparent font-bold sm:w-56`} value={project.name} maxLength={80}
          onChange={(e) => studio.edit((p) => ({ ...p, name: e.target.value || " " }), "name")} onBlur={(e) => !e.target.value.trim() && studio.edit((p) => ({ ...p, name: "Untitled world" }), "name")}
        />
        <span className={`hidden text-xs sm:inline ${s.saving === "failed" ? "text-[#FF8B92]" : "text-[#FFF1D6]/60"}`} role="status">{{ saved: "Saved", saving: "Saving…", failed: "Not saved" }[s.saving]}</span>
        <span className="hidden flex-1 sm:block" />
        <Button tone="quiet" aria-label="Undo" disabled={!s.past.length} onClick={studio.undo}><Undo2 className="h-4 w-4" aria-hidden /></Button>
        <Button tone="quiet" aria-label="Redo" disabled={!s.future.length} onClick={studio.redo}><Redo2 className="h-4 w-4" aria-hidden /></Button>
        <Button tone="main" className="min-w-20" onClick={() => void studio.toggle()}>{s.playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}{s.playing ? "Pause" : "Play"}</Button>
        <Button tone="quiet" aria-label="Stop and return to start" onClick={studio.stop}><Square className="h-4 w-4" aria-hidden /></Button>
        <Button tone="quiet" className="max-sm:hidden" onClick={() => void snapshotsOf(project.id).then(setVersions)}>Versions</Button>
        <Button onClick={() => setExporting(true)}><Download className="h-4 w-4" aria-hidden /><span className="hidden sm:inline">Export</span><span className="sr-only sm:hidden">Export</span></Button>
      </header>

      <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,5fr)_auto_auto_minmax(0,6fr)] lg:grid-cols-[15rem_minmax(0,1fr)_18rem] lg:grid-rows-[minmax(0,1fr)_auto_minmax(11rem,34%)]">
        <div className={`min-h-0 overflow-hidden border-[#FFF1D6]/10 bg-[#1A1D38] max-lg:row-start-4 lg:row-span-2 lg:border-r ${show("cast")}`}><CastPanel project={project} /></div>
        <div className="relative min-h-0 min-w-0 max-lg:row-start-1 lg:col-start-2 lg:row-start-1">
          <StudioStage
            project={project} selected={s.performerId} reducedMotion={still} onSelect={(id) => studio.select(id)}
            onMove={(id, x, z) => studio.edit((p) => id === "listener" ? { ...p, listener: { x: clamp(x, X.min, X.max), z: clamp(z, Z.min, 6) } } : patchPerformer(p, id, { x, z }), `move:${id}`)}
          />
        </div>
        <div className="max-lg:row-start-2 lg:col-start-2 lg:row-start-2"><DirectorBar /></div>
        <div role="tablist" aria-label="Panels" className="flex border-t border-[#FFF1D6]/10 bg-[#1A1D38] max-lg:row-start-3 lg:hidden">
          {(["timeline", "cast", "details"] as Tab[]).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`flex-1 py-2.5 text-sm font-bold capitalize ${tab === t ? "border-b-2 border-[#FFCA58] text-[#FFCA58]" : "text-[#FFF1D6]/65"}`}>{t}</button>
          ))}
        </div>
        <div className={`min-h-0 overflow-y-auto border-[#FFF1D6]/10 bg-[#1A1D38] max-lg:row-start-4 lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:border-l ${show("details")}`}><Inspector project={project} /></div>
        <div className={`min-h-0 border-t border-[#FFF1D6]/10 max-lg:row-start-4 lg:col-span-3 lg:row-start-3 ${show("timeline")}`}><Timeline project={project} /></div>
      </div>

      <ExportDialog project={project} open={exporting} onClose={() => setExporting(false)} />
      <Modal title="Versions" open={versions !== null} onClose={() => setVersions(null)}>
        <ul className="divide-y divide-[#FFF1D6]/10">
          {versions?.map((v) => (
            <li key={v.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span><b>{v.label}</b><br /><span className="text-xs text-[#FFF1D6]/60">{new Date(v.at).toLocaleString()}, {v.project.clips.length} clips</span></span>
              <Button onClick={() => { studio.restore(v.project); setVersions(null); }}>Bring back</Button>
            </li>
          ))}
          {versions?.length === 0 && <li className="py-2 text-sm text-[#FFF1D6]/70">No versions yet. Save one from the Scene panel.</li>}
        </ul>
      </Modal>
    </main>
  );
}
