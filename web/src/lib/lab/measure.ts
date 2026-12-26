/** Numbers read from the samples themselves. Nothing here judges how a voice sounds. */
export interface Measured {
  seconds: number;
  /** Seconds with sound in them. */
  voiced: number;
  rmsDb: number;
  peakDb: number;
  clipped: number;
  silenceRatio: number;
  /** Quiet stretches of 0.15 s or more between the first and last sound. */
  pauses: { from: number; to: number }[];
  /** Fundamental frequency in Hz over pitched frames, or null when too little of the clip is pitched. */
  f0: { median: number; low: number; high: number; semitones: number; share: number } | null;
}

const HOP = 0.01;
const db = (v: number) => 20 * Math.log10(Math.max(v, 1e-5));
const quantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];

/** Loudness in 10 ms steps. */
export function loudness(data: Float32Array, rate: number): Float32Array {
  const step = Math.max(1, Math.round(rate * HOP));
  const out = new Float32Array(Math.ceil(data.length / step));
  for (let i = 0; i < out.length; i += 1) {
    let sum = 0;
    const end = Math.min(data.length, (i + 1) * step);
    for (let j = i * step; j < end; j += 1) sum += data[j] * data[j];
    out[i] = Math.sqrt(sum / Math.max(1, end - i * step));
  }
  return out;
}

/** Pitch per 10 ms by normalised autocorrelation, 60 to 500 Hz. Zero means no clear pitch. */
export function pitchTrack(data: Float32Array, rate: number, gate: number): Float32Array {
  const skip = Math.max(1, Math.floor(rate / 11_025));
  const r = rate / skip;
  const x = new Float32Array(Math.floor(data.length / skip));
  for (let i = 0; i < x.length; i += 1) {
    let s = 0;
    for (let j = 0; j < skip; j += 1) s += data[i * skip + j];
    x[i] = s / skip;
  }
  const size = Math.round(r * 0.035);
  const min = Math.floor(r / 500);
  const max = Math.ceil(r / 60);
  const out = new Float32Array(Math.max(0, Math.floor((x.length - size - max) / (r * HOP))));
  const score = new Float32Array(max + 1);
  for (let f = 0; f < out.length; f += 1) {
    const at = Math.floor(f * r * HOP);
    let e0 = 0;
    for (let i = 0; i < size; i += 1) e0 += x[at + i] ** 2;
    if (Math.sqrt(e0 / size) < gate) continue;
    let best = 0;
    for (let lag = min; lag <= max; lag += 1) {
      let s = 0;
      let e = 0;
      for (let i = 0; i < size; i += 1) {
        s += x[at + i] * x[at + i + lag];
        e += x[at + i + lag] ** 2;
      }
      score[lag] = s / Math.sqrt(e0 * e || 1);
      best = Math.max(best, score[lag]);
    }
    if (best < 0.6) continue;
    // The first strong peak, so a multiple of the period is not mistaken for a lower voice.
    for (let lag = min + 1; lag < max; lag += 1) {
      if (score[lag] >= best * 0.9 && score[lag] >= score[lag - 1] && score[lag] >= score[lag + 1]) {
        out[f] = r / lag;
        break;
      }
    }
  }
  return out;
}

