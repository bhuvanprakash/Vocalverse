import type { Clip, Project } from "./schema.ts";
import { familyOf } from "./takes.ts";

const STRETCH = 1.25;

/**
 * Puts each line back where its counterpart sits. A line that is up to a quarter too long or short is played
 * faster or slower to match; anything beyond that keeps its natural speed and pushes the next line later.
 */
export function matchTiming(p: Project, model: Project): Project {
  const of = (c: Clip) => model.clips.find((k) => k.id === c.id) ?? model.clips.find((k) => familyOf(k) === familyOf(c));
  const placed = new Map<string, Clip>();
  let free = 0;
  for (const c of p.clips.filter((k) => !k.loop).sort((a, b) => (of(a)?.start ?? a.start) - (of(b)?.start ?? b.start))) {
    const slot = of(c);
    const base = c.baseRate ?? c.rate;
    const natural = (c.duration * c.rate) / base;
    const want = slot ? natural / slot.duration : 1;
    const k = c.assetId && slot && want <= STRETCH && want >= 1 / STRETCH ? Math.min(2 / base, Math.max(0.5 / base, want)) : 1;
    const start = c.kind === "dialogue" ? Math.max(slot?.start ?? c.start, free) : slot?.start ?? c.start;
    const next = { ...c, start, rate: base * k, baseRate: k === 1 ? null : base, duration: natural / k };
    placed.set(c.id, next);
    if (c.kind === "dialogue") free = next.start + next.duration + 0.05;
  }
  // Background beds simply run as long as they did.
  const bed = (c: Clip): Clip => { const slot = c.loop ? of(c) : undefined; return slot?.loop ? { ...c, start: slot.start, duration: slot.duration } : c; };
  return { ...p, clips: p.clips.map((c) => placed.get(c.id) ?? bed(c)) };
}
