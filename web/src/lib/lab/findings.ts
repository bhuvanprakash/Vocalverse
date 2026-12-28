export interface Heard { id: string; kind: string; text: string; speaker: string; reviewStatus: string; rating: number | null; latencyMs: number; durationSec: number; notes: string }

/** Lines written as dialogue whose whole script is a noise. */
const NOISE_LINES = new Set(["strike-0-train", "strike-5-pigeon", "night-0", "night-2", "night-7"]);
const isNoise = (e: Heard) => e.kind === "sound" || e.kind === "foley" || NOISE_LINES.has(e.id);

const middle = (l: number[]) => { const v = [...l].sort((a, b) => a - b), n = v.length >> 1; return v.length ? Math.round(v.length % 2 ? v[n] : (v[n - 1] + v[n]) / 2) : 0; };

/** Sorts the listening sessions into speech and imitation. Counts recordings, so a line that was made twice counts twice. */
export function findings(all: Heard[], approved: readonly { id: string; text: string }[]) {
  const group = (list: Heard[]) => { const kept = list.filter((e) => e.reviewStatus === "approved"); return { list: [...kept, ...list.filter((e) => e.reviewStatus !== "approved")], kept: kept.length }; };
  return {
    all, talk: group(all.filter((e) => !isNoise(e))), noise: group(all.filter(isNoise)),
    short: middle(all.filter((e) => e.durationSec < 3).map((e) => e.latencyMs)), long: middle(all.filter((e) => e.durationSec > 5).map((e) => e.latencyMs)),
    /** Whether the recording that was judged is the one the app still carries. */
    recording: (e: Heard) => e.reviewStatus === "approved" && approved.some((t) => t.id === e.id && t.text === e.text),
  };
}
