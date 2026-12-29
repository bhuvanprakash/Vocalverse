import { create } from "zustand";
import { loudness } from "@/lib/audio/loudness";
import { player } from "@/lib/audio/player";
import { vocalEngine } from "@/lib/audio/engine";
import { applyActions, DirectionSchema, type Direction } from "./actions";
import { addAsset, assetBuffers, loadAssets, requestSpeech } from "./assets";
import { detectLanguage, lineVoice, setVoiceFamily, voicesFor } from "./cast";
import { db, loadProject, snapshotsOf, takeSnapshot } from "./db";
import { attachVoice, patchPerformer, settleDialogue } from "./edit";
import { explain, respectLocks, type Conflict } from "./locks";
import { readCommand } from "./parser";
import { polish } from "./polish";
import { projectEnd, tidy, type Clip, type Emotion, type Project } from "./schema";
import { acceptTake, addTake, type Timing } from "./takes";
import { describeChange, isDestructive, Unclear } from "./timeline";
import { assetsInUse } from "./uses";
import { addVariation, openVariation, REALITIES, type Reality } from "./variations";
import type { VoiceSettings } from "@/lib/types";
import { api } from "@/lib/api";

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
  /** Other clips picked together with that one. */
  also: string[];
  playing: boolean;
  past: Project[];
  future: Project[];
  tasks: Record<string, Task>;
  directing: boolean;
  notice: { text: string; bad?: boolean } | null;
  /** A change that removes things, or that runs into a lock, waits here until the user decides. */
  proposal: { command: string; summary: string; origin: string; next: Project; lines: string[]; override: Project | null; conflicts: Conflict[] } | null;
  /** The director needs to know which one was meant. */
  question: { command: string; text: string; options: { clipId: string; label: string }[] } | null;
  /** Set while listening to the scene as it was before the last change. */
  comparing: boolean;
  /** Shows the curves, events, set workshop and fine controls. */
  advanced: boolean;
}

