import { create } from "zustand";
import { player } from "@/lib/audio/player";
import { vocalEngine } from "@/lib/audio/engine";
import { applyActions, DirectionSchema, type Direction } from "./actions";
import { addAsset, assetBuffers, loadAssets, requestSpeech } from "./assets";
import { detectLanguage, setVoiceFamily, voiceRequest } from "./cast";
import { db, loadProject, snapshotsOf, takeSnapshot } from "./db";
import { attachVoice, settleDialogue } from "./edit";
import { parseCommand } from "./parser";
import { projectEnd, type Project } from "./schema";

export interface Task {
  state: "queued" | "working" | "failed";
  error?: string;
}

interface StudioState {
  project: Project | null;
  /** The scene as first created, for "restore the original". */
  original: Project | null;
  loadError: string | null;
  saving: "saved" | "saving" | "failed";
  live: boolean;
  models: string[];
  performerId: string | null;
  clipId: string | null;
  playing: boolean;
  past: Project[];
  future: Project[];
  tasks: Record<string, Task>;
  directing: boolean;
  notice: { text: string; bad?: boolean } | null;
  /** Set while listening to the scene as it was before the last change. */
  comparing: boolean;
}

export const useStudio = create<StudioState>(() => ({
  project: null, original: null, loadError: null, saving: "saved", live: false, models: [], performerId: null, clipId: null,
  playing: false, past: [], future: [], tasks: {}, directing: false, notice: null, comparing: false,
}));
const { getState: get, setState: set } = useStudio;

const HISTORY = 60;
/** Voicing more than this many lines at once is always the user's explicit choice. */
export const AUTO_VOICE_LIMIT = 6;

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let lastEdit = { key: "", at: 0 };
let voicing: AbortController | null = null;

async function persist(): Promise<void> {
  saveTimer = null;
  const p = get().project;
  if (!p) return;
  try {
    await db.put("projects", p);
    if (get().project === p) set({ saving: "saved" });
  } catch (err) {
    set({ saving: "failed", notice: { text: err instanceof Error ? err.message : "Could not save.", bad: true } });
  }
}

function show(project: Project, more: Partial<StudioState> = {}): void {
  set({ project, saving: "saving", ...more });
  player.sync(project);
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void persist(), 500);
}

player.onStateChange = () => set({ playing: player.playing });

