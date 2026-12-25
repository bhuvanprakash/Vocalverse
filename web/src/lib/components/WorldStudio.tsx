"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { Clapperboard, Sparkles } from "lucide-react";

const Stage = dynamic(() => import("@/lib/components/Stage").then((m) => m.Stage), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-[#15172B]" aria-hidden="true" />,
});
import { Mixer } from "@/lib/components/Mixer";
import { CastCard } from "@/lib/components/CastCard";
import { Director } from "@/lib/components/Director";
import { SiteNav, type SurfaceId } from "@/lib/components/SiteNav";
import { CastTimeline } from "@/lib/components/CastTimeline";
import { vocalEngine } from "@/lib/audio/engine";
import { buildSceneRecipe, downloadJson, type SceneRecipe } from "@/lib/audio/export";
import { matchLocalCommand } from "@/lib/director/plan";
import { deriveStoryBeats, WORLD_TEMPLATES } from "@/lib/director/briefs";
import { deleteWorld, listWorlds, saveWorld, type SavedWorld } from "@/lib/director/worlds";
import { decodeShare, encodeShare } from "@/lib/director/share";
import { TAKES_MANIFEST, transport, useShowStore } from "@/lib/store/show";
import type { ActorState } from "@/lib/types";

const PLAY_CHIPS = [
  "Promote the pigeon to leading actor",
  "Make the bell an opera diva",
  "Give thunder stage fright",
  "Make it chaos",
  "Make it horror but keep the train cheerful",
] as const;

interface WorldStudioProps {
  surface: Extract<SurfaceId, "studio" | "playground">;
}

