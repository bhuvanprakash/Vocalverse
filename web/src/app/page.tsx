"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Subtitles } from "lucide-react";
import { SiteNav } from "@/lib/components/SiteNav";
import { Prologue } from "@/lib/components/Prologue";
import { Mixer } from "@/lib/components/Mixer";
import { CastCard } from "@/lib/components/CastCard";
import { Director } from "@/lib/components/Director";
import { decodeShare } from "@/lib/director/share";
import { SoundButton } from "@/lib/components/SoundButton";
import { controls } from "@/lib/audio/controls";
import { wakeVoices } from "@/lib/audio/liveCast";
import { REVEAL_SECONDS } from "@/lib/stage/staging";
import { isRegular, SHOW_TAKES, transport, useShowStore, type CaptionLang } from "@/lib/store/show";

const Stage = dynamic(async () => {
  const [stage, paint] = await Promise.all([import("@/lib/components/Stage"), import("@/lib/stage/textures")]);
  await paint.prepareSurfaces();
  return stage.Stage;
}, {
  ssr: false,
  loading: () => <div className="h-full w-full bg-[#15172B]" aria-hidden="true" />,
});

export default function HomePage() {
  const state = useShowStore();
  const missingCount = Math.max(0, state.actors.length - SHOW_TAKES.filter(isRegular).length);

  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const saveShow = async () => {
    setSaving(true);
    try {
      const { saveShowAsProject } = await import("@/lib/project/fromShow");
      router.push(`/studio/${await saveShowAsProject()}`);
    } catch (err) {
      state.setStatusMessage(err instanceof Error ? err.message : "Could not save this show.");
      setSaving(false);
    }
  };

  // A shared mix opens straight on the revealed stage.
  useEffect(() => {
    const shared = decodeShare(new URLSearchParams(window.location.search).get("w") ?? "");
    if (!shared) return;
    const now = useShowStore.getState();
    now.hydrateWorld(now.actors.map((a) => ({ ...a, ...shared.a.find((r) => r.id === a.id) })), shared.g, shared.l);
    controls.openStage();
  }, []);

  const [liveAvailable, setLiveAvailable] = useState(false);

  useEffect(() => {
    void fetch("/api/speech")
      .then((r) => r.json())
      .then((j: { live?: boolean }) => setLiveAvailable(Boolean(j.live)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    state.setReducedMotion(mq.matches);
    const listener = (ev: MediaQueryListEvent) => state.setReducedMotion(ev.matches);
    mq.addEventListener("change", listener);
    return () => {
      mq.removeEventListener("change", listener);
      controls.leave();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEnter = useCallback(async () => {
    await wakeVoices();
    controls.enter();
  }, []);

  const handleSkipToStage = useCallback(() => {
    void wakeVoices();
    controls.openStage();
  }, []);

  const directing = state.revealed && (state.reducedMotion || state.elapsed - transport.totalDuration >= REVEAL_SECONDS - 0.5);
  const selected = state.actors.find((a) => a.id === state.selectedActor) ?? null;

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#15172B] text-[#FFF1D6]">
      {state.act === "blackout" && (
        <Prologue
          mode={liveAvailable && state.mode === "rehearsal" ? "live" : state.mode}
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
          <span className="hidden sm:inline rounded-full bg-[#15172B]/90 border border-[#FFCA58]/35 px-3 py-1 text-[11px] font-black uppercase tracking-[0.2em] text-[#FFCA58]">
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
          {state.captionsEnabled && state.act !== "blackout" && !state.revealed && (
            <select
              aria-label="Caption language"
              value={state.captionLang}
              onChange={(e) => state.setCaptionLang(e.target.value as CaptionLang)}
              className="rounded-full border border-[#FFF1D6]/25 bg-[#15172B] px-2 py-2 text-xs font-bold"
            >
              <option value="original">As spoken</option>
              <option value="en">English</option>
              <option value="hi">हिन्दी</option>
            </select>
          )}

          {state.act !== "blackout" && <SoundButton />}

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
        onTickTransport={controls.tick}
        onReveal={controls.reveal}
        onSkipToStrike={controls.skipToStrike}
        onPauseToggle={controls.togglePause}
        onReplay={controls.replay}
      />

      {state.revealed && !directing && (
        <button
          type="button"
          onClick={controls.finishReveal}
          className="absolute bottom-20 right-4 z-20 rounded-full border border-[#FFF1D6]/30 bg-[#15172B]/90 px-4 py-2 text-xs font-bold hover:border-[#FFCA58]"
        >
          Skip the reveal
        </button>
      )}

      {directing && (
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
          onStudio={() => void saveShow()}
          saving={saving}
          onStatus={(msg) => state.setStatusMessage(msg)}
        />
      )}

      {/* The mixer holds the same controls, and a phone has no room for both. */}
      {directing && !state.mixerOpen && (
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