export const studio = {
  async checkLive(): Promise<void> {
    const info = (await fetch("/api/speech").then((r) => r.json()).catch(() => null)) as { live?: boolean; model?: string; models?: string[] } | null;
    if (info?.model) setVoiceFamily(info.model);
    set({ live: Boolean(info?.live), models: info?.models ?? [] });
  },

  async open(id: string): Promise<void> {
    studio.close();
    try {
      const project = await loadProject(id);
      if (!project) {
        set({ loadError: "This project is not in this browser. Projects are stored on the device that made them." });
        return;
      }
      const first = (await snapshotsOf(id)).find((s) => s.label === "Original");
      set({ project, original: first?.project ?? project, past: [], future: [], tasks: {}, loadError: null, clipId: null, performerId: null, saving: "saved" });
      const missing = await loadAssets(project.clips.flatMap((c) => c.assetId ?? []));
      if (get().project?.id !== id) return;
      // Wakes waveforms now that audio is decoded.
      set((s) => ({ project: s.project && { ...s.project }, notice: missing.length ? { text: `${missing.length} audio clips are missing from this browser. Re-voice them to repair the scene.`, bad: true } : null }));
    } catch (err) {
      set({ loadError: err instanceof Error ? err.message : "Could not open this project." });
    }
  },

  close(): void {
    voicing?.abort();
    player.pause();
    player.seek(0);
    if (saveTimer) {
      clearTimeout(saveTimer);
      void persist();
    }
    set({ project: null, original: null, past: [], future: [], tasks: {}, notice: null, comparing: false, directing: false });
  },

  /** Every change goes through here. Edits sharing a `key` in quick succession become one undo step. */
  edit(change: (p: Project) => Project, key = ""): void {
    const cur = get().project;
    if (!cur) return;
    const changed = change(cur);
    if (changed === cur) return;
    const now = Date.now();
    const merge = key !== "" && key === lastEdit.key && now - lastEdit.at < 900;
    lastEdit = { key, at: now };
    const next = { ...changed, revision: cur.revision + 1, updatedAt: new Date().toISOString() };
    show(next, { past: merge ? get().past : [...get().past, cur].slice(-HISTORY), future: [], comparing: false });
  },

  undo(): void {
    const { past, project, future } = get();
    const prev = past[past.length - 1];
    if (!prev || !project) return;
    lastEdit.key = "";
    show({ ...prev, revision: project.revision + 1 }, { past: past.slice(0, -1), future: [project, ...future], comparing: false });
  },
  redo(): void {
    const { past, project, future } = get();
    if (!future[0] || !project) return;
    show({ ...future[0], revision: project.revision + 1 }, { past: [...past, project], future: future.slice(1), comparing: false });
  },

  /** Hear the previous version without changing anything. */
  compare(on: boolean): void {
    const { past, project } = get();
    const prev = past[past.length - 1];
    if (!project || (on && !prev)) return;
    set({ comparing: on });
    player.sync(on ? prev : project);
  },

  async toggle(): Promise<void> {
    const { project, comparing, past } = get();
    if (!project) return;
    if (player.playing) return player.pause();
    if (!projectEnd(project)) return set({ notice: { text: "Add a line first, then press play." } });
    if (!(await player.play(comparing ? past[past.length - 1] : project, assetBuffers))) set({ notice: { text: "Your browser blocked sound. Click play again.", bad: true } });
  },
  stop(): void {
    player.pause();
    player.seek(0);
  },

  /** Voices the given clips, three at a time. One failure never loses the others. */
  async voice(clipIds: string[]): Promise<void> {
    const queue = clipIds.filter((id) => get().tasks[id]?.state !== "working" && get().tasks[id]?.state !== "queued");
    if (!queue.length) return;
    if (!get().live) {
      set({ notice: { text: "Live voices are off on this server. The README explains how to turn them on. You can also import audio.", bad: true } });
      return;
    }
    const ctl = voicing && !voicing.signal.aborted ? voicing : (voicing = new AbortController());
    const task = (id: string, t: Task | null) =>
      set((s) => {
        const tasks = { ...s.tasks };
        if (t) tasks[id] = t;
        else delete tasks[id];
        return { tasks };
      });
    for (const id of queue) task(id, { state: "queued" });
    const run = async () => {
      for (let id = queue.shift(); id && !ctl.signal.aborted; id = queue.shift()) {
        const p = get().project;
        const clip = p?.clips.find((c) => c.id === id);
        const perf = p?.performers.find((a) => a.id === clip?.performerId);
        if (!clip || !perf || !clip.text.trim()) {
          task(id, null);
          continue;
        }
        task(id, { state: "working" });
        try {
          const language = detectLanguage(clip.text, perf.language);
          const said = await requestSpeech({ text: clip.text, language, voice: voiceRequest(perf) }, ctl.signal);
          const { asset, voiced } = await addAsset(said.blob, {
            text: clip.text, speaker: said.speaker, model: said.model, language, latencyMs: said.cached ? null : said.latencyMs, source: "bulbul",
          });
          const clipId = id;
          const attach = (q: Project) => (q.clips.find((c) => c.id === clipId)?.text === asset.text ? settleDialogue(attachVoice(q, clipId, asset, voiced)) : q);
          const now = get().project;
          // Not an undo step: finished audio also lands in history, so undo never throws a voice away.
          if (now) show(attach(now), { past: get().past.map(attach), future: get().future.map(attach) });
          task(id, null);
        } catch (err) {
          if (ctl.signal.aborted) break;
          task(id, { state: "failed", error: err instanceof Error ? err.message : "Failed." });
        }
      }
    };
    await Promise.all([run(), run(), run()]);
    if (ctl.signal.aborted) set((s) => ({ tasks: Object.fromEntries(Object.entries(s.tasks).filter(([, t]) => t.state === "failed")) }));
  },
  cancelVoicing: () => voicing?.abort(),

  /** Translates lines with Mayura; the original words stay on the clip for comparison. */
  async translate(clipIds: string[], target: string): Promise<void> {
    const p = get().project;
    const clips = p?.clips.filter((c) => clipIds.includes(c.id) && c.kind === "dialogue" && c.text) ?? [];
    const todo = clips.filter((c) => detectLanguage(c.text, target) !== target);
    if (!todo.length) return;
    const res = await fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texts: todo.map((c) => c.original?.text ?? c.text), target }),
    });
    const json = (await res.json().catch(() => ({}))) as { texts?: string[]; error?: string };
    if (!res.ok || !json.texts) throw new Error(json.error ?? "Translation failed.");
    const said = new Map(todo.map((c, i) => [c.id, json.texts![i]]));
    studio.edit((q) => ({
      ...q,
      clips: q.clips.map((c) =>
        said.has(c.id) ? { ...c, text: said.get(c.id)!, original: c.original ?? { text: c.text, language: detectLanguage(c.text) }, stale: Boolean(c.assetId) } : c
      ),
    }), "direct");
  },

  /** 105B plans it, Zod checks it, and it applies completely or not at all. */
  async direct(command: string): Promise<boolean> {
    const start = get().project;
    if (!start || get().directing || !command.trim()) return false;
    set({ directing: true, notice: null });
    try {
      let direction: Direction | null = null;
      let why = "Live direction is off";
      if (get().live) {
        const res = await fetch("/api/studio/direct", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            command,
            revision: start.revision,
            scene: {
              genre: start.genre, environment: start.environment, seconds: Math.round(projectEnd(start)),
              cast: start.performers.map((a) => ({
                id: a.id, name: a.name, object: a.object, personality: a.personality, emotion: a.emotion, x: a.x, z: a.z, volume: a.gain, rate: a.rate,
                density: a.density, effect: a.effect, muted: a.mute, solo: a.solo, language: a.language,
                lines: start.clips.filter((c) => c.performerId === a.id).slice(0, 8).map((c) => `${c.start.toFixed(1)}s${c.loop ? " (loop)" : ""}: ${c.text.slice(0, 120)}`),
              })),
            },
          }),
        }).catch(() => null);
        const json: unknown = await res?.json().catch(() => null);
        const parsed = DirectionSchema.passthrough().safeParse(json);
        if (res?.ok && parsed.success) direction = { ...parsed.data, origin: "sarvam" } as Direction;
        else why = (json as { error?: string } | null)?.error ?? "The director could not be reached.";
      }
      direction ??= parseCommand(command, start);
      if (!direction) {
        set({ notice: { text: `${why}. The offline director did not understand that either. Try naming a performer.`, bad: true } });
        return false;
      }
      const applied = applyActions(get().project ?? start, direction, get().original ?? undefined);
      const origin = direction.origin;
      const summary = direction.summary;
      lastEdit.key = "";
      studio.edit(() => ({
        ...applied,
        log: [...applied.log, { at: new Date().toISOString(), command: command.slice(0, 300), summary, origin }].slice(-100),
      }), "direct");
      const text = origin === "sarvam" ? summary : `${summary}, by the offline director${get().live ? ` (${why})` : ""}.`;
      set({ notice: { text } });

      for (const a of direction.actions) {
        if (a.type !== "set_language") continue;
        const p = get().project!;
        const ids = p.performers.filter((c) => a.target === "all" || [c.id, c.name, c.object].includes(a.target)).map((c) => c.id);
        const lines = p.clips.filter((c) => ids.includes(c.performerId)).map((c) => c.id);
        if (get().live) await studio.translate(lines, a.language);
        else set({ notice: { text: "Language set, but translating the lines needs live Sarvam access.", bad: true } });
      }
      const waiting = needVoice(get().project!);
      if (get().live && waiting.length && waiting.length <= AUTO_VOICE_LIMIT) void studio.voice(waiting);
      return true;
    } catch (err) {
      set({ notice: { text: `Nothing changed. ${err instanceof Error ? err.message : "That direction failed."}`, bad: true } });
      return false;
    } finally {
      set({ directing: false });
    }
  },

  async snapshot(label: string): Promise<void> {
    const p = get().project;
    if (!p) return;
    await takeSnapshot(p, label);
    set({ notice: { text: `Snapshot “${label}” saved.` } });
  },
  restore(p: Project): void {
    studio.edit((cur) => ({ ...p, id: cur.id, name: cur.name, log: cur.log, assets: { ...p.assets, ...cur.assets } }));
    void loadAssets(p.clips.flatMap((c) => c.assetId ?? []));
  },
  select: (performerId: string | null, clipId: string | null = null) => set({ performerId, clipId }),
  notify: (text: string, bad = false) => set({ notice: { text, bad } }),
  setMaster(v: number): void {
    studio.edit((p) => ({ ...p, master: v }), "master");
  },
  levels: () => vocalEngine.levels,
};

/** Clips whose words, voice or language no longer match their audio, or that have none. */
export const needVoice = (p: Project): string[] => p.clips.filter((c) => (!c.assetId || c.stale) && c.text.trim()).map((c) => c.id);

/** Saves a new project with an "Original" snapshot to come back to. */
export async function createProject(p: Project): Promise<string> {
  await db.put("projects", p);
  await takeSnapshot(p, "Original");
  return p.id;
}