export const useStudio = create<StudioState>(() => ({
  project: null, original: null, loadError: null, saving: "saved", live: false, models: [], performerId: null, clipId: null, also: [],
  playing: false, past: [], future: [], tasks: {}, directing: false, notice: null, comparing: false, proposal: null, question: null, advanced: false,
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
  setAdvanced(advanced: boolean): void {
    localStorage.setItem("vv-advanced", advanced ? "on" : "off");
    set({ advanced });
  },

  async checkLive(): Promise<void> {
    const info = (await api("/api/speech").then((r) => r.json()).catch(() => null)) as { live?: boolean; model?: string; models?: string[] } | null;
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
      const missing = await loadAssets(assetsInUse(project));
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
    set({ project: null, original: null, past: [], future: [], tasks: {}, notice: null, comparing: false, directing: false, proposal: null, question: null });
    player.forget();
  },

  /**
   * Every change goes through here. Edits sharing a `key` in quick succession become one undo step.
   * Locked things are put back, limits are enforced, and nothing half-done is ever kept.
   */
  edit(change: (p: Project) => Project, key = "", o: { override?: boolean } = {}): boolean {
    const cur = get().project;
    if (!cur) return false;
    let changed: Project;
    try {
      changed = tidy(change(cur));
      if (!o.override) {
        const held = respectLocks(cur, changed);
        changed = held.project;
        if (held.conflicts.length) set({ notice: { text: explain(held.conflicts), bad: true } });
      }
    } catch (err) {
      set({ notice: { text: err instanceof Error ? err.message : "That could not be done.", bad: true } });
      return false;
    }
    if (changed === cur) return false;
    const now = Date.now();
    const merge = key !== "" && key === lastEdit.key && now - lastEdit.at < 900;
    lastEdit = { key, at: now };
    const next = { ...changed, revision: cur.revision + 1, updatedAt: new Date().toISOString() };
    show(next, { past: merge ? get().past : [...get().past, cur].slice(-HISTORY), future: [], comparing: false, proposal: null });
    return true;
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
    // Versions share line ids, so a queue belongs to the version it was started in.
    const version = get().project?.variationId;
    const run = async () => {
      for (let id = queue.shift(); id && !ctl.signal.aborted && get().project?.variationId === version; id = queue.shift()) {
        const p = get().project;
        const clip = p?.clips.find((c) => c.id === id);
        const perf = p?.performers.find((a) => a.id === clip?.performerId);
        if (!clip || !perf || !clip.text.trim()) {
          task(id, null);
          continue;
        }
        if (clip.locked && clip.assetId) {
          task(id, null);
          set({ notice: { text: `${perf.name}'s line is locked, so its recording was left alone.`, bad: true } });
          continue;
        }
        task(id, { state: "working" });
        try {
          const voice = lineVoice(perf, clip);
          const { asset, voiced, cached } = await perform(p!, clip, perf.language, voice, ctl.signal);
          const clipId = id;
          const direction = clip.emotion ?? perf.emotion;
          const attach = (q: Project): Project => {
            const now = q.clips.find((c) => c.id === clipId);
            const who = q.performers.find((a) => a.id === now?.performerId);
            if (!now || !who || now.text !== asset.text) return q;
            const recorded = addTake(q, clipId, asset, voiced, { direction, cached }).project;
            // Another version was opened meanwhile. It shares line ids, so keep the take in the history and leave the line alone.
            if (q.variationId !== p!.variationId) return tidy(recorded);
            const placed = settleDialogue(attachVoice(recorded, clipId, asset, voiced));
            // The performer may have been recast while this was being made.
            const late = JSON.stringify(lineVoice(who, now)) !== JSON.stringify(voice);
            const next = late ? { ...placed, clips: placed.clips.map((c) => (c.id === clipId ? { ...c, stale: true } : c)) } : placed;
            const free = (x: Project) => ({ ...x, clips: x.clips.map((c) => (c.id === clipId ? { ...c, locked: false } : c)) });
            const kept = respectLocks(free(q), free(next)).project;
            return tidy({ ...kept, clips: kept.clips.map((c) => (c.id === clipId ? { ...c, locked: now.locked } : c)) });
          };
          const now = get().project;
          // Not an undo step: finished audio also lands in history, so undo never throws a voice away.
          if (now?.id === p!.id) show(attach(now), { past: get().past.map(attach), future: get().future.map(attach) });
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

  /**
   * Records new takes of one line. They join its history; the timeline keeps playing the old one until the
   * user accepts something else. Returns the takes that were made, even when a later one failed.
   */
  async retake(clipId: string, o: { count: number; text: string; emotion: Emotion; voice: VoiceSettings; language: string }): Promise<{ ids: string[]; error: string | null }> {
    const ids: string[] = [];
    const ctl = voicing && !voicing.signal.aborted ? voicing : (voicing = new AbortController());
    set((s) => ({ tasks: { ...s.tasks, [clipId]: { state: "working" } } }));
    let error: string | null = null;
    try {
      for (let i = 0; i < o.count; i += 1) {
        const p = get().project;
        const clip = p?.clips.find((c) => c.id === clipId);
        if (!p || !clip) break;
        const { asset, voiced, cached } = await perform(p, { ...clip, text: o.text }, o.language, o.voice, ctl.signal);
        const now = get().project;
        if (now?.id !== p.id || !now.clips.some((c) => c.id === clipId)) break;
        const { project, take } = addTake(now, clipId, asset, voiced, { direction: o.emotion, cached });
        ids.push(take.id);
        // Undo must not lose a recording either, so every remembered version of the project gets it.
        const keep = (q: Project): Project => (q.clips.some((c) => c.id === clipId) ? { ...q, assets: project.assets, takes: project.takes } : q);
        show(tidy(project), { past: get().past.map(keep), future: get().future.map(keep) });
      }
    } catch (err) {
      error = ctl.signal.aborted ? "Stopped." : err instanceof Error ? err.message : "That take failed.";
    }
    set((s) => ({ tasks: Object.fromEntries(Object.entries(s.tasks).filter(([k]) => k !== clipId)) }));
    return { ids, error };
  },

  /** Puts a take on the timeline. Other tracks move only when the user chose "shift". */
  accept(clipId: string, takeId: string, timing: Timing, override = false): boolean {
    const cur = get().project;
    if (!cur) return false;
    try {
      const { project, notes } = acceptTake(cur, clipId, takeId, timing);
      const { conflicts } = respectLocks(cur, project);
      const mine = cur.clips.find((c) => c.id === clipId)?.performerId;
      if (!override && conflicts.some((c) => c.performerId === mine)) {
        set({ notice: { text: `${explain(conflicts)} The take was not swapped.`, bad: true } });
        return false;
      }
      lastEdit.key = "";
      if (!studio.edit(() => project, "", { override })) return false;
      set({ notice: { text: ["Take accepted.", ...notes, ...(conflicts.length && !override ? [explain(conflicts)] : [])].join(" ") } });
      return true;
    } catch (err) {
      set({ notice: { text: err instanceof Error ? err.message : "That take could not be used.", bad: true } });
      return false;
    }
  },

  /** Translates lines with Mayura; the original words stay on the clip for comparison. */
  async translate(clipIds: string[], target: string): Promise<void> {
    const p = get().project;
    const clips = p?.clips.filter((c) => clipIds.includes(c.id) && c.kind === "dialogue" && c.text) ?? [];
    const todo = clips.filter((c) => detectLanguage(c.text, target) !== target);
    if (!todo.length) return;
    const texts: string[] = [];
    // The route takes 30 lines at a time.
    for (let i = 0; i < todo.length; i += 30) {
      const res = await api("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texts: todo.slice(i, i + 30).map((c) => c.original?.text ?? c.text), target }),
      });
      const json = (await res.json().catch(() => ({}))) as { texts?: string[]; error?: string };
      if (!res.ok || !json.texts) throw new Error(json.error ?? "Translation failed.");
      texts.push(...json.texts);
    }
    const said = new Map(todo.map((c, i) => [c.id, texts[i]]));
    studio.edit((q) => ({
      ...q,
      clips: q.clips.map((c) =>
        said.has(c.id) ? { ...c, text: said.get(c.id)!, original: c.original ?? { text: c.text, language: detectLanguage(c.text) }, stale: Boolean(c.assetId) } : c
      ),
    }), "direct");
  },

  /** 105B plans it, Zod checks it, and it applies completely or not at all. */
  async direct(command: string, o: { clipId?: string; actions?: Direction["actions"] } = {}): Promise<boolean> {
    const start = get().project;
    if (!start || get().directing || !command.trim()) return false;
    const back = command.trim().match(/^(undo|redo)(\s+(that|it|this|the last (change|edit)))?[.!]?$/i)?.[1].toLowerCase();
    if (back) {
      if (back === "undo") studio.undo();
      else studio.redo();
      return true;
    }
    const pointer = { clipId: o.clipId ?? get().clipId, playhead: player.position };
    set({ directing: true, notice: null, question: null, proposal: null });
    try {
      let direction: Direction | null = null;
      let why = "Live direction is off";
      if (o.actions) direction = { summary: command, baseRevision: start.revision, actions: o.actions, origin: "offline" };
      // When every word was understood here, a model would only be slower and cost a request.
      const { direction: plain, missed } = direction ? { direction: null, missed: [] } : readCommand(command, start);
      const whole = Boolean(plain) && !missed.length;
      if (whole) direction = plain;
      if (!direction && get().live) {
        const scene = {
          genre: start.genre, environment: start.world?.place ?? start.environment, seconds: Math.round(projectEnd(start)),
          cast: start.performers.map((a) => ({
            id: a.id, name: a.name, object: a.object, personality: a.personality, emotion: a.emotion, x: a.x, z: a.z, volume: a.gain, language: a.language,
            // Only what is unusual. The prompt states the defaults.
            ...(a.rate !== 1 ? { rate: a.rate } : {}), ...(a.density !== 1 ? { density: a.density } : {}), ...(a.effect !== "none" ? { effect: a.effect } : {}),
            ...(a.mute ? { muted: true } : {}), ...(a.solo ? { solo: true } : {}),
            ...(a.bible.style || a.bible.relationships || a.bible.avoid ? { bible: a.bible } : {}), ...(a.locks.length ? { locked: a.locks } : {}),
            lines: start.clips.filter((c) => c.performerId === a.id).sort((l, r) => l.start - r.start).slice(0, 8).map((c, n) => ({ n, at: Math.round(c.start * 10) / 10, ...(c.loop ? { loop: true } : {}), ...(c.kind === "foley" ? { sound: true } : {}), text: c.text.slice(0, 120) })),
          })),
          events: start.events.map((e) => e.name), selected: start.clips.find((c) => c.id === pointer.clipId)?.text.slice(0, 80) ?? null, playhead: Math.round(pointer.playhead * 10) / 10,
        };
        type Reply = { json: { error?: string; actions?: unknown[] } | null; ok: boolean };
        const ask = async (rejected?: { actions: unknown[]; reason: string }): Promise<Reply> => {
          const res = await api("/api/studio/direct", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ command, revision: start.revision, scene, ...(rejected ? { rejected } : {}) }),
          }).catch(() => null);
          return { ok: Boolean(res?.ok), json: (await res?.json().catch(() => null)) ?? null };
        };
        let reply = await ask();
        let parsed = DirectionSchema.passthrough().safeParse(reply.json);
        if (reply.ok && parsed.success) {
          try {
            applyActions(start, parsed.data, get().original ?? undefined, pointer);
          } catch (err) {
            // A question with choices is for the person. Anything else the model can put right, once.
            if (!(err instanceof Unclear && err.options.length)) {
              reply = await ask({ actions: parsed.data.actions, reason: (err instanceof Error ? err.message : "It does not fit.").slice(0, 300) });
              parsed = DirectionSchema.passthrough().safeParse(reply.json);
            }
          }
        }
        if (reply.ok && parsed.success) direction = { ...parsed.data, origin: "sarvam" } as Direction;
        else why = reply.json?.error ?? "The director could not be reached.";
      }
      direction ??= plain;
      if (!direction) {
        set({ notice: { text: `${why}. The offline director did not understand that either. Try naming a performer.`, bad: true } });
        return false;
      }
      const cur = get().project ?? start;
      const applied = tidy(applyActions(cur, direction, get().original ?? undefined, pointer));
      const origin = direction.origin;
      const partly = direction === plain && missed.length > 0;
      const who = origin === "sarvam" || whole ? "" : `, by the offline director${get().live ? ` (${why})` : ""}.${partly ? ` Not understood: “${missed.join("”, “")}”.` : ""}`;
      const signed = (p: Project): Project => ({
        ...p,
        log: [...p.log, { at: new Date().toISOString(), command: command.slice(0, 300), summary: direction.summary, origin }].slice(-100),
      });
      const held = respectLocks(cur, applied);
      const timing = direction.actions.some((a) => LOCAL.has(a.type));
      if (held.conflicts.length || (timing && isDestructive(cur, held.project))) {
        const lines = describeChange(cur, held.project);
        if (held.conflicts.length && !lines.length && JSON.stringify(cur.performers) === JSON.stringify(held.project.performers)) lines.push("Nothing else is left to change.");
        set({ proposal: { command, summary: direction.summary, origin, next: signed(held.project), lines, conflicts: held.conflicts, override: held.conflicts.length ? signed(applied) : null } });
        return true;
      }
      lastEdit.key = "";
      studio.edit(() => signed(applied), "direct");
      const done = timing ? describeChange(cur, applied).slice(0, 3).join(". ") || direction.summary : direction.summary;
      set({ notice: { text: who ? `${done}${who}` : done } });
      await finishDirection(direction);
      return true;
    } catch (err) {
      if (err instanceof Unclear) {
        set({ question: { command, text: err.message, options: err.options } });
        return false;
      }
      set({ notice: { text: `Nothing changed. ${err instanceof Error ? err.message : "That direction failed."}`, bad: true } });
      return false;
    } finally {
      set({ directing: false });
    }
  },
  /** Applies or drops the change that was shown first. */
  decide(what: "apply" | "override" | "drop"): void {
    const { proposal, project } = get();
    set({ proposal: null });
    if (!proposal || !project || what === "drop") return;
    if (proposal.next.revision !== project.revision && proposal.next.revision !== project.revision + 1) return set({ notice: { text: "The scene changed since that was suggested. Ask again.", bad: true } });
    lastEdit.key = "";
    const next = what === "override" && proposal.override ? proposal.override : proposal.next;
    if (studio.edit(() => next, "", { override: true })) set({ notice: { text: proposal.summary } });
  },
  ask: (question: StudioState["question"]) => set({ question }),

  /** Makes a new version of the scene and transforms only that one. The version it came from is not touched. */
  async transform(reality: Pick<Reality, "name" | "direction"> & Partial<Reality>): Promise<void> {
    const p = get().project;
    if (!p || !studio.edit((q) => addVariation(q, { name: reality.name, description: reality.direction }))) return;
    if (get().live) {
      if (await studio.direct(reality.direction)) return;
      set({ question: null });
    }
    const mine = get().project!;
    const actions = reality.offline?.(mine) ?? REALITIES.find((r) => r.id === reality.id)?.offline(mine);
    if (!actions?.length) {
      set({ notice: { text: `“${reality.name}” is ready as an exact copy. ${get().live ? get().notice?.text ?? "" : "Rewriting it needs live Sarvam access, so edit it by hand or use the offline director."}`, bad: true } });
      return;
    }
    await studio.direct(reality.name, { actions });
    if (!get().live) set({ notice: { text: `“${reality.name}” changes delivery, staging and sound. The words stay the same without live Sarvam access.` } });
  },
  open_variation(id: string): void {
    lastEdit.key = "";
    if (studio.edit((p) => openVariation(p, id), "", { override: true })) set({ clipId: null, tasks: {} });
  },

  /** A separate version in another language. The words are a machine draft; everything about them can be corrected. */
  async localize(target: string, name: string): Promise<void> {
    const p = get().project;
    if (!p) return;
    const voices = voicesFor(target);
    if (!voices.length) return set({ notice: { text: `No configured voice speaks ${name}.`, bad: true } });
    if (!studio.edit((q) => addVariation(q, { name, description: `Dialogue in ${name}`, kind: "language" }))) return;
    try {
      const speaking = new Set(get().project!.clips.filter((c) => c.kind === "dialogue").map((c) => c.performerId));
      await studio.translate(get().project!.clips.filter((c) => c.kind === "dialogue").map((c) => c.id), target);
      const changed: string[] = [];
      studio.edit((q) => {
        let next: Project = { ...q, language: target };
        for (const a of q.performers) {
          if (!speaking.has(a.id)) continue;
          const now = voicesFor(target);
          const keeps = now.some((v) => v.speaker === a.voice.speaker);
          if (!keeps) changed.push(a.name);
          next = patchPerformer(next, a.id, { language: target, ...(keeps ? {} : { voice: { ...a.voice, speaker: now[changed.length % now.length].speaker } }) });
          // Sound effects are not language, so their recordings stay as they are.
          next = { ...next, clips: next.clips.map((c) => (c.performerId === a.id && c.kind === "foley" ? { ...c, stale: q.clips.find((k) => k.id === c.id)!.stale } : c)) };
        }
        return next;
      }, "direct", { override: true });
      set({ notice: { text: `${name} version ready to check. ${changed.length ? `${changed.join(", ")} needed a different voice, because theirs does not speak ${name}. It is a new voice, not the same person.` : "Everyone kept their voice."}` } });
    } catch (err) {
      set({ notice: { text: `The ${name} version was made, but not translated. ${err instanceof Error ? err.message : ""}`, bad: true } });
    }
  },

  async snapshot(label: string): Promise<void> {
    const p = get().project;
    if (!p) return;
    await takeSnapshot(p, label);
    set({ notice: { text: `Snapshot “${label}” saved.` } });
  },
  restore(p: Project): void {
    const had = new Set(p.takes.map((t) => t.id));
    studio.edit((cur) => ({ ...p, id: cur.id, name: cur.name, log: cur.log, assets: { ...p.assets, ...cur.assets }, takes: [...p.takes, ...cur.takes.filter((t) => !had.has(t.id))] }), "", { override: true });
    void loadAssets(p.clips.flatMap((c) => c.assetId ?? []));
  },
  select: (performerId: string | null, clipId: string | null = null) => set({ performerId, clipId, also: [] }),
  /** Shift-click: puts a clip into the group, or takes it out again. */
  also(clipId: string): void {
    const { project, clipId: main, also } = get(), all = main ? [main, ...also] : [];
    const next = all.includes(clipId) ? all.filter((c) => c !== clipId) : [clipId, ...all];
    set({ clipId: next[0] ?? null, also: next.slice(1), performerId: project?.clips.find((c) => c.id === next[0])?.performerId ?? null });
  },
  selectAll(): void {
    const ids = get().project?.clips.map((c) => c.id) ?? [];
    set({ clipId: ids[0] ?? null, also: ids.slice(1), performerId: get().project?.clips[0]?.performerId ?? null });
  },
  /** Every picked clip that still exists. */
  picked: (): string[] => { const { project, clipId, also } = get(); return [clipId, ...also].filter((id): id is string => Boolean(id && project?.clips.some((c) => c.id === id))); },
  /** The finishing work in one step. Measures the recordings here, so it asks no model and costs nothing. */
  async polish(): Promise<void> {
    const p = get().project;
    if (!p) return;
    await loadAssets(p.clips.flatMap((c) => c.assetId ?? []));
    const cur = get().project;
    if (cur?.id !== p.id) return;
    const levels = new Map(cur.clips.flatMap((c): [string, number][] => {
      const b = c.assetId && !c.loop ? assetBuffers.get(c.assetId) : undefined;
      if (!b) return [];
      const rate = c.rate * (cur.performers.find((a) => a.id === c.performerId)?.rate ?? 1), from = Math.floor(c.offset * b.sampleRate), to = Math.ceil((c.offset + c.duration * rate) * b.sampleRate);
      return [[c.id, loudness({ sampleRate: b.sampleRate, channels: [b.getChannelData(0).subarray(from, to)] })]];
    }));
    const { did } = polish(cur, levels);
    if (!did.length) return studio.notify("Already polished. There is nothing left to finish.");
    lastEdit.key = "";
    if (studio.edit((q) => polish(q, levels).project)) studio.notify(`Polished: ${did.join(", ")}. Undo takes it all back.`);
  },
  notify: (text: string, bad = false) => set({ notice: { text, bad } }),
  setMaster(v: number): void {
    studio.edit((p) => ({ ...p, master: v }), "master");
  },
  levels: () => vocalEngine.levels,
};

/** Handled by arithmetic on the timeline, so they work without a model. */
const LOCAL = new Set<Direction["actions"][number]["type"]>([
  "shift_clip", "fade_clip", "repeat_clip", "remove_clip", "trim_clip", "say_instead", "insert_silence", "set_pause", "cut_ending", "fit_length", "remove_environment", "approach", "pass_behind", "add_event",
]);

/** One new recording. A request this project already made asks for the next trial, so a retake is never the same file again. */
async function perform(p: Project, clip: Clip, fallback: string, voice: VoiceSettings, signal: AbortSignal) {
  const language = detectLanguage(clip.text, fallback);
  const { speaker, ...settings } = voice;
  const same = Object.values(p.assets).filter((a) => a.source === "bulbul" && a.text === clip.text && a.speaker === speaker && a.language === language && (!a.settings || JSON.stringify(a.settings) === JSON.stringify(settings))).length;
  const said = await requestSpeech({ text: clip.text, language, voice, ...(same ? { trial: Math.min(same, 100) } : {}) }, signal);
  const made = await addAsset(said.blob, {
    text: clip.text, speaker: said.speaker, model: said.model, language, latencyMs: said.cached ? null : said.latencyMs, source: "bulbul", settings: said.settings, requestId: said.requestId,
  });
  return { ...made, cached: said.cached };
}

async function finishDirection(direction: Direction): Promise<void> {
  const before = get().past[get().past.length - 1];
  for (const a of direction.actions) {
    if (a.type !== "set_language") continue;
    const p = get().project!;
    const ids = p.performers.filter((c) => a.target === "all" || [c.id, c.name, c.object].includes(a.target)).map((c) => c.id);
    const lines = p.clips.filter((c) => ids.includes(c.performerId)).map((c) => c.id);
    if (get().live) await studio.translate(lines, a.language);
    else set({ notice: { text: "Language set, but translating the lines needs live Sarvam access.", bad: true } });
  }
  // Lines that were already waiting stay the user's own choice: a camera move must not spend their credits.
  const waiting = before ? changedVoices(before, get().project!) : [];
  if (get().live && waiting.length && waiting.length <= AUTO_VOICE_LIMIT) void studio.voice(waiting);
}

/** Clips whose words, voice or language no longer match their audio, or that have none. */
export const needVoice = (p: Project): string[] => p.clips.filter((c) => (!c.assetId || c.stale) && c.text.trim()).map((c) => c.id);

/** The ones among them that are waiting because of what just changed. */
export function changedVoices(a: Project, b: Project): string[] {
  const said = (p: Project, id: string) => {
    const c = p.clips.find((k) => k.id === id), who = p.performers.find((k) => k.id === c?.performerId);
    return c && JSON.stringify([c.text, c.stale, c.emotion, who?.emotion, who?.voice, who?.language]);
  };
  return needVoice(b).filter((id) => said(a, id) !== said(b, id));
}

/** Saves a new project with an "Original" snapshot to come back to. */
export async function createProject(p: Project): Promise<string> {
  await db.put("projects", p);
  await takeSnapshot(p, "Original");
  return p.id;
}
