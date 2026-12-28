import { listen } from "./listen.ts";
import { drive, type Moment, type Subject } from "./perform.ts";
import type { Channels } from "./render.ts";
import { subjectOf, type SubjectId } from "./subjects.ts";

const RATE = 22050;
const made = new Map<SubjectId, Promise<unknown>>();

export const decodeVoice = async (data: ArrayBuffer) => (await new OfflineAudioContext(1, 1, RATE).decodeAudioData(data)).getChannelData(0);

/** Cuts the object out of its recording, once. */
export function forged(s: Subject): Promise<unknown> {
  const known = made.get(s.id);
  if (known) return known;
  const making = s.cast ? Promise.all(s.cast.map((id) => forged(subjectOf(id)))) : (async () => {
    const res = await fetch(s.take);
    if (!res.ok) throw new Error("The recording did not load.");
    return s.forge(await decodeVoice(await res.arrayBuffer()), RATE);
  })();
  made.set(s.id, making);
  // A failed download may work the next time.
  making.catch(() => made.delete(s.id));
  return making;
}

/** The same, out of any voice at all. */
export function forgeFrom(s: Subject, voice: Float32Array): unknown {
  const heard = listen(voice, RATE);
  if (!heard) throw new Error("No clear voice was heard. Come closer to the microphone and say it louder.");
  return s.forge(voice, RATE, heard);
}

/** A performance as plain audio, made faster than it plays. */
export async function record(s: Subject, f: unknown, o: { seconds: number; moment: (t: number) => Moment; calls?: number[]; /** Only this one of several people. */ only?: SubjectId }): Promise<Channels> {
  const ctx = new OfflineAudioContext(2, Math.ceil(o.seconds * 44100), 44100), playing = s.on(ctx, ctx.destination, f);
  if (o.only) for (const [who, voice] of Object.entries(playing.voices ?? {})) if (who !== o.only) voice.disconnect();
  // Small steps, so that what glides on the page glides in the file.
  for (let t = 0; t < o.seconds; t += 0.05) playing.set(t, o.moment(t));
  drive({ ...playing, set: () => {} }, 0.15, { t: 0, n: 0 }, o.seconds - 0.5, o.moment);
  for (const t of o.calls ?? []) playing.call?.(0.15 + t, o.moment(t));
  const sound = await ctx.startRendering();
  return { channels: [sound.getChannelData(0), sound.getChannelData(1)], sampleRate: sound.sampleRate };
}

/** Joins the end to the beginning, so it can go round for ever. */
export function looped({ channels, sampleRate }: Channels, over = 1): Channels {
  const n = Math.floor(over * sampleRate), size = channels[0].length - n;
  return { sampleRate, channels: channels.map((c) => Float32Array.from({ length: size }, (_, i) => (i < n ? c[i] * Math.sin((i / n) * Math.PI / 2) + c[size + i] * Math.cos((i / n) * Math.PI / 2) : c[i]))) };
}

/** Goes round without a seam or a missed step: four beats always last exactly four beats, so the end is cut on a whole number of them. */
export async function recordLoop(s: Subject, f: unknown, m: Moment, atLeast = 12): Promise<Channels> {
  const bar = 4 / m.speed, seconds = bar * Math.ceil(atLeast / bar), over = 1;
  return looped(await record(s, f, { seconds: seconds + over, moment: () => ({ ...m, side: 0, away: 0 }) }), over);
}
