"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Subtitles } from "lucide-react";
import { SiteNav } from "@/lib/components/SiteNav";
import { Prologue } from "@/lib/components/Prologue";
import { Mixer } from "@/lib/components/Mixer";
import { BecomeBar } from "@/lib/components/BecomeBar";
import { CastCard } from "@/lib/components/CastCard";
import { Director } from "@/lib/components/Director";
import { decodeShare } from "@/lib/director/share";
import { speakGuest } from "@/lib/audio/guests";
import type { DirectorPatch } from "@/lib/types";
import { SoundButton } from "@/lib/components/SoundButton";
import { RevealVoice } from "@/lib/components/RevealVoice";
import { vocalEngine } from "@/lib/audio/engine";
import { revealFromShow } from "@/lib/project/fromShow";
import { controls } from "@/lib/audio/controls";
import { wakeVoices } from "@/lib/audio/liveCast";
import { REVEAL_SECONDS } from "@/lib/stage/staging";
import { SHOW_TAKES, transport, useShowStore, type CaptionLang } from "@/lib/store/show";
import { api } from "@/lib/api";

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
  const missingCount = Math.max(0, state.actors.length - new Set(SHOW_TAKES.map((t) => t.actor)).size);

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
    now.hydrateWorld(now.actors.map((a) => ({ ...a, ...shared.a.find((r) => r.id === a.id) })), shared.g, shared.l, shared.s);
    controls.openStage();
  }, []);

  const [reveal, setReveal] = useState<Awaited<ReturnType<typeof revealFromShow>>>(null);
  const [becoming, setBecoming] = useState(false);
  const [liveAvailable, setLiveAvailable] = useState(false);

  useEffect(() => {
    void api("/api/speech")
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

  /** Carries out a direction. Whoever it brought on says hello. */
  const direct = (patch: DirectorPatch) => {
    const before = new Set(useShowStore.getState().scene.guests.map((g) => g.id));
    state.applyPatch(patch);
    const now = useShowStore.getState(), guest = now.scene.guests.filter((g) => !before.has(g.id)).at(-1);
    if (guest) void speakGuest(guest);
    else if (now.guestLine && !now.scene.guests.some((g) => g.id === now.guestLine!.id)) now.setGuestLine(null);
  };

  const directing = state.revealed && (state.reducedMotion || state.elapsed - transport.totalDuration >= REVEAL_SECONDS - 0.5);
  // The show waits while somebody is being turned into something, and goes on afterwards.
  const openBecoming = () => {
    if (!state.paused) controls.togglePause();
    state.setMixerOpen(false);
    setBecoming(true);
  };
  const closeBecoming = useCallback(() => {
    setBecoming(false);
    if (useShowStore.getState().paused) controls.togglePause();
  }, []);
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
      <header hidden={state.act === "blackout"} className="absolute top-0 inset-x-0 z-30 flex items-center justify-between px-4 [&[hidden]]:hidden py-3 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2.5">
          <h1 className="font-display text-lg font-extrabold text-[#FFCA58] [text-shadow:0_1px_8px_#090A12] max-sm:sr-only">VOCALVERSE</h1>
          <span className="hidden text-xs text-[#FFF1D6]/75 [text-shadow:0_1px_6px_#090A12] md:inline">{{ rehearsal: "Silent rehearsal", approved: "Recorded voices", live: "Live voices" }[state.mode]}</span>
        </div>

        <nav className="pointer-events-auto flex flex-wrap items-center justify-end gap-2 max-sm:w-full">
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
        scene={state.scene}
        guestLine={state.guestLine}
        onSelectGuest={(g) => void speakGuest(g)}
        onSelectActor={(id) => state.setSelectedActor(id)}
        onTickTransport={controls.tick}
        onReveal={controls.reveal}
        onSkipToStrike={controls.skipToStrike}
        onPauseToggle={controls.togglePause}
        onReplay={controls.replay}
        onBecome={directing ? openBecoming : undefined}
        quiet={becoming && directing}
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

      {directing && becoming && <BecomeBar onClose={closeBecoming} />}

      {directing && !becoming && (
        <Director
          genre={state.genre}
          lighting={state.lighting}
          mode={state.mode}
          revision={state.revision}
          actors={state.actors}
          scene={state.scene}
          canUndo={state.canUndo}
          statusMessage={state.statusMessage}
          onApplyPatch={direct}
          onUndo={() => state.undo()}
          onStudio={() => void saveShow()}
          saving={saving}
          onStatus={(msg) => state.setStatusMessage(msg)}
        />
      )}

      {/* The mixer holds the same controls, and a phone has no room for both. */}
      {directing && !becoming && !state.mixerOpen && (
        <CastCard
          actor={selected}
          onClose={() => state.setSelectedActor(null)}
          onSolo={() => selected && state.soloActor(selected.id)}
          onMute={() => selected && state.muteActor(selected.id)}
          onToggleProcessed={() =>
            selected && state.updateActor(selected.id, { processed: !selected.processed })
          }
          onReveal={() => { if (selected) void revealFromShow(selected.id).then((r) => (r ? setReveal(r) : state.setStatusMessage("This performer has no recording yet. Turn on live voices, or bring one in from the mixer."))); }}
          onRoleChange={(role) => selected && state.updateActor(selected.id, { role })}
        />
      )}
      {reveal && <RevealVoice {...reveal} buffers={{ get: (id) => vocalEngine.bufferOf(id) }} onClose={() => setReveal(null)} />}
    </main>
  );
}
