import { lineAt } from "./events.ts";
import type { Clip, Project, Shot } from "./schema.ts";

export const SHOT_NAME: Record<Shot, string> = { auto: "Automatic", close: "Close-up", wide: "Whole stage", low: "From below", high: "From above", two: "Two together", circle: "Slow circle" };

/** Lines the camera can go to, in the order they are heard. A background loop never gets a shot. */
export const shotLines = (p: Project): Clip[] => p.clips.filter((c) => !c.loop).sort((a, b) => a.start - b.start);

/** Seconds the camera sets off before a voice starts, so it has arrived by then. */
const LEAD = 0.75;
/** The line to look at: the one being spoken, then the one about to be, then the one that just finished. */
export function focusClipAt(p: Project, t: number, read = false): Clip | null {
  const now = lineAt(p, t, read);
  return now && t < now.start + now.duration ? now : lineAt(p, t + LEAD, read) ?? now;
}

const LOUD = new Set(["angry", "proud", "dramatic"]), SMALL = new Set(["sad", "scared", "shy", "tired", "nervous"]);
/** A first cut of the whole scene from plain rules: open wide, answer in twos, look up at the proud and down on the frightened, never the same shot twice running. */
export function planShots(p: Project): Project {
  const lines = shotLines(p), shot = new Map<string, Shot>();
  let last: Shot | null = null;
  lines.forEach((c, i) => {
    const who = p.performers.find((a) => a.id === c.performerId), mood = c.emotion ?? who?.emotion ?? "neutral";
    const answers = i > 0 && lines[i - 1].performerId !== c.performerId && c.start - lines[i - 1].start - lines[i - 1].duration < 1.5;
    const wish: Shot[] = [
      ...(i === 0 ? ["wide" as const] : i === lines.length - 1 && lines.length > 2 ? ["circle" as const] : []),
      ...(LOUD.has(mood) ? ["low" as const] : SMALL.has(mood) ? ["high" as const] : mood === "whispering" || mood === "suspicious" || /[!?]\s*$/.test(c.text) ? ["close" as const] : []),
      ...(answers ? ["two" as const] : []), "close", "auto",
    ];
    last = wish.find((s) => s !== last) ?? "auto";
    shot.set(c.id, last);
  });
  return { ...p, clips: p.clips.map((c) => (shot.has(c.id) && c.shot !== shot.get(c.id) ? { ...c, shot: shot.get(c.id)! } : c)) };
}
