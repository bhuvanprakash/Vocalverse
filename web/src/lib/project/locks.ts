import { type Clip, type Lock, type Performer, type Project } from "./schema.ts";

export const LOCK_LABEL: Record<Lock, string> = {
  voice: "Voice", language: "Language", personality: "Personality and delivery", dialogue: "Dialogue", position: "Timing and position", processing: "Sound treatment",
};
const PERFORMER_FIELDS: Record<Lock, readonly (keyof Performer)[]> = {
  voice: ["voice"], language: ["language"], personality: ["name", "object", "personality", "emotion", "bible"], dialogue: [],
  position: ["x", "z"], processing: ["gain", "rate", "density", "effect"],
};
const CLIP_FIELDS: Record<Lock, readonly (keyof Clip)[]> = {
  voice: [], language: [], personality: ["emotion"], dialogue: ["text", "original"], position: ["start", "moveToX", "performerId"], processing: ["gain", "rate", "fadeIn", "fadeOut"],
};
/** Bookkeeping the app changes on its own while a clip stays the same performance. */
const FREE = new Set<keyof Clip>(["locked", "stale", "shot"]);

export interface Conflict { performerId: string; name: string; what: string }

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/**
 * Compares a scene before and after an edit and puts back whatever was locked. It looks at results, not
 * commands, so a new kind of edit cannot forget to check. Unlocking is itself allowed.
 */
export function respectLocks(before: Project, after: Project): { project: Project; conflicts: Conflict[] } {
  const locked = before.performers.filter((a) => a.locks.length);
  const pinned = before.clips.filter((c) => c.locked);
  if ((!locked.length && !pinned.length) || before.variationId !== after.variationId) return { project: after, conflicts: [] };
  const conflicts: Conflict[] = [];
  let performers = after.performers;
  let clips = after.clips;
  const nameOf = (id: string) => before.performers.find((a) => a.id === id)?.name ?? id;
  const note = (performerId: string, what: string) => {
    if (!conflicts.some((c) => c.performerId === performerId && c.what === what)) conflicts.push({ performerId, name: nameOf(performerId), what });
  };

  const revive = (a: Performer) => {
    performers = [...performers, a];
    clips = [...clips, ...before.clips.filter((c) => c.performerId === a.id && !clips.some((k) => k.id === c.id))];
    note(a.id, "place in the cast");
  };
  for (const was of locked) {
    const now = performers.find((a) => a.id === was.id);
    if (!now) {
      revive(was);
      continue;
    }
    // A lock removed in this same edit no longer holds.
    const held = was.locks.filter((l) => now.locks.includes(l));
    const fix: Partial<Record<keyof Performer, unknown>> = {};
    for (const lock of held) {
      for (const f of PERFORMER_FIELDS[lock]) if (!same(was[f], now[f])) { fix[f] = was[f]; note(was.id, LOCK_LABEL[lock].toLowerCase()); }
    }
    if (Object.keys(fix).length) performers = performers.map((a) => (a.id === was.id ? { ...a, ...(fix as Partial<Performer>) } : a));
    const fields = held.flatMap((l) => CLIP_FIELDS[l].map((f) => [l, f] as const));
    for (const old of before.clips.filter((c) => c.performerId === was.id)) {
      const cur = clips.find((c) => c.id === old.id);
      if (!cur) {
        if (held.includes("dialogue")) { clips = [...clips, old]; note(was.id, LOCK_LABEL.dialogue.toLowerCase()); }
        continue;
      }
      const back: Partial<Record<keyof Clip, unknown>> = {};
      if ("rate" in fix) back.duration = old.duration;
      // The edit marked this audio as out of date, but what made it so was just put back.
      const now = performers.find((a) => a.id === was.id)!;
      if (Object.keys(fix).length && cur.text === old.text && cur.assetId === old.assetId && same([now.voice, now.emotion, now.language], [was.voice, was.emotion, was.language])) back.stale = old.stale;
      for (const [l, f] of fields) if (!same(old[f], cur[f])) { back[f] = old[f]; note(was.id, LOCK_LABEL[l].toLowerCase()); }
      if (Object.keys(back).length) clips = clips.map((c) => (c.id === old.id ? { ...c, ...(back as Partial<Clip>) } : c));
    }
  }
  for (const old of pinned) {
    const cur = clips.find((c) => c.id === old.id);
    if (!cur) {
      if (!performers.some((a) => a.id === old.performerId)) revive(before.performers.find((a) => a.id === old.performerId)!);
      else clips = [...clips, old];
      note(old.performerId, "locked line");
    } else if (cur.locked && cur !== old && (Object.keys(old) as (keyof Clip)[]).some((f) => !FREE.has(f) && !same(old[f], cur[f]))) {
      clips = clips.map((c) => (c.id === old.id ? { ...old, stale: cur.stale } : c));
      note(old.performerId, "locked line");
    }
  }
  if (!conflicts.length) return { project: after, conflicts };
  const order = new Map(before.performers.map((a, i) => [a.id, i]));
  performers = [...performers].sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99));
  return { project: { ...after, performers, clips }, conflicts };
}

export const explain = (conflicts: Conflict[]) =>
  `Locked, so left alone: ${conflicts.map((c) => `${c.name}'s ${c.what}`).join(", ")}.`;
