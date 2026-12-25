"use client";

import React, { useCallback, useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Subtitles } from "lucide-react";
import { SiteNav } from "@/lib/components/SiteNav";
import { Prologue } from "@/lib/components/Prologue";
import { Mixer } from "@/lib/components/Mixer";
import { CastCard } from "@/lib/components/CastCard";
import { Director } from "@/lib/components/Director";
import { showConductor } from "@/lib/audio/conductor";
import { vocalEngine } from "@/lib/audio/engine";
import { primeLiveFoley } from "@/lib/audio/liveCast";
import { TAKES_MANIFEST, transport, useShowStore } from "@/lib/store/show";

const Stage = dynamic(() => import("@/lib/components/Stage").then((m) => m.Stage), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-[#15172B]" aria-hidden="true" />,
});

export default function HomePage() {
  const state = useShowStore();
  const missingCount = Math.max(0, state.actors.length - TAKES_MANIFEST.approved.length);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    state.setReducedMotion(mq.matches);
    const listener = (ev: MediaQueryListEvent) => state.setReducedMotion(ev.matches);
    mq.addEventListener("change", listener);
    return () => {
      mq.removeEventListener("change", listener);
      vocalEngine.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEnter = useCallback(async () => {
    const unlocked = await vocalEngine.unlock();
    state.setAudioUnlocked(unlocked);
    if (TAKES_MANIFEST.approved.length > 0) {
      await Promise.all(
        TAKES_MANIFEST.approved.map((take) => vocalEngine.loadBuffer(take.id, take.url))
      );
    } else {
      const live = await primeLiveFoley();
      if (live.ok > 0) {
        for (const actor of state.actors) {
          if (actor.id === "thunder" || actor.id === "wind") continue;
          state.updateActor(actor.id, { source: "live" });
        }
        state.setMode("live");
        state.setStatusMessage(
          live.fail
            ? `Cued voices ${live.ok}. ${live.errors[0] ?? ""}`
            : "Live Bulbul on cue — rain, then clock, then the station, then the announcement."
        );
      } else {
        state.setStatusMessage(live.errors[0] ?? "Silent rehearsal. Live TTS did not return audio.");
      }
    }
    showConductor.reset();
    vocalEngine.syncMix(useShowStore.getState().actors);
    transport.enter();
    state.syncTransport(transport.snapshot());
    if (useShowStore.getState().mode === "live") {
      state.setMode("live");
    }
  }, [state]);

  const handleSkipToStage = useCallback(() => {
    showConductor.reset();
    transport.enter();
    transport.reveal();
    const snap = transport.snapshot();
    state.syncTransport(snap);
    showConductor.follow(snap, useShowStore.getState().actors, transport.getCues());
  }, [state]);

  const handleTick = useCallback(
    (dt: number) => {
      const snap = transport.tick(dt);
      state.syncTransport(snap);
      showConductor.follow(snap, useShowStore.getState().actors, transport.getCues());
    },
    [state]
  );

  const selected = state.actors.find((a) => a.id === state.selectedActor) ?? null;

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#15172B] text-[#FFF1D6]">
      {state.act === "blackout" && (
        <Prologue
          mode={state.mode}
          captionsEnabled={state.captionsEnabled}
          masterVolume={state.masterVolume}
          missingCount={missingCount}
          onToggleCaptions={() => state.setCaptionsEnabled(!state.captionsEnabled)}
          onVolumeChange={(v) => state.setMasterVolume(v)}
          onEnter={handleEnter}
          onSkipToStage={handleSkipToStage}
        />
      )}

      {/* Minimal top theatre bar */}
      <header className="absolute top-0 inset-x-0 z-30 flex items-center justify-between px-4 py-3 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2.5">
          <span className="rounded-full bg-[#15172B]/90 border border-[#FFCA58]/35 px-3 py-1 text-[11px] font-black uppercase tracking-[0.2em] text-[#FFCA58]">
            Vocalverse
          </span>
          <span className="hidden sm:inline rounded-full bg-[#15172B]/80 border border-[#9B78FF]/35 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-[#9B78FF]">
            {state.mode === "rehearsal" ? "Silent rehearsal" : state.mode}
          </span>
        </div>

        <nav className="pointer-events-auto flex items-center gap-2">
          {state.act !== "blackout" && (
            <>
              <SiteNav current="experience" />
              {state.revealed && (
                <Link
                  href="/studio"
                  className="rounded-full border border-[#54D6A5]/40 bg-[#15172B]/80 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-widest text-[#54D6A5]"
                >
                  Open in Studio
                </Link>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => state.setCaptionsEnabled(!state.captionsEnabled)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#FFF1D6]/25 bg-[#15172B]/90 px-3 py-2 text-xs font-bold text-[#FFF1D6] hover:border-[#54D6A5]"
            aria-pressed={state.captionsEnabled}
            aria-label="Toggle captions"
          >
            <Subtitles className="w-3.5 h-3.5 text-[#54D6A5]" aria-hidden="true" />
            <span className="hidden sm:inline">CC</span>
          </button>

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
        </nav>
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
        activeCaptionLabel={state.activeCaptionLabel}
        activeCaptionText={state.activeCaptionText}
        captionsEnabled={state.captionsEnabled}
        reducedMotion={state.reducedMotion}
        onSelectActor={(id) => state.setSelectedActor(id)}
        onTickTransport={handleTick}
        onReveal={() => {
          transport.reveal();
          const snap = transport.snapshot();
          state.syncTransport(snap);
          showConductor.follow(snap, useShowStore.getState().actors, transport.getCues());
        }}
        onSkipToStrike={() => {
          transport.skipToStrike();
          const snap = transport.snapshot();
          state.syncTransport(snap);
          showConductor.follow(snap, useShowStore.getState().actors, transport.getCues());
        }}
        onPauseToggle={() => {
          if (state.paused || !state.playing) transport.resume();
          else transport.pause();
          const snap = transport.snapshot();
          state.syncTransport(snap);
          showConductor.follow(snap, useShowStore.getState().actors, transport.getCues());
        }}
        onReplay={() => {
          showConductor.reset();
          transport.replay();
          const snap = transport.snapshot();
          state.syncTransport(snap);
          showConductor.follow(snap, useShowStore.getState().actors, transport.getCues());
        }}
      />

      {state.revealed && (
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
      )}

      {state.revealed && (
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
      )}
    </main>
  );
}
