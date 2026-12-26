import type { Action } from "./actions.ts";
import { newId, SceneSchema, type Clip, type Project, type Scene, type Variation } from "./schema.ts";
import { familyOf } from "./takes.ts";

const KEYS = Object.keys(SceneSchema.shape) as (keyof Scene)[];
export const sceneOf = (p: Project): Scene => Object.fromEntries(KEYS.map((k) => [k, p[k]])) as unknown as Scene;

/** The open version lives in the project itself. This writes it back into the list, so every entry can be read alike. */
export const stash = (p: Project): Project =>
  p.variationId ? { ...p, variations: p.variations.map((v) => (v.id === p.variationId ? { ...v, scene: sceneOf(p) } : v)) } : p;

/** Reads one version as a complete project, for playback, comparison and export. */
export function viewOf(p: Project, variationId: string | null): Project {
  if (!variationId || variationId === p.variationId) return p;
  const v = p.variations.find((k) => k.id === variationId);
  if (!v) throw new Error("That version is gone.");
  return { ...p, ...v.scene, variationId };
}

/** Starts a new version from the open one. The first time, today's scene is also kept as "Original". */
export function addVariation(p: Project, o: { name: string; description?: string; kind?: Variation["kind"] }): Project {
  const now = new Date().toISOString();
  let base = stash(p);
  if (!base.variations.length) {
    const first: Variation = { id: newId("reality"), name: "Original", description: "", parentVariationId: null, createdAt: now, sceneRevision: p.revision, kind: "original", scene: sceneOf(p) };
    base = { ...base, variations: [first], variationId: first.id };
  }
  const made: Variation = {
    id: newId("reality"), name: o.name.trim().slice(0, 60) || "Untitled version", description: (o.description ?? "").slice(0, 300), parentVariationId: base.variationId, createdAt: now,
    sceneRevision: p.revision, kind: o.kind ?? "alternate", scene: sceneOf(p),
  };
  return { ...base, variations: [...base.variations, made], variationId: made.id };
}

export const openVariation = (p: Project, id: string): Project => (id === p.variationId ? p : viewOf(stash(p), id));

export function removeVariation(p: Project, id: string): Project {
  const gone = p.variations.find((v) => v.id === id);
  if (!gone) return p;
  if (gone.kind === "original") throw new Error("The original cannot be deleted. Everything else came from it.");
  const next = id === p.variationId ? openVariation(p, p.variations.find((v) => v.id === gone.parentVariationId)?.id ?? p.variations[0].id) : p;
  return { ...next, variations: next.variations.filter((v) => v.id !== id).map((v) => (v.parentVariationId === id ? { ...v, parentVariationId: gone.parentVariationId } : v)) };
}

export const renameVariation = (p: Project, id: string, name: string): Project => ({
  ...p, variations: p.variations.map((v) => (v.id === id ? { ...v, name: name.trim().slice(0, 60) || v.name } : v)),
});

export interface Pair { mine: Clip | null; theirs: Clip | null; same: boolean }
/** Lines matched by identity, so a rewritten or translated line still finds its counterpart. */
export function pairLines(p: Project, other: Project): Pair[] {
  const rows: Pair[] = p.clips.map((mine) => {
    const theirs = other.clips.find((c) => c.id === mine.id) ?? other.clips.find((c) => familyOf(c) === familyOf(mine)) ?? null;
    return { mine, theirs, same: Boolean(theirs && theirs.assetId === mine.assetId && theirs.text === mine.text) };
  });
  for (const theirs of other.clips) if (!rows.some((r) => r.theirs?.id === theirs.id)) rows.push({ mine: null, theirs, same: false });
  return rows.sort((a, b) => (a.mine ?? a.theirs)!.start - (b.mine ?? b.theirs)!.start);
}

/** Brings one performance from another version into the open one, bringing its performer too if nobody plays it here. */
export function borrowClip(p: Project, from: Project, clipId: string): Project {
  const src = from.clips.find((c) => c.id === clipId);
  const who = from.performers.find((a) => a.id === src?.performerId);
  if (!src || !who) throw new Error("That performance is gone.");
  const performers = p.performers.some((a) => a.id === who.id) ? p.performers : [...p.performers, who];
  const mine = p.clips.find((c) => c.id === src.id);
  const speed = (list: Project, c: Clip) => c.rate * (list.performers.find((a) => a.id === c.performerId)?.rate ?? 1);
  const clip: Clip = {
    ...src, start: mine?.start ?? src.start, performerId: mine?.performerId ?? src.performerId, emotion: src.emotion ?? who.emotion,
    duration: src.loop ? src.duration : (src.duration * speed(from, src)) / speed({ ...p, performers }, { ...src, performerId: mine?.performerId ?? src.performerId }),
  };
  return { ...p, performers, clips: mine ? p.clips.map((c) => (c.id === clip.id ? clip : c)) : [...p.clips, clip] };
}

