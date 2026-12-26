export interface Spectrogram {
  /** Decibels below the loudest bin mapped to 0..255, column by column, lowest frequency first. */
  cells: Uint8Array;
  columns: number;
  bins: number;
  topHz: number;
}
export const FLOOR_DB = 80;

/** In-place radix-2 transform. Length must be a power of two. */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len;
    for (let k = 0; k < len / 2; k += 1) {
      const c = Math.cos(a * k);
      const s = Math.sin(a * k);
      for (let i = k; i < n; i += len) {
        const j = i + len / 2;
        const r = re[j] * c - im[j] * s;
        const m = re[j] * s + im[j] * c;
        re[j] = re[i] - r;
        im[j] = im[i] - m;
        re[i] += r;
        im[i] += m;
      }
    }
  }
}

export function spectrogram(data: Float32Array, rate: number, maxColumns = 1200, topHz = 8000): Spectrogram {
  const size = 1024;
  const top = Math.min(topHz, rate / 2);
  const bins = Math.max(1, Math.floor((top / rate) * size));
  const columns = Math.max(1, Math.min(maxColumns, Math.ceil(data.length / 128)));
  const levels = new Float32Array(columns * bins);
  const re = new Float32Array(size);
  const im = new Float32Array(size);
  let peak = 1e-9;
  for (let c = 0; c < columns; c += 1) {
    const mid = Math.floor(((c + 0.5) / columns) * data.length) - size / 2;
    for (let i = 0; i < size; i += 1) re[i] = (data[mid + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)));
    im.fill(0);
    fft(re, im);
    for (let b = 0; b < bins; b += 1) {
      const v = Math.hypot(re[b], im[b]);
      levels[c * bins + b] = v;
      if (v > peak) peak = v;
    }
  }
  const cells = new Uint8Array(levels.length);
  for (let i = 0; i < levels.length; i += 1) cells[i] = Math.max(0, Math.round(255 * (1 + (20 * Math.log10(levels[i] / peak + 1e-9)) / FLOOR_DB)));
  return { cells, columns, bins, topHz: top };
}
