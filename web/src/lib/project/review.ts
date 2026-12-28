import { settleDialogue } from "./edit.ts";
import { shotLines } from "./shots.ts";
import { projectEnd, type Project } from "./schema.ts";

export interface Finding { id: string; text: string; performerId?: string; clipId?: string; fix?: { label: string; run: (p: Project) => Project } }

const LONG = 3, KEEP = 1.2;
/** Closes every silence longer than three seconds. Everything after it moves together, so the timing inside a passage survives. */
export function closeGaps(p: Project): Project {
  const moved = new Map<string, number>();
  let heard: number | null = null, by = 0;
  for (const c of shotLines(p)) {
    if (heard !== null && c.start - heard > LONG) by += c.start - heard - KEEP;
    moved.set(c.id, by);
    heard = Math.max(heard ?? 0, c.start + c.duration);
  }
  if (!by) return p;
  const before = projectEnd(p);
  return { ...p, clips: p.clips.map((c) => (moved.get(c.id) ? { ...c, start: c.start - moved.get(c.id)! } : c.loop && c.start + c.duration >= before - 0.6 ? { ...c, duration: Math.max(0.5, c.duration - by) } : c)) };
}

/** What a careful listener would point out before the scene goes to an audience. Nothing is changed until a fix is pressed. */
export function review(p: Project): Finding[] {
  const out: Finding[] = [], name = (id: string) => p.performers.find((a) => a.id === id)?.name ?? "Somebody";
  const lines = shotLines(p), many = (n: number, one: string, more: string) => (n === 1 ? one : `${n} ${more}`);
  const silent = p.clips.filter((c) => !c.assetId), old = p.clips.filter((c) => c.assetId && c.stale);
  if (silent.length) out.push({ id: "silent", text: `${many(silent.length, "One line has", "lines have")} no voice yet.`, clipId: silent[0].id, performerId: silent[0].performerId });
  if (old.length) out.push({ id: "stale", text: `${many(old.length, "One line", "lines")} changed after the recording was made, so the old words are still heard.`, clipId: old[0].id, performerId: old[0].performerId });

  const alone = p.performers.filter((a) => a.solo);
  if (alone.length) out.push({ id: "solo", text: `Only ${alone.map((a) => a.name).join(" and ")} can be heard, because solo is on.`, performerId: alone[0].id, fix: { label: "Turn solo off", run: (q) => ({ ...q, performers: q.performers.map((a) => (a.solo ? { ...a, solo: false } : a)) }) } });
  for (const a of p.performers) {
    const own = p.clips.some((c) => c.performerId === a.id);
    if (!own) out.push({ id: `empty:${a.id}`, text: `${a.name} is on stage and never makes a sound.`, performerId: a.id });
    else if (a.mute) out.push({ id: `mute:${a.id}`, text: `${a.name} is muted.`, performerId: a.id, fix: { label: "Unmute", run: (q) => ({ ...q, performers: q.performers.map((k) => (k.id === a.id ? { ...k, mute: false } : k)) }) } });
  }

  const spoken = lines.filter((c) => c.kind === "dialogue");
  const over = spoken.filter((c, i) => spoken.slice(0, i).some((b) => b.start + b.duration - c.start > 0.5));
  if (over.length) out.push({ id: "over", text: over.length === 1 ? `${name(over[0].performerId)} starts while somebody else is still talking.` : `${over.length} lines start while somebody else is still talking.`, clipId: over[0].id, performerId: over[0].performerId, fix: { label: "Take turns", run: (q) => settleDialogue(q) } });

  let heard: number | null = null;
  const gaps: { id: string; who: string; long: number }[] = [];
  for (const c of lines) {
    if (heard !== null && c.start - heard > LONG) gaps.push({ id: c.id, who: c.performerId, long: c.start - heard });
    heard = Math.max(heard ?? 0, c.start + c.duration);
  }
  if (gaps.length) out.push({ id: "gap", text: gaps.length === 1 ? `Nobody speaks for ${gaps[0].long.toFixed(1)} seconds before ${name(gaps[0].who)}.` : `There are ${gaps.length} silences longer than ${LONG} seconds.`, clipId: gaps[0].id, performerId: gaps[0].who, fix: { label: "Shorten", run: closeGaps } });
  return out;
}
