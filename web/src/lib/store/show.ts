import { create } from "zustand";
import sceneSeed from "@content/platform-zero.json";
import takesSeed from "@content/takes.json";
import { TransportMachine } from "@/lib/audio/transport";
import { vocalEngine } from "@/lib/audio/engine";
import { HistoryStack } from "@/lib/director/history";
import { applyDirectorPatch, GENRE_LIGHTING } from "@/lib/director/plan";
import { applyScene, EMPTY_SCENE, tellScene, type SceneState } from "@/lib/director/scene";
import type {
  ActorId,
  ActorState,
  AppMode,
  CaptionCue,
  DirectorPatch,
  Genre,
  LightingTheme,
  PlatformZeroScene,
  ShowAct,
  TakesManifest,
  TransportSnapshot,
} from "@/lib/types";

export const PLATFORM_ZERO = sceneSeed as PlatformZeroScene;
export const TAKES_MANIFEST = takesSeed as TakesManifest;
export const SHOW_TAKES = TAKES_MANIFEST.approved.filter((t) => t.kind !== "night" && t.kind !== "story");
/** An actor's own sound, not a scripted line. */
export const isRegular = (t: TakesManifest["approved"][number]) => t.kind === "foley" || t.kind === "speech";

interface SnapshotState {
  actors: ActorState[];
  genre: Genre;
  lighting: LightingTheme;
  revision: number;
  scene: SceneState;
}

const history = new HistoryStack<SnapshotState>(30);
export const transport = new TransportMachine(PLATFORM_ZERO);

function makeInitialActors(): ActorState[] {
  const hasApproved = SHOW_TAKES.length > 0;
  return PLATFORM_ZERO.actors.map((seed) => {
    const match = SHOW_TAKES.find((t) => t.actor === seed.id && isRegular(t)) ?? SHOW_TAKES.find((t) => t.actor === seed.id);
    return {
      ...seed,
      rate: 1,
      density: 1,
      role: "default",
      processed: false,
      source: match ? "approved" : hasApproved ? "approved" : "rehearsal",
      takeUrl: match?.url,
    };
  });
}

export type CaptionLang = "original" | "en" | "hi";
const captionText = (c: CaptionCue | null, lang: CaptionLang) => (c ? (lang !== "original" && c[lang]) || c.text : null);

export interface ShowStore {
  mode: AppMode;
  act: ShowAct;
  playing: boolean;
  paused: boolean;
  revealed: boolean;
  splitProgress: number;
  captionsEnabled: boolean;
  captionLang: CaptionLang;
  masterVolume: number;
  selectedActor: ActorId | null;
  genre: Genre;
  lighting: LightingTheme;
  revision: number;
  actors: ActorState[];
  scene: SceneState;
  /** What a guest is saying now. */
  guestLine: { id: string; label: string; text: string } | null;
  setGuestLine: (line: ShowStore["guestLine"]) => void;
  statusMessage: string | null;
  lastPatchOrigin: string | null;
  canUndo: boolean;
  mixerOpen: boolean;
  audioUnlocked: boolean;
  voices: "off" | "loading" | "ready" | "silent";
  reducedMotion: boolean;
  activeCaptionText: string | null;
  activeCaptionLabel: string | null;
  activeCaptionActor: ActorId | null;
  elapsed: number;

  syncTransport: (snap: TransportSnapshot) => void;
  setMasterVolume: (vol: number) => void;
  setCaptionsEnabled: (on: boolean) => void;
  setCaptionLang: (lang: CaptionLang) => void;
  setMixerOpen: (open: boolean) => void;
  setSelectedActor: (id: ActorId | null) => void;
  setAudioUnlocked: (unlocked: boolean) => void;
  setReducedMotion: (rm: boolean) => void;
  setStatusMessage: (msg: string | null) => void;
  updateActor: (id: ActorId, partial: Partial<ActorState>) => void;
  soloActor: (id: ActorId) => void;
  muteActor: (id: ActorId) => void;
  resetActors: () => void;
  applyPatch: (patch: DirectorPatch) => void;
  undo: () => void;
  setActorLocalTake: (id: ActorId, url: string, key: string) => void;
  hydrateWorld: (actors: ActorState[], genre: Genre, lighting: LightingTheme, scene?: SceneState) => void;
  setMode: (mode: AppMode) => void;
}

