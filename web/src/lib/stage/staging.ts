export const REVEAL_SECONDS = 9;

/** Each beat of the reveal, 0 to 1. Order: spotlight, set opens, camera pulls back, train, booth, cloud, pigeon. */
export interface Staging {
  spot: number;
  open: number;
  camera: number;
  train: number;
  cloud: number;
  booth: number;
  pigeon: number;
}

const WINDOWS: Record<keyof Staging, [number, number]> = {
  spot: [0, 0.6],
  open: [0.4, 2.2],
  camera: [0.6, 5],
  train: [1.4, 2.8],
  cloud: [2.8, 4.4],
  booth: [4.4, 5.2],
  pigeon: [5.8, 7],
};

export const smooth = (v: number) => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};

/** Pure function of show time, so pausing the show freezes the set and replay restarts it. */
export function stagingAt(seconds: number, out: Staging): Staging {
  for (const key of Object.keys(WINDOWS) as (keyof Staging)[]) {
    const [from, to] = WINDOWS[key];
    out[key] = smooth((seconds - from) / (to - from));
  }
  return out;
}

export const closedStage = (): Staging => ({ spot: 0, open: 0, camera: 0, train: 0, cloud: 0, booth: 0, pigeon: 0 });
export const openStage = (): Staging => ({ spot: 1, open: 1, camera: 1, train: 1, cloud: 1, booth: 1, pigeon: 1 });
