"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Clapperboard, ClipboardCheck, Download, ImageDown, History, Keyboard, Pause, Play, Redo2, Sparkles, Square, Undo2, Users, Video } from "lucide-react";
import { Button, inputClass, Modal } from "@/lib/components/ui";
import { player } from "@/lib/audio/player";
import { patchPerformer } from "@/lib/project/edit";
import { snapshotsOf, type Snapshot } from "@/lib/project/db";
import { X, Z, clamp } from "@/lib/project/schema";
import { studio, useStudio } from "@/lib/project/store";
import { setClean, setCurtain, tryShot, useCurtain, useShot } from "@/lib/stage/curtain";
import { CastPanel } from "./CastPanel";
import { download, fileName } from "@/lib/project/files";
import { keepGlimpse, poster } from "@/lib/stage/still";
import { SceneCheck, useFindings } from "./SceneCheck";
import { StoryPanel } from "./StoryPanel";
import { DirectorBar } from "./DirectorBar";
import { ExportDialog } from "./ExportDialog";
import { Inspector } from "./Inspector";
import { Realities } from "./Realities";
import { Timeline, timelineActions } from "./Timeline";
import { useTimelineHeight } from "./useTimelineHeight";
import { WatchBar } from "./WatchBar";

const StudioStage = dynamic(async () => {
  const [stage, paint] = await Promise.all([import("@/lib/stage/StudioStage"), import("@/lib/stage/textures")]);
  await paint.prepareSurfaces();
  return stage;
}, {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-[#FFF1D6]/60">Building the set…</div>,
});

type Tab = "cast" | "timeline" | "details";
const SHORTCUTS = [
  ["Space", "Play or pause"], ["F", "Watch the show full screen"], ["S", "Split the selected clip at the playhead"], ["M", "Mute the selected performer"],
  ["Arrow keys", "Nudge the focused clip by a tenth of a second"], ["Delete", "Remove the selected clips. Add Shift to close the gap too"], ["[ and ]", "Cut the clip's start or end to the playhead"], ["I and O", "Set where the loop starts and ends"], ["Up and Down", "Jump to the previous or next edit"], ["⌘ or Ctrl + D", "Duplicate the selected clips"], ["Shift + click", "Pick several clips"], ["⌘ or Ctrl + A", "Pick every clip"], ["Right-click", "Clip menu, with the camera shots"],
  ["⌘ or Ctrl + Z", "Undo. Add Shift to redo"], ["⌘ or Ctrl + scroll", "Zoom the timeline"], ["Escape", "Clear the selection, or leave the show"],
] as const;

export function Studio({ projectId }: { projectId: string }) {
  const s = useStudio();
  const { project } = s;
  const [tab, setTab] = useState<Tab>("timeline");
  const [left, setLeft] = useState<"cast" | "story">("cast");
  const [watching, setWatching] = useState(false);
  const [keys, setKeys] = useState(false);
  const [checking, setChecking] = useState(false);
  const found = useFindings(project);
  // Trying a shot is asking the camera to move.
  const trying = useShot((t) => t.clipId);
  useEffect(() => { if (trying) setFollow(true); }, [trying]);
  useEffect(() => { setClean(watching); return () => setClean(false); }, [watching]);
  // A moment after the last change, for the cards in Projects. Not while it plays: the camera is on somebody's face then.
  const quiet = !s.playing && !watching;
  useEffect(() => (project && quiet ? keepGlimpse(project.id) : undefined), [project, quiet]);
  const size = useTimelineHeight();
  const root = useRef<HTMLElement>(null);
  const [exporting, setExporting] = useState(false);
  const [versions, setVersions] = useState<Snapshot[] | null>(null);
  const open = useCurtain((c) => c.open);
  const [still, setStill] = useState(false);
  const [follow, setFollow] = useState(true);
  useEffect(() => { setFollow(localStorage.getItem("vv-follow") !== "off"); studio.setAdvanced(localStorage.getItem("vv-advanced") === "on"); }, []);

  const watch = useCallback((on: boolean) => {
    tryShot(null);
    setWatching(on);
    if (on) {
      studio.select(null);
      setFollow(true);
      // Full screen is a bonus: the show fills the window without it.
      void root.current?.requestFullscreen?.().catch(() => {});
    } else {
      player.pause();
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      setFollow(localStorage.getItem("vv-follow") !== "off");
      if (location.hash) history.replaceState(null, "", location.pathname);
    }
  }, []);
  // Leaving full screen with the browser's own Escape leaves the show too.
  useEffect(() => {
    const left = () => { if (!document.fullscreenElement) watch(false); };
    document.addEventListener("fullscreenchange", left);
    return () => document.removeEventListener("fullscreenchange", left);
  }, [watch]);
  useEffect(() => { if (location.hash === "#watch") setWatching(true); }, []);

  useEffect(() => {
    void studio.checkLive();
    void studio.open(projectId);
    setCurtain(false, true);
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
        : cmd && key === "a" ? studio.selectAll
        : cmd ? null
        : key === "delete" || key === "backspace" ? (e.shiftKey ? timelineActions.ripple : timelineActions.remove)
        : key === "i" || key === "o" ? () => timelineActions.bound(key === "i" ? "start" : "end")
        : key === "[" || key === "]" ? () => timelineActions.trim(key === "[" ? "start" : "end")
        : (key === "arrowup" || key === "arrowdown") && !e.defaultPrevented && (el === document.body || el.closest('[aria-label="Timeline"]')) ? () => timelineActions.jump(key === "arrowdown" ? 1 : -1)
        : key === "s" ? timelineActions.split
        : key === "f" ? () => watch(!root.current?.dataset.watching)
        : key === "?" ? () => setKeys(true)
        : key === "escape" ? () => (root.current?.dataset.watching ? watch(false) : studio.select(null))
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
  }, [watch]);

  if (s.loadError) {
    return (
      <main className="grid min-h-dvh place-items-center p-6 text-center">
        <div className="space-y-4">
          <h1 className="font-display text-2xl font-bold">This project did not open</h1>
          <p className="max-w-md text-[#FFF1D6]/75">{s.loadError}</p>
          <Link href="/projects" className="inline-block p-2 font-bold text-[#FFCA58] underline">See your projects</Link>
        </div>
      </main>
    );
  }
  if (!project) return <main className="grid min-h-dvh place-items-center text-[#FFF1D6]/60">Opening…</main>;

  const show = (t: Tab) => (tab === t ? "" : "max-lg:hidden");
  return (
    <main ref={root} data-watching={watching || undefined} className="grid h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] overflow-hidden">
      <header className="flex items-center gap-x-1 min-[1400px]:gap-x-3 border-b border-[#FFF1D6]/10 bg-[#1C2040] px-3 py-1.5">
        <h1 className="sr-only">Scene editor</h1>
        <Link href="/projects" className="relative font-display before:absolute before:-inset-2.5 text-lg font-extrabold text-[#FFCA58]" aria-label="VOCALVERSE projects">V<span className="hidden lg:inline">OCALVERSE</span></Link>
        <input
          aria-label="Project name" className={`${inputClass} w-20 min-w-0 max-w-72 flex-[4] border-transparent bg-transparent font-bold`} value={project.name} maxLength={80}
          onChange={(e) => studio.edit((p) => ({ ...p, name: e.target.value || " " }), "name")} onBlur={(e) => !e.target.value.trim() && studio.edit((p) => ({ ...p, name: "Untitled world" }), "name")}
        />
        <span className={`hidden text-xs lg:inline ${s.saving === "failed" ? "text-[#FF8B92]" : "text-[#FFF1D6]/60"}`} role="status">{{ saved: "Saved", saving: "Saving…", failed: "Not saved" }[s.saving]}</span>
        <span className="hidden flex-1 sm:block" />
        <Button tone="quiet" aria-label="Undo" disabled={!s.past.length} onClick={studio.undo}><Undo2 className="h-4 w-4" aria-hidden /></Button>
        <Button tone="quiet" aria-label="Redo" disabled={!s.future.length} onClick={studio.redo}><Redo2 className="h-4 w-4" aria-hidden /></Button>
        <Button tone="main" className="min-w-20" onClick={() => void studio.toggle()}>{s.playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}{s.playing ? "Pause" : "Play"}</Button>
        <Button tone="quiet" aria-label="Stop and return to start" onClick={studio.stop}><Square className="h-4 w-4" aria-hidden /></Button>
        <Button className="max-sm:px-1.5" title="Watch the show full screen (F)" onClick={() => watch(true)}><Clapperboard className="h-4 w-4" aria-hidden /><span className="max-[1399px]:sr-only">Watch</span></Button>
        <Button tone="quiet" className="max-sm:hidden" title="Look for missing voices, people talking over each other and long silences" onClick={() => setChecking(true)}><ClipboardCheck className="h-4 w-4" aria-hidden /><span className="max-[1399px]:sr-only">Check</span>{found.length > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[#FFCA58] px-1 text-[11px] text-[#15172B]">{found.length}<span className="sr-only"> things to look at</span></span>}</Button>
        <Button tone="quiet" className="max-sm:hidden" disabled={!project.clips.length} title="Even out the voices, fit the sound to the place, grade the picture and plan the camera. Free, and one undo." onClick={() => void studio.polish()}><Sparkles className="h-4 w-4" aria-hidden /><span className="max-[1399px]:sr-only">Polish</span></Button>
        <Button tone="quiet" className="max-md:hidden" aria-pressed={s.advanced} title={s.advanced ? "Hide curves, events and fine controls" : "Show curves, events and fine controls"} onClick={() => studio.setAdvanced(!s.advanced)}>{s.advanced ? "Fewer controls" : "All controls"}</Button>
        <Button tone="quiet" className="max-lg:hidden" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)" onClick={() => setKeys(true)}><Keyboard className="h-4 w-4" aria-hidden /></Button>
        <Button tone="quiet" className="max-sm:px-1.5" aria-label="Saved snapshots" onClick={() => void snapshotsOf(project.id).then(setVersions)}><History className="h-4 w-4 min-[1400px]:hidden" aria-hidden /><span className="max-[1399px]:hidden">Snapshots</span></Button>
        <Button onClick={() => setExporting(true)}><Download className="h-4 w-4" aria-hidden /><span className="max-lg:sr-only">Export</span></Button>
      </header>

      <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,5fr)_auto_auto_minmax(0,6fr)] lg:grid-cols-[15rem_minmax(0,1fr)_18rem] lg:grid-rows-[minmax(0,1fr)_auto_var(--timeline)]" style={{ "--timeline": size.css } as React.CSSProperties}>
        <div className={`min-h-0 overflow-hidden border-[#FFF1D6]/10 bg-[#1A1D38] max-lg:row-start-4 lg:row-span-2 lg:border-r ${show("cast")}`}><div className="flex h-full flex-col">
          <div role="tablist" aria-label="Cast or story" className="flex gap-4 border-b border-[#FFF1D6]/10 px-3">
            {(["cast", "story"] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={left === t} onClick={() => setLeft(t)} className={`-mb-px min-h-9 border-b-2 text-sm font-bold ${left === t ? "border-[#FFCA58] text-[#FFCA58]" : "border-transparent text-[#FFF1D6]/70"}`}>{t === "cast" ? "Performers" : "Story"}</button>)}
          </div>
          <div className="min-h-0 flex-1">{left === "cast" ? <CastPanel project={project} /> : <StoryPanel project={project} />}</div>
        </div></div>
        <div className={watching ? "fixed inset-0 z-40 bg-[#0E1020]" : "relative min-h-0 min-w-0 max-lg:row-start-1 lg:col-start-2 lg:row-start-1"}>
          {!watching && <Realities project={project} />}
          <StudioStage
            project={project} selected={s.performerId} reducedMotion={still} follow={follow} onSelect={(id) => studio.select(id)}
            onMove={(id, x, z) => studio.edit((p) => id === "listener" ? { ...p, listener: { x: clamp(x, X.min, X.max), z: clamp(z, Z.min, 6) } } : patchPerformer(p, id, { x, z }), `move:${id}`)}
          />
          {watching && <WatchBar project={project} onClose={() => watch(false)} />}
          {!watching && project.performers.length > 0 && (
            <button
              type="button" onClick={() => setCurtain(!open)} title={open ? "Show the things again" : "See who is behind the voices"}
              className={`absolute bottom-2 left-2 z-10 inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFF1D6] sm:left-1/2 sm:-translate-x-1/2 ${open ? "bg-[#1C2040]/90 text-[#FFF1D6] hover:bg-[#1C2040]" : "bg-[#FFCA58] text-[#15172B] shadow-lg hover:bg-[#ffd985]"}`}
            >
              <Users className="h-4 w-4" aria-hidden />{open ? "Hide the cast" : "Reveal the cast"}
            </button>
          )}
          {!watching && (
            <Button className="absolute bottom-2 left-2 z-10 max-sm:hidden" title="Save the stage as a 1920 × 1080 picture" onClick={() => void poster(project.name.trim()).then((b) => { download(b, `${fileName(project.name)}.png`); studio.notify("Picture saved."); }, (e: Error) => studio.notify(e.message, true))}>
              <ImageDown className="h-4 w-4" aria-hidden />Save picture
            </Button>
          )}
          {!watching && !still && (
            <Button aria-pressed={follow} title="The camera turns to whoever is speaking" className={`absolute bottom-2 right-2 z-10 ${follow ? "" : "opacity-60"}`} onClick={() => { setFollow(!follow); localStorage.setItem("vv-follow", follow ? "off" : "on"); }}>
              <Video className="h-4 w-4" aria-hidden />{follow ? "Follows voices" : "Camera stays"}
            </Button>
          )}
        </div>
        <div className="max-lg:row-start-2 lg:col-start-2 lg:row-start-2"><DirectorBar /></div>
        <div role="tablist" aria-label="Panels" className="flex border-t border-[#FFF1D6]/10 bg-[#1A1D38] max-lg:row-start-3 lg:hidden">
          {(["timeline", "cast", "details"] as Tab[]).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`flex-1 py-2.5 text-sm font-bold capitalize ${tab === t ? "border-b-2 border-[#FFCA58] text-[#FFCA58]" : "text-[#FFF1D6]/65"}`}>{t}</button>
          ))}
        </div>
        <div className={`min-h-0 overflow-y-auto border-[#FFF1D6]/10 bg-[#1A1D38] max-lg:row-start-4 lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:border-l ${show("details")}`}><Inspector project={project} /></div>
        <div className={`min-h-0 border-t border-[#FFF1D6]/10 max-lg:row-start-4 relative lg:col-span-3 lg:row-start-3 ${show("timeline")}`}>{size.handle}<Timeline project={project} /></div>
      </div>

      <ExportDialog project={project} open={exporting} onClose={() => setExporting(false)} />
      <SceneCheck project={project} open={checking} onClose={() => setChecking(false)} />
      <Modal title="Keyboard shortcuts" open={keys} onClose={() => setKeys(false)}>
        <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-5 gap-y-2.5 text-sm">
          {SHORTCUTS.map(([k, does]) => <React.Fragment key={k}><dt><kbd className="rounded border border-[#FFF1D6]/30 bg-[#0E1020] px-2 py-0.5 font-sans text-xs font-bold">{k}</kbd></dt><dd>{does}</dd></React.Fragment>)}
        </dl>
      </Modal>
      <Modal title="Snapshots" open={versions !== null} onClose={() => setVersions(null)}>
        <ul className="divide-y divide-[#FFF1D6]/10">
          {versions?.map((v) => (
            <li key={v.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span><b>{v.label}</b><br /><span className="text-xs text-[#FFF1D6]/60">{new Date(v.at).toLocaleString()}, {v.project.clips.length} clips</span></span>
              <Button onClick={() => { studio.restore(v.project); setVersions(null); }}>Bring back</Button>
            </li>
          ))}
          {versions?.length === 0 && <li className="py-2 text-sm text-[#FFF1D6]/70">No snapshots yet. Save one from the Scene panel.</li>}
        </ul>
      </Modal>
    </main>
  );
}
