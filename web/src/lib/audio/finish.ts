import type { Room, SoundFinish } from "../project/schema.ts";

/** Seconds a room rings, and how much of the top end its walls keep. */
export const ROOMS: Record<Room, { name: string; seconds: number; bright: number; early: number }> = {
  none: { name: "As recorded", seconds: 0, bright: 0, early: 0 },
  room: { name: "Small room", seconds: 0.45, bright: 0.45, early: 0.004 },
  station: { name: "Station hall", seconds: 1.6, bright: 0.35, early: 0.022 },
  theatre: { name: "Theatre", seconds: 1.1, bright: 0.28, early: 0.015 },
  temple: { name: "Stone temple", seconds: 2.6, bright: 0.5, early: 0.028 },
  cave: { name: "Cave", seconds: 3.4, bright: 0.14, early: 0.04 },
};
export const FINISHES: Record<SoundFinish, string> = { natural: "As mixed", warm: "Warm", clear: "Clear speech", close: "Close and even" };

/** How long the scene keeps sounding after its last word. */
export const tailOf = (room: Room) => ROOMS[room].seconds * 0.8;

const made = new Map<string, AudioBuffer>();
/** The sound of an empty room, worked out here and the same every time. It is only ever heard through a voice. */
function impulse(ctx: BaseAudioContext, room: Room): AudioBuffer {
  const key = `${room}:${ctx.sampleRate}`, known = made.get(key);
  if (known) return known;
  const { seconds, bright, early } = ROOMS[room], n = Math.ceil(seconds * ctx.sampleRate), wait = Math.floor(early * ctx.sampleRate);
  const buffer = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let side = 0; side < 2; side += 1) {
    const out = buffer.getChannelData(side);
    let seed = 7919 + side * 104729, soft = 0;
    for (let i = wait; i < n; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const t = (i - wait) / (n - wait);
      // Walls swallow the top first, so a tail gets darker as it fades.
      soft += (seed / 2 ** 31 - soft) * Math.max(0.03, bright * (1 - t * 0.7));
      out[i] = soft * 10 ** (-3 * t);
    }
  }
  made.set(key, buffer);
  return buffer;
}

export function addRoom(ctx: BaseAudioContext, room: Room, amount: number, input: AudioNode, output: AudioNode): void {
  if (room === "none" || amount <= 0) return;
  const hall = ctx.createConvolver(), wet = ctx.createGain();
  hall.buffer = impulse(ctx, room);
  wet.gain.value = amount * 1.6;
  input.connect(hall).connect(wet).connect(output);
}

/** The last touch on the whole mix. */
export function addFinish(ctx: BaseAudioContext, finish: SoundFinish, input: AudioNode, output: AudioNode): void {
  const eq = (type: BiquadFilterType, frequency: number, gain: number, q = 0.7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.gain.value = gain; f.Q.value = q; return f; };
  if (finish === "warm") input.connect(eq("lowshelf", 220, 3)).connect(eq("highshelf", 5200, -3.5)).connect(output);
  else if (finish === "clear") input.connect(eq("highpass", 95, 0)).connect(eq("peaking", 380, -2.5, 0.9)).connect(eq("peaking", 3000, 3.5, 0.8)).connect(eq("highshelf", 8000, 2)).connect(output);
  else if (finish === "close") {
    const press = ctx.createDynamicsCompressor();
    press.threshold.value = -30;
    press.knee.value = 10;
    press.ratio.value = 4;
    press.attack.value = 0.008;
    press.release.value = 0.18;
    input.connect(press).connect(output);
  } else input.connect(output);
}
