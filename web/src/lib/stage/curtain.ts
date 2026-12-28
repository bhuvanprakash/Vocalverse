import { create } from "zustand";

/** Whether the studio shows the people behind the voices, and since when. */
export const useCurtain = create<{ open: boolean; at: number }>(() => ({ open: false, at: -1e9 }));
export const setCurtain = (open: boolean, now = false) => useCurtain.setState({ open, at: now ? -1e9 : performance.now() });

const RISE = 1.3, FALL = 0.5;
const gap = (n: number) => Math.min(0.4, 3 / Math.max(1, n));
/** How long the whole cast takes to appear. */
export const revealSeconds = (n: number) => gap(n) * (n - 1) + RISE;
/** Seconds into the reveal, or null when nothing is being revealed. */
export function revealing(n: number): number | null {
  const { open, at } = useCurtain.getState(), t = (performance.now() - at) / 1000;
  return open && t < revealSeconds(n) + 0.8 ? t : null;
}
/** 0 is only the object, 1 is only the person. They come out one after another, and leave together. */
export function revealed(turn: number, n: number, still = false): number {
  const { open, at } = useCurtain.getState(), t = (performance.now() - at) / 1000;
  if (still) return open ? 1 : 0;
  return Math.max(0, Math.min(1, open ? (t - turn * gap(n)) / RISE : 1 - t / FALL));
}
/** Whose turn it is to appear. */
export const turnAt = (t: number, n: number) => Math.min(n - 1, Math.floor(t / gap(n)));

/** The line whose camera shot is being tried out while nothing plays. */
export const useShot = create<{ clipId: string | null; /** An audience is looking: no headphones on the stage, no names but the speaker's. */ clean: boolean; /** Pixels per point while a video is recorded, 0 otherwise. */ film: number }>(() => ({ clipId: null, clean: false, film: 0 }));
export const setFilming = (film: number) => useShot.setState({ film });
export const setClean = (clean: boolean) => useShot.setState({ clean });
export const tryShot = (clipId: string | null) => useShot.setState({ clipId });