export const useShowStore = create<ShowStore>((set, get) => ({
  mode: SHOW_TAKES.length > 0 ? "approved" : "rehearsal",
  act: "blackout",
  playing: false,
  paused: false,
  revealed: false,
  splitProgress: 0,
  captionsEnabled: true,
  captionLang: "original",
  masterVolume: 0.85,
  selectedActor: null,
  genre: "default",
  lighting: "warm-platform",
  revision: 1,
  actors: makeInitialActors(),
  scene: EMPTY_SCENE,
  guestLine: null,
  setGuestLine: (guestLine) => set({ guestLine }),
  statusMessage: null,
  lastPatchOrigin: null,
  canUndo: false,
  mixerOpen: false,
  audioUnlocked: false,
  voices: "off",
  reducedMotion: false,
  activeCaptionText: null,
  activeCaptionLabel: null,
  activeCaptionActor: null,
  elapsed: 0,

  syncTransport: (snap) => {
    const prev = get();
    const caption = snap.activeCaption;
    const text = captionText(caption, prev.captionLang);
    if (
      prev.act === snap.act &&
      prev.playing === snap.playing &&
      prev.paused === snap.paused &&
      prev.revealed === snap.revealed &&
      Math.abs(prev.splitProgress - snap.splitProgress) < 0.01 &&
      prev.activeCaptionText === text &&
      Math.floor(prev.elapsed * 4) === Math.floor(snap.elapsed * 4)
    ) {
      return;
    }
    set({
      act: snap.act,
      playing: snap.playing,
      paused: snap.paused,
      revealed: snap.revealed,
      splitProgress: snap.splitProgress,
      elapsed: snap.elapsed,
      activeCaptionText: text,
      activeCaptionLabel: caption?.label ?? null,
      activeCaptionActor: caption?.actor ?? null,
    });
  },

  setMasterVolume: (vol) => {
    vocalEngine.setMasterVolume(vol);
    set({ masterVolume: vol });
  },

  setCaptionsEnabled: (on) => set({ captionsEnabled: on }),
  setCaptionLang: (lang) => set({ captionLang: lang, activeCaptionText: captionText(transport.activeCaption(), lang) }),
  setMixerOpen: (open) => set({ mixerOpen: open }),
  setSelectedActor: (id) => set({ selectedActor: id }),
  setAudioUnlocked: (unlocked) => set({ audioUnlocked: unlocked }),
  setReducedMotion: (rm) => set({ reducedMotion: rm }),
  setStatusMessage: (msg) => set({ statusMessage: msg }),
  setMode: (mode) => set({ mode }),

  updateActor: (id, partial) => {
    const next = get().actors.map((a) => (a.id === id ? { ...a, ...partial } : a));
    vocalEngine.syncMix(next, get().activeCaptionActor);
    set({ actors: next });
  },

  soloActor: (id) => {
    const cur = get().actors;
    const target = cur.find((a) => a.id === id);
    const nextSolo = !(target?.solo ?? false);
    const next = cur.map((a) => (a.id === id ? { ...a, solo: nextSolo, mute: nextSolo ? false : a.mute } : a));
    vocalEngine.syncMix(next, get().activeCaptionActor);
    set({ actors: next });
  },

  muteActor: (id) => {
    const next = get().actors.map((a) => (a.id === id ? { ...a, mute: !a.mute } : a));
    vocalEngine.syncMix(next, get().activeCaptionActor);
    set({ actors: next });
  },

  resetActors: () => {
    const cur = get();
    history.push({ actors: cur.actors, genre: cur.genre, lighting: cur.lighting, revision: cur.revision, scene: cur.scene });
    const next = makeInitialActors();
    vocalEngine.syncMix(next);
    set({
      actors: next,
      genre: "default",
      lighting: "warm-platform",
      revision: cur.revision + 1,
      canUndo: history.canUndo,
      statusMessage: "Mix reset to Platform Zero baseline.",
    });
  },

  applyPatch: (patch) => {
    const cur = get();
    if (patch.revision < cur.revision) {
      set({ statusMessage: `Ignored stale patch (rev ${patch.revision} < ${cur.revision}).` });
      return;
    }
    history.push({ actors: cur.actors, genre: cur.genre, lighting: cur.lighting, revision: cur.revision, scene: cur.scene });
    const scene = applyScene(cur.scene, patch.scene ?? []);
    const nextActors = applyDirectorPatch(cur.actors, patch, cur.genre);
    vocalEngine.syncMix(nextActors, cur.activeCaptionActor);
    set({
      actors: nextActors,
      genre: patch.genre,
      lighting: patch.genre === cur.genre && patch.origin !== "local-preset" ? cur.lighting : patch.lighting ?? GENRE_LIGHTING[patch.genre],
      scene,
      revision: patch.revision,
      canUndo: history.canUndo,
      lastPatchOrigin: patch.origin ?? "local-match",
      statusMessage: [tellScene(cur.scene, scene), patch.unsupportedNote ?? (patch.changes.length || patch.genre !== cur.genre || !patch.scene?.length || patch.origin === "local-preset" ? patch.summary : "")].filter(Boolean).join(" ") || "It is already like that.",
    });
  },

  undo: () => {
    const prev = history.pop();
    if (!prev) return;
    vocalEngine.syncMix(prev.actors);
    set({
      actors: prev.actors,
      genre: prev.genre,
      lighting: prev.lighting,
      scene: prev.scene,
      guestLine: null,
      revision: prev.revision,
      canUndo: history.canUndo,
      statusMessage: "Reverted to previous cue.",
    });
  },

  hydrateWorld: (actors, genre, lighting, scene = EMPTY_SCENE) => {
    const cur = get();
    history.push({ actors: cur.actors, genre: cur.genre, lighting: cur.lighting, revision: cur.revision, scene: cur.scene });
    vocalEngine.syncMix(actors);
    set({
      actors,
      genre,
      lighting,
      scene,
      revision: cur.revision + 1,
      canUndo: history.canUndo,
      statusMessage: `Loaded saved world · ${genre}.`,
    });
  },

  setActorLocalTake: (id, url, key) => {
    const next = get().actors.map((a) => (a.id === id ? { ...a, source: "local-import" as const, takeUrl: url } : a));
    vocalEngine.playActor(id, key, false, next.find((a) => a.id === id)?.rate ?? 1);
    vocalEngine.syncMix(next);
    set({
      actors: next,
      statusMessage: `Loaded private local voice import for ${id} (provenance: local-import).`,
    });
  },
}));
