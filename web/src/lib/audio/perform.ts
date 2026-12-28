import type { ActorId } from "../types.ts";
import { addRoom } from "./finish.ts";
import type { Heard } from "./listen.ts";

/** `become`: 0 is the person, 1 is the object. `speed`: beats a second. `side` -1 to 1 and `away` 0 to 1 place it. */
export interface Moment {
  become: number; speed: number; side: number; away: number;
  /** When several people share the scene, how far each of them has got. */
  each?: Partial<Record<SubjectId, number>>;
}
export type SubjectId = "train" | "rain" | "thunder" | "wind" | "sea" | "horse" | "heart" | "cooker" | "storm";
export interface Playing {
  beat(when: number, m: Moment, n: number): void;
  /** The one thing it does when asked: a whistle, a strike. */
  call?(when: number, m: Moment): void;
  set(when: number, m: Moment): void;
  stop(): void;
  /** Each voice on its own, for whoever moves the stage to it. */
  voices?: Partial<Record<SubjectId, AudioNode>>;
}
/** Somebody who turns into the thing they are saying. */
export interface Subject<F = unknown> {
  id: SubjectId;
  /** Who plays it on the opening show, if anybody does. */
  actor?: ActorId;
  name: string;
  title: string;
  about: string;
  watch: string;
  take: string;
  /** What to say to become it yourself. */
  say?: string;
  /** The others this one is made of. */
  cast?: readonly SubjectId[];
  call?: string;
  pace: { label: string; min: number; max: number; step: number; start: number; show: (v: number) => string };
  /** `heard` says where the words are in a voice nobody has marked by hand. */
  forge(voice: Float32Array, sampleRate: number, heard?: Heard | null): F;
  /** Every sound that was made, for the test that nothing comes from anywhere but the voice. */
  parts(f: F): Float32Array[];
  on(ctx: BaseAudioContext, out: AudioNode, f: F): Playing;
  scene: { seconds: number; calls: number[]; moment: (t: number) => Moment };
}

export const ease = (a: number, b: number, t: number) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/** Somewhere on the platform to make a noise from. The same on a live context and an offline one. */
export function placed(ctx: BaseAudioContext, out: AudioNode, sampleRate: number, room: number) {
  const gain = (value: number, to: AudioNode) => { const g = ctx.createGain(); g.gain.value = value; g.connect(to); return g; };
  const end = gain(1, out), air = ctx.createBiquadFilter(), pan = ctx.createStereoPanner(), near = gain(1, air);
  air.type = "lowpass";
  air.frequency.value = 11000;
  air.connect(pan).connect(end);
  addRoom(ctx, "station", room, pan, end);
  const sounding = new Set<AudioBufferSourceNode>();
  return {
    buffer(...channels: Float32Array[]) {
      const b = ctx.createBuffer(channels.length, channels[0].length, sampleRate);
      channels.forEach((c, i) => b.getChannelData(i).set(c));
      return b;
    },
    play(b: AudioBuffer, when: number, level: number, rate = 1): AudioParam | null {
      if (level < 0.01) return null;
      const src = ctx.createBufferSource(), g = gain(level, near);
      src.buffer = b;
      src.playbackRate.value = rate;
      src.connect(g);
      src.start(Math.max(0, when));
      sounding.add(src);
      src.onended = () => { g.disconnect(); sounding.delete(src); };
      return g.gain;
    },
    /** Goes on for ever, silent until it is turned up. */
    bed(b: AudioBuffer): AudioParam {
      const src = ctx.createBufferSource(), g = gain(0, near);
      src.buffer = b;
      src.loop = true;
      src.connect(g);
      src.start();
      sounding.add(src);
      return g.gain;
    },
    place(when: number, m: Moment) {
      near.gain.setTargetAtTime(1 / (1 + 7 * m.away * m.away), when, 0.05);
      air.frequency.setTargetAtTime(11000 * 0.1 ** m.away, when, 0.05);
      pan.pan.setTargetAtTime(m.side, when, 0.05);
    },
    stop() {
      const t = ctx.currentTime;
      end.gain.setTargetAtTime(0, t, 0.03);
      for (const s of sounding) s.stop(t + 0.2);
      setTimeout(() => end.disconnect(), 400);
    },
  };
}

/** Lays out the beats up to a moment, and says where the next one falls. */
export function drive(playing: Playing, zero: number, next: { t: number; n: number }, until: number, moment: (t: number) => Moment): void {
  while (next.t < until) {
    const m = moment(next.t);
    playing.set(zero + next.t, m);
    playing.beat(zero + next.t, m, next.n);
    // Nobody is a metronome: each group of four leans on its first beat.
    next.t += (1 / m.speed) * (next.n % 4 === 0 ? 1.04 : next.n % 4 === 3 ? 0.97 : 0.995);
    next.n += 1;
  }
}