export function measure(data: Float32Array, rate: number): Measured {
  const env = loudness(data, rate);
  let peak = 0;
  let clipped = 0;
  for (const v of data) {
    const a = Math.abs(v);
    if (a > peak) peak = a;
    if (a >= 0.999) clipped += 1;
  }
  const gate = Math.max(0.004, peak * 0.03);
  const loud = Array.from(env, (v) => v >= gate);
  const first = loud.indexOf(true);
  const last = loud.lastIndexOf(true);
  const pauses: Measured["pauses"] = [];
  let voiced = 0;
  let energy = 0;
  let quiet = -1;
  for (let i = Math.max(0, first); i <= last; i += 1) {
    if (loud[i]) {
      if (quiet >= 0 && i - quiet >= 15) pauses.push({ from: quiet * HOP, to: i * HOP });
      quiet = -1;
      voiced += 1;
      energy += env[i] ** 2;
    } else if (quiet < 0) quiet = i;
  }
  const pitched = Array.from(pitchTrack(data, rate, gate)).filter((v) => v > 0).sort((a, b) => a - b);
  const low = quantile(pitched, 0.1);
  const high = quantile(pitched, 0.9);
  return {
    seconds: data.length / rate, voiced: voiced * HOP, rmsDb: db(Math.sqrt(energy / Math.max(1, voiced))), peakDb: db(peak), clipped,
    silenceRatio: env.length ? 1 - voiced / env.length : 1, pauses,
    f0: pitched.length < 10 ? null : { median: quantile(pitched, 0.5), low, high, semitones: 12 * Math.log2(high / low), share: Math.min(1, pitched.length / Math.max(1, voiced)) },
  };
}

/** Syllables by spelling rules, or null when the text has digits, whose reading we cannot know. */
export function syllables(text: string): number | null {
  if (/\p{N}/u.test(text)) return null;
  let n = 0;
  for (const word of text.match(/[\p{L}\p{M}]+/gu) ?? []) {
    if (/[a-z]/i.test(word)) {
      n += Math.max(1, (word.toLowerCase().replace(/([^aeiouyl])e$/, "$1").match(/[aeiouy]+/g) ?? []).length);
      continue;
    }
    // Indic scripts: every letter is a syllable unless a virama joins it to the next one.
    const letters = [...word.normalize("NFC")];
    let k = letters.filter((c, i) => /\p{L}/u.test(c) && !/[\u094D\u09CD\u0A4D\u0ACD\u0B4D\u0BCD\u0C4D\u0CCD\u0D4D]/.test(letters[i + 1] ?? "")).length;
    // Hindi drops the vowel of a bare final consonant.
    if (k > 1 && /[\u0915-\u0939\u0958-\u095F]$/.test(word)) k -= 1;
    n += Math.max(1, k);
  }
  return n || null;
}

/** How many times the longest repeated word should be heard, for scripts like "टिप टिप टिप टिप". */
export function expectedRepeats(text: string): number {
  const words = text.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? [];
  let best = 0;
  for (let i = 0, run = 1; i < words.length; i += 1) {
    run = i && words[i] === words[i - 1] ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

export interface Bursts { count: number; /** 0 is a metronome. */ spacing: number | null; level: number | null }
/** Separate bursts of sound, and how evenly they are spaced and voiced. An estimate: joined syllables count as one. */
export function bursts(data: Float32Array, rate: number): Bursts {
  const raw = loudness(data, rate);
  const env = raw.map((_, i) => (raw[Math.max(0, i - 1)] + raw[i] + raw[Math.min(raw.length - 1, i + 1)]) / 3);
  const top = env.reduce((a, b) => Math.max(a, b), 0);
  const peaks: { at: number; v: number }[] = [];
  let valley = 0;
  let cur: { at: number; v: number } | null = null;
  env.forEach((v, at) => {
    if (cur) {
      if (v > cur.v) cur = { at, v };
      else if (v < cur.v * 0.5) {
        peaks.push(cur);
        cur = null;
        valley = v;
      }
    } else {
      valley = Math.min(valley, v);
      if (v > top * 0.2 && v > valley * 2) cur = { at, v };
    }
  });
  if (cur) peaks.push(cur);
  const spread = (l: number[]) => {
    const mean = l.reduce((a, b) => a + b, 0) / l.length;
    return Math.sqrt(l.reduce((a, b) => a + (b - mean) ** 2, 0) / l.length) / mean;
  };
  return {
    count: peaks.length,
    spacing: peaks.length < 3 ? null : spread(peaks.slice(1).map((p, i) => (p.at - peaks[i].at) * HOP)),
    level: peaks.length < 2 ? null : spread(peaks.map((p) => p.v)),
  };
}