export interface Reality { id: string; name: string; line: string; direction: string; offline: (p: Project) => Action[] }
const lead = (p: Project) => p.performers.find((a) => a.body === "pigeon") ?? p.performers[p.performers.length - 1];
const everyone = (emotion: "terrified" | "proud" | "dramatic"): Action => ({ type: "set_emotion", target: "all", emotion: emotion === "terrified" ? "scared" : emotion });

/** `direction` is what Sarvam 105B is asked. `offline` changes delivery and staging only, never the words. */
export const REALITIES: Reality[] = [
  { id: "horror", name: "Horror", line: "What if it were frightening?", direction: "Make the whole scene horror. Rewrite the dialogue so each line is quietly frightening but keeps its meaning.", offline: () => [{ type: "set_genre", genre: "horror" }] },
  { id: "drama", name: "Everyone overacts", line: "Overly dramatic, all of them", direction: "Make every performer overly dramatic. Rewrite each line as melodrama, no longer than twice its length.", offline: () => [{ type: "set_genre", genre: "drama" }] },
  {
    id: "pigeon", name: "The pigeon's film", line: "The pigeon is the protagonist", direction: "The pigeon becomes the protagonist and narrates events as a film hero. Everyone else reacts to the pigeon.",
    offline: (p) => {
      const star = lead(p);
      return star ? [
        ...p.performers.filter((a) => a.id !== star.id).flatMap((a): Action[] => [{ type: "set_volume", target: a.id, value: Math.round(a.gain * 60) / 100 }, { type: "set_position", target: a.id, x: a.x, z: Math.max(-12, a.z - 2) }]),
        { type: "set_position", target: star.id, x: 0, z: 0 }, { type: "set_volume", target: star.id, value: 1 }, { type: "set_emotion", target: star.id, emotion: "proud" },
      ] : [];
    },
  },
  { id: "3026", name: "Year 3026", line: "A thousand years later", direction: "Move the story to the year 3026 as science fiction. Rewrite the dialogue for that time and keep the same plot.", offline: () => [{ type: "set_genre", genre: "scifi" }] },
  {
    id: "professional", name: "Strictly professional", line: "Everyone is trying hard to stay calm", direction: "Everyone is desperately trying to remain professional while clearly not coping. Rewrite the dialogue as strained office politeness.",
    offline: (p) => [{ type: "set_genre", genre: "default" }, ...p.performers.slice(0, 3).map((a): Action => ({ type: "set_emotion", target: a.id, emotion: "nervous" }))],
  },
  {
    id: "court", name: "Courtroom", line: "The station becomes a court", direction: "The scene becomes a courtroom drama. The announcer is the judge if there is one. Rewrite the dialogue as testimony and objections. Use build_world with courtroom.",
    offline: () => [{ type: "build_world", place: "courtroom" }, { type: "change_lighting", lighting: "velvet-drama" }, { type: "set_effect", target: "all", effect: "hall" }, everyone("dramatic")],
  },
  {
    id: "shy-train", name: "The train won't leave", line: "The train is afraid of travelling", direction: "The train is terrified of travelling. Rewrite the train's lines as excuses, and have the others try to reassure it.",
    offline: (p) => {
      const train = p.performers.find((a) => a.body === "train") ?? p.performers[0];
      return train ? [{ type: "set_emotion", target: train.id, emotion: "scared" }, { type: "set_position", target: train.id, x: train.x, z: -8 }, { type: "set_volume", target: train.id, value: 0.6 }] : [];
    },
  },
  {
    id: "main", name: "Only main characters", line: "Everyone thinks they're the lead", direction: "Every performer believes they are the main character. Rewrite the dialogue so each talks only about themselves and interrupts the others.",
    offline: (p) => [everyone("proud"), ...p.performers.map((a, i): Action => ({ type: "set_position", target: a.id, x: Math.max(-8, Math.min(8, (i - (p.performers.length - 1) / 2) * 1.6)), z: -0.5 }))],
  },
];