export function WorldStudio({ surface }: WorldStudioProps) {
  const state = useShowStore();
  const searchParams = useSearchParams();
  const [brief, setBrief] = useState(WORLD_TEMPLATES[0]?.brief ?? "");
  const [worlds, setWorlds] = useState<SavedWorld[]>([]);
  const [log, setLog] = useState<string[]>([]);
  const selected = state.actors.find((a) => a.id === state.selectedActor) ?? null;
  const beats = useMemo(() => deriveStoryBeats(brief), [brief]);

  useEffect(() => {
    transport.enter();
    transport.reveal();
    state.syncTransport(transport.snapshot());
    setWorlds(listWorlds());
    const token = searchParams.get("w");
    if (token) {
      const decoded = decodeShare(token);
      if (decoded) {
        setBrief(decoded.b);
        const next = state.actors.map((a) => {
          const row = decoded.a.find((p) => p.id === a.id);
          return row ? { ...a, ...row } : a;
        });
        state.hydrateWorld(next, decoded.g, decoded.l);
        state.setStatusMessage("Opened a shared world. Edit any lane without regenerating.");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTick = useCallback(
    (dt: number) => {
      state.syncTransport(transport.tick(dt));
    },
    [state]
  );

  const runBrief = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const patch = matchLocalCommand(trimmed, state.revision + 1, state.genre);
    state.applyPatch(patch);
    setLog((prev) => [`${new Date().toLocaleTimeString()} · ${patch.summary ?? trimmed.slice(0, 72)}`, ...prev].slice(0, 8));
  };

  const copyShareLink = async () => {
    const token = encodeShare({
      b: brief,
      g: state.genre,
      l: state.lighting,
      a: state.actors.map((a) => ({
        id: a.id,
        role: a.role,
        gain: a.gain,
        pan: a.pan,
        rate: a.rate,
        density: a.density,
        mute: a.mute,
        solo: a.solo,
        processed: a.processed,
      })),
    });
    const url = `${window.location.origin}/studio?w=${token}`;
    try {
      await navigator.clipboard.writeText(url);
      state.setStatusMessage("Share link copied. Same mix, no account.");
    } catch {
      state.setStatusMessage(url);
    }
  };

  const persist = () => {
    const saved = saveWorld({
      title: beats.kicker,
      brief,
      genre: state.genre,
      lighting: state.lighting,
      actors: state.actors,
    });
    setWorlds(listWorlds());
    state.setStatusMessage(`Saved “${saved.title}” on this device.`);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key === "Enter") {
        e.preventDefault();
        runBrief(brief);
      }
      if (e.key === "s") {
        e.preventDefault();
        persist();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brief, state.revision]);

  const loadSaved = (world: SavedWorld) => {
    setBrief(world.brief);
    state.hydrateWorld(world.actors, world.genre, world.lighting);
  };

  const exportRecipe = () => {
    const recipe = buildSceneRecipe(
      state.genre,
      state.lighting,
      state.mode,
      state.actors,
      beats.kicker
    );
    downloadJson(`vocalverse-${surface}-recipe.json`, { brief, beats, ...recipe });
  };

  const importRecipe = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as SceneRecipe & { brief?: string };
        if (!parsed.actors || !parsed.genre) throw new Error("missing fields");
        const next: ActorState[] = state.actors.map((a) => {
          const row = parsed.actors.find((p) => p.id === a.id);
          return row ? { ...a, ...row } : a;
        });
        state.hydrateWorld(next, parsed.genre, parsed.lighting);
        if (parsed.brief) setBrief(parsed.brief);
      } catch {
        state.setStatusMessage("Recipe import failed. Need a VOCALVERSE JSON export.");
      }
    };
    reader.readAsText(file);
  };

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#15172B] text-[#FFF1D6]">
      <header className="absolute top-0 inset-x-0 z-30 flex items-center justify-between gap-3 px-4 py-3 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2.5">
          <span className="rounded-full bg-[#15172B]/90 border border-[#FFCA58]/35 px-3 py-1 text-[11px] font-black uppercase tracking-[0.2em] text-[#FFCA58]">
            Vocalverse
          </span>
          <SiteNav current={surface} />
        </div>
        <div className="pointer-events-auto">
          <Mixer
            open={state.mixerOpen}
            actors={state.actors}
            selectedActor={state.selectedActor}
            onToggleOpen={() => state.setMixerOpen(!state.mixerOpen)}
            onSelect={(id) => state.setSelectedActor(id)}
            onUpdate={(id, partial) => state.updateActor(id, partial)}
            onSolo={(id) => state.soloActor(id)}
            onMute={(id) => state.muteActor(id)}
            onReset={() => state.resetActors()}
            onLocalImport={(id, url, key) => state.setActorLocalTake(id, url, key)}
          />
        </div>
      </header>

      <Stage
        act={state.act}
        playing={state.playing}
        paused={state.paused}
        revealed={state.revealed}
        lighting={state.lighting}
        actors={state.actors}
        selectedActor={state.selectedActor}
        activeCaptionActor={state.activeCaptionActor}
        activeCaptionLabel={beats.kicker}
        activeCaptionText={beats.lines[0] ?? state.activeCaptionText}
        captionsEnabled={state.captionsEnabled}
        reducedMotion={state.reducedMotion}
        onSelectActor={(id) => state.setSelectedActor(id)}
        onTickTransport={handleTick}
        onReveal={() => {
          transport.reveal();
          state.syncTransport(transport.snapshot());
        }}
        onSkipToStrike={() => {
          transport.skipToStrike();
          state.syncTransport(transport.snapshot());
        }}
        onPauseToggle={() => {
          if (state.paused || !state.playing) transport.resume();
          else transport.pause();
          state.syncTransport(transport.snapshot());
        }}
        onReplay={() => {
          transport.replay();
          state.syncTransport(transport.snapshot());
        }}
      />

      <Director
        genre={state.genre}
        lighting={state.lighting}
        mode={state.mode}
        revision={state.revision}
        actors={state.actors}
        canUndo={state.canUndo}
        statusMessage={state.statusMessage}
        onApplyPatch={(patch) => state.applyPatch(patch)}
        onUndo={() => state.undo()}
        onStatus={(msg) => state.setStatusMessage(msg)}
      />

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-3 pb-3 sm:px-4">
        <div className="pointer-events-auto mx-auto grid max-w-6xl gap-2 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="rounded-2xl border border-[#FFF1D6]/15 bg-[#15172B]/92 p-3 backdrop-blur">
            <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#9B78FF]">
              {surface === "studio" ? (
                <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {surface === "studio" ? "Direct an entire world with words" : "Ridiculous performances"}
            </p>
            {surface === "studio" && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {WORLD_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    title={tpl.use}
                    onClick={() => {
                      setBrief(tpl.brief);
                      runBrief(tpl.brief);
                    }}
                    className="rounded-full border border-[#FFCA58]/35 px-2.5 py-1 text-[10px] font-semibold text-[#FFCA58] hover:bg-[#FFCA58]/10"
                  >
                    {tpl.title}
                  </button>
                ))}
              </div>
            )}
            <label className="sr-only" htmlFor={`${surface}-brief`}>
              World brief
            </label>
            <textarea
              id={`${surface}-brief`}
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              rows={2}
              className="w-full resize-none rounded-xl border border-[#FFF1D6]/20 bg-[#0e1020] px-3 py-2 text-sm text-[#FFF1D6] outline-none focus:border-[#54D6A5]"
              placeholder={surface === "studio" ? WORLD_TEMPLATES[0]?.brief : PLAY_CHIPS[0]}
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => runBrief(brief)}
                className="rounded-full bg-[#E4414C] px-3 py-1.5 text-xs font-black uppercase tracking-wide text-white"
              >
                Direct the world
              </button>
              <button
                type="button"
                onClick={persist}
                className="rounded-full border border-[#54D6A5]/40 px-3 py-1.5 text-xs font-bold text-[#54D6A5]"
              >
                Save world
              </button>
              <button
                type="button"
                onClick={exportRecipe}
                className="rounded-full border border-[#FFF1D6]/25 px-3 py-1.5 text-xs font-bold"
              >
                Export recipe
              </button>
              <button
                type="button"
                onClick={() => void copyShareLink()}
                className="rounded-full border border-[#9B78FF]/40 px-3 py-1.5 text-xs font-bold text-[#9B78FF]"
              >
                Copy share link
              </button>
              <label className="cursor-pointer rounded-full border border-[#FFF1D6]/25 px-3 py-1.5 text-xs font-bold">
                Import
                <input
                  type="file"
                  accept="application/json"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) importRecipe(file);
                    e.target.value = "";
                  }}
                />
              </label>
              <span className="text-[10px] text-[#FFF1D6]/55">
                {TAKES_MANIFEST.approved.length ? "Approved takes loaded." : "Silent rehearsal — mix still edits and saves."}
              </span>
            </div>
            {surface === "playground" && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {PLAY_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      setBrief(chip);
                      runBrief(chip);
                    }}
                    className="rounded-full border border-[#9B78FF]/40 px-2.5 py-1 text-[10px] font-semibold text-[#9B78FF] hover:bg-[#9B78FF]/15"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}
            <p className="mt-2 text-[11px] leading-relaxed text-[#FFF1D6]/70">{beats.lines.join(" ")}</p>
            <div className="mt-2">
              <CastTimeline
                actors={state.actors}
                selectedActor={state.selectedActor}
                onSelect={(id) => state.setSelectedActor(id)}
              />
            </div>
          </div>

          {surface === "studio" && (
            <aside className="rounded-2xl border border-[#FFF1D6]/12 bg-[#15172B]/92 p-3 backdrop-blur">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#FFCA58]">Saved on this device</p>
              <p className="mt-1 text-[10px] text-[#FFF1D6]/55">Reason to return. Not a cloud account.</p>
              <ul className="mt-2 max-h-40 space-y-1 overflow-auto">
                {worlds.length === 0 && (
                  <li className="text-[11px] text-[#FFF1D6]/45">No saved worlds yet. Direct, then Save.</li>
                )}
                {worlds.map((world) => (
                  <li key={world.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#FFF1D6]/10 px-2 py-1">
                    <button type="button" onClick={() => loadSaved(world)} className="min-w-0 text-left">
                      <span className="block truncate text-xs font-bold">{world.title}</span>
                      <span className="block text-[10px] text-[#9B78FF]">{world.genre}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteWorld(world.id);
                        setWorlds(listWorlds());
                      }}
                      className="text-[10px] text-[#E4414C]"
                    >
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[10px] font-black uppercase tracking-[0.18em] text-[#9B78FF]">Cue log</p>
              <ul className="mt-1 max-h-24 space-y-1 overflow-auto text-[10px] text-[#FFF1D6]/60">
                {log.length === 0 && <li>Direct something. Patches stack. Undo lives in Director.</li>}
                {log.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </aside>
          )}
        </div>
      </div>

      <CastCard
        actor={selected}
        onClose={() => state.setSelectedActor(null)}
        onSolo={() => selected && state.soloActor(selected.id)}
        onMute={() => selected && state.muteActor(selected.id)}
        onToggleProcessed={() =>
          selected && state.updateActor(selected.id, { processed: !selected.processed })
        }
        onRoleChange={(role) => selected && state.updateActor(selected.id, { role })}
      />
    </main>
  );
}
