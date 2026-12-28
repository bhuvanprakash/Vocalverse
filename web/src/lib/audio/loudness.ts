import type { Channels } from "./render.ts";

type Biquad = [b0: number, b1: number, b2: number, a1: number, a2: number];
/** The two filters of ITU-R BS.1770, worked out for any sample rate: a lift for the head, then a cut of the deep lows. */
function weighting(rate: number): Biquad[] {
  const shelf = (): Biquad => {
    const K = Math.tan((Math.PI * 1681.974450955533) / rate), Q = 0.7071752369554196, Vh = 10 ** (3.999843853973347 / 20), Vb = Vh ** 0.4996667741545416, a0 = 1 + K / Q + K * K;
    return [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
  };
  const pass = (): Biquad => {
    const K = Math.tan((Math.PI * 38.13547087602444) / rate), Q = 0.5003270373238773, a0 = 1 + K / Q + K * K;
    return [1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
  };
  return [shelf(), pass()];
}

/** Integrated loudness in LUFS, silence and quiet passages left out as the standard asks. -Infinity when there is nothing to hear. */
export function loudness({ channels, sampleRate }: Channels): number {
  const hop = Math.round(sampleRate * 0.1), n = Math.floor((channels[0]?.length ?? 0) / hop);
  if (!n) return -Infinity;
  const power = new Float64Array(n);
  for (const data of channels) {
    const [f, g] = weighting(sampleRate);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0;
    for (let i = 0; i < n * hop; i += 1) {
      const x = data[i], y = f[0] * x + f[1] * x1 + f[2] * x2 - f[3] * y1 - f[4] * y2, z = y + g[1] * y1 + g[2] * y2 - g[3] * z1 - g[4] * z2;
      x2 = x1; x1 = x; y2 = y1; y1 = y; z2 = z1; z1 = z;
      power[Math.floor(i / hop)] += (z * z) / hop;
    }
  }
  // Blocks of 0.4 seconds, one every 0.1. Something shorter than that is one block.
  const wide = Math.min(4, n), blocks = Array.from({ length: n - wide + 1 }, (_, i) => { let s = 0; for (let k = 0; k < wide; k += 1) s += power[i + k]; return s / wide; });
  const lufs = (v: number) => -0.691 + 10 * Math.log10(v), mean = (l: number[]) => l.reduce((s, v) => s + v, 0) / l.length;
  const heard = blocks.filter((v) => lufs(v) > -70);
  if (!heard.length) return -Infinity;
  const floor = lufs(mean(heard)) - 10;
  return lufs(mean(heard.filter((v) => lufs(v) > floor)));
}

/** Holds every sample under the ceiling. The level starts to dip 5 ms early, so a loud consonant is turned down and not cut off. */
export function limit(channels: Float32Array[], sampleRate: number, ceiling: number): void {
  const n = channels[0].length, ahead = Math.max(1, Math.round(sampleRate * 0.005)), back = 1 - Math.exp(-1 / (sampleRate * 0.08));
  const need = new Float32Array(n).fill(1);
  for (let i = 0; i < n; i += 1) { let top = 0; for (const c of channels) top = Math.max(top, Math.abs(c[i])); if (top > ceiling) need[i] = ceiling / top; }
  // Walking backwards gives the early dip; walking forwards gives the slow return.
  for (let i = n - 2; i >= 0; i -= 1) need[i] = Math.min(need[i], need[i + 1] + 1 / ahead);
  let g = 1;
  for (let i = 0; i < n; i += 1) { g = Math.min(need[i], g + (1 - g) * back); for (const c of channels) c[i] *= g; }
}

/** Brings a finished mix to a loudness and keeps its peaks under -1 dB. Tried a few times, because holding the peaks down takes a little loudness away. */
export function master(audio: Channels, target: number): void {
  const dry = audio.channels.map((c) => c.slice());
  let gain = 10 ** ((target - loudness(audio)) / 20);
  if (!Number.isFinite(gain)) return;
  for (let round = 0; round < 4; round += 1) {
    audio.channels.forEach((c, k) => { for (let i = 0; i < c.length; i += 1) c[i] = dry[k][i] * gain; });
    limit(audio.channels, audio.sampleRate, 10 ** (-1 / 20));
    const off = target - loudness(audio);
    if (Math.abs(off) < 0.1) break;
    gain = Math.min(gain * 10 ** (off / 20), 100);
  }
}
