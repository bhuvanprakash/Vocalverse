import { placed, type Moment, type Subject } from "./perform.ts";

/** What most sounds come down to: something that happens on the beat, and something that never stops. */
export interface Kit {
  sampleRate: number;
  /** `hits[stage][n]`, from the person to the thing. */
  hits: Float32Array[][];
  /** One or two channels each. */
  beds: Float32Array[][];
  /** The person's own call, and the thing's. */
  call?: [Float32Array, Float32Array];
}
type Told = Omit<Subject<Kit>, "parts" | "on"> & {
  room: number;
  loud: (m: Moment) => number;
  bed: (m: Moment, i: number) => number;
  /** How far beat `n` is moved from its place, in beats. */
  late?: (n: number, m: Moment) => number;
};

export function fromKit({ room, loud, bed, late, ...rest }: Told): Subject<Kit> {
  return {
    ...rest,
    parts: (f) => [...f.hits.flat(), ...f.beds.flat(), ...(f.call ?? [])],
    on(ctx, out, f) {
      const p = placed(ctx, out, f.sampleRate, room), last = f.hits.length - 1;
      const hits = f.hits.map((stage) => stage.map((h) => p.buffer(h))), beds = f.beds.map((b) => p.bed(p.buffer(...b))), calls = f.call?.map((c) => p.buffer(c));
      const mix = (become: number) => [Math.cos((become * Math.PI) / 2), Math.sin((become * Math.PI) / 2)];
      return {
        beat(when, m, n) {
          const place = m.become * last, k = Math.min(last - 1, Math.floor(place)), [a, b] = mix(place - k), at = when + (late?.(n, m) ?? 0) / m.speed;
          p.play(hits[k][n % hits[k].length], at, loud(m) * a);
          p.play(hits[k + 1][n % hits[k].length], at, loud(m) * b);
        },
        call: calls && ((when, m) => mix(m.become).forEach((g, i) => p.play(calls[i], when, 0.9 * g))),
        set(when, m) {
          beds.forEach((g, i) => g.setTargetAtTime(bed(m, i), when, 0.15));
          p.place(when, m);
        },
        stop: p.stop,
      };
    },
  };
}
