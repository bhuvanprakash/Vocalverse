import { expect, test } from "bun:test";
import { limit, loudness, master } from "../web/src/lib/audio/loudness";

const tone = (rate: number, seconds: number, amp: number, hz = 997) => Float32Array.from({ length: rate * seconds }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / rate));

test("loudness matches the reference tones of the standard at both common rates", () => {
  for (const rate of [44_100, 48_000]) {
    // BS.1770: a full-scale 997 Hz tone in one channel reads -3.01. EBU 3341 case 1: -23 dBFS in both channels reads -23.
    expect(loudness({ sampleRate: rate, channels: [tone(rate, 4, 1)] })).toBeCloseTo(-3.01, 1);
    const t = tone(rate, 20, 10 ** (-23 / 20));
    expect(loudness({ sampleRate: rate, channels: [t, t] })).toBeCloseTo(-23, 1);
    // Case 3: quiet passages around the loud one are left out.
    const mixed = Float32Array.from([...tone(rate, 10, 10 ** (-36 / 20)), ...tone(rate, 60, 10 ** (-23 / 20)), ...tone(rate, 10, 10 ** (-36 / 20))]);
    expect(Math.abs(loudness({ sampleRate: rate, channels: [mixed, mixed] }) + 23)).toBeLessThan(0.1);
  }
  expect(loudness({ sampleRate: 44_100, channels: [new Float32Array(44_100)] })).toBe(-Infinity);
});

test("the limiter never lets a peak through and leaves quiet sound alone", () => {
  const loud = tone(44_100, 1, 0.3), quiet = tone(44_100, 1, 0.3);
  loud[20_000] = 2.5;
  loud[20_050] = -1.9;
  limit([loud], 44_100, 0.89);
  expect(loud.reduce((m, v) => Math.max(m, Math.abs(v)), 0)).toBeLessThanOrEqual(0.8901);
  expect(loud.slice(0, 19_000)).toEqual(quiet.slice(0, 19_000));
});

test("mastering reaches its target with room at the top", () => {
  const speech = Float32Array.from(tone(44_100, 6, 0.08), (v, i) => v * (1 + 5 * Math.max(0, Math.sin(i / 3000)) ** 8));
  for (const target of [-14, -16, -23]) {
    const audio = { sampleRate: 44_100, channels: [speech.slice(), speech.slice()] };
    master(audio, target);
    expect(Math.abs(loudness(audio) - target)).toBeLessThan(0.3);
    expect(audio.channels[0].reduce((m, v) => Math.max(m, Math.abs(v)), 0)).toBeLessThanOrEqual(10 ** (-1 / 20) + 1e-3);
  }
});
