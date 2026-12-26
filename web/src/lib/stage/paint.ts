/** The arithmetic behind every surface. No three.js and no page here, so a worker can run it. */
export const hash = (x: number, y: number) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
export const mod = (a: number, n: number) => ((a % n) + n) % n;
const fade = (t: number) => t * t * (3 - 2 * t);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const step = (a: number, b: number, v: number) => fade(Math.max(0, Math.min(1, (v - a) / (b - a))));

/** Value noise that tiles every `p` cells. */
export function noise(x: number, y: number, p: number, q = p): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const u = fade(x - xi), v = fade(y - yi);
  const at = (i: number, j: number) => hash(mod(xi + i, p), mod(yi + j, q));
  return mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v);
}
export function fbm(u: number, v: number, p: number, octaves = 4): number {
  let sum = 0, amp = 0.5, total = 0;
  for (let o = 0; o < octaves; o += 1, p *= 2, amp *= 0.5) {
    sum += noise(u * p + o * 17, v * p + o * 31, p) * amp;
    total += amp;
  }
  return sum / total;
}

type RGB = [number, number, number];
interface Texel { c: RGB; h: number; r: number }
const tint = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const blend = (a: RGB, b: RGB, t: number): RGB => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Bricks in running bond; returns the brick's id and how deep inside it we are. */
function bond(u: number, v: number, cols: number, rows: number, gap: number) {
  const row = Math.floor(v * rows);
  const x = u * cols + (row % 2) * 0.5;
  const col = mod(Math.floor(x), cols);
  const fx = x - Math.floor(x), fy = v * rows - row;
  const edge = Math.min(Math.min(fx, 1 - fx) * (rows / cols) * 1.4, Math.min(fy, 1 - fy));
  return { id: hash(col + 7, row + 13), solid: step(gap * 0.4, gap, edge) };
}

/** Colours are sRGB 0..255. White-ish surfaces are meant to be tinted by the material. */
const RECIPES = {
  /** Worn stone platform with rain standing in the low spots. */
  platform: (u: number, v: number): Texel => {
    const b = bond(u, v, 3, 4, 0.03);
    const grain = fbm(u, v, 48, 3), stain = fbm(u, v, 4, 5);
    const pool = step(0.5, 0.6, fbm(u + 0.37, v + 0.11, 3, 4) + (1 - b.solid) * 0.05);
    const dry = tint(blend([126, 118, 108], [96, 94, 96], b.id), (0.62 + stain * 0.5) * (0.82 + grain * 0.36) * (0.45 + 0.55 * b.solid));
    return { c: tint(dry, 1 - pool * 0.5), h: mix(b.solid * 0.55 + grain * 0.22 + b.id * 0.08, 0.6, pool), r: mix(0.5 + grain * 0.28 - stain * 0.15, 0.03, pool) };
  },
  brick: (u: number, v: number): Texel => {
    const b = bond(u, v, 6, 16, 0.13);
    const grain = fbm(u, v, 40, 3), soot = fbm(u, v, 3, 5);
    const face = tint(blend([150, 70, 48], [104, 46, 36], b.id), 0.72 + grain * 0.5);
    return { c: tint(blend([112, 104, 94], face, b.solid), 0.55 + soot * 0.7), h: b.solid * 0.7 + grain * 0.3, r: 0.86 + grain * 0.12 };
  },
  /** Limewash over brick, stained by many monsoons and flaking near damp patches. */
  plaster: (u: number, v: number): Texel => {
    const big = fbm(u, v, 3, 6), grain = fbm(u, v, 56, 3), runs = noise(u * 36, v * 2, 36, 2);
    const gone = step(0.69, 0.72, fbm(u + 0.2, v + 0.6, 5, 5));
    const wall = tint([236, 230, 218], (0.62 + big * 0.42) * (0.9 + grain * 0.14) * (0.88 + runs * 0.16));
    const under = RECIPES.brick(u, v);
    return { c: blend(wall, under.c, gone), h: mix(0.75 + grain * 0.08 + big * 0.1, under.h * 0.5, gone), r: 0.88 };
  },
  planks: (u: number, v: number): Texel => {
    const n = 6, plank = Math.floor(v * n), f = v * n - plank;
    const id = hash(plank, 5);
    const warp = fbm(u, v, 4, 3) * 0.5;
    const grain = noise(u * 5 + id * 9, (v + warp * 0.06) * 150, 5, 150) * 0.6 + noise(u * 24, v * 220, 24, 220) * 0.4;
    const gap = step(0.0, 0.05, Math.min(f, 1 - f));
    const wear = fbm(u, v, 6, 4);
    return { c: tint(blend([150, 104, 66], [98, 62, 38], id * 0.6 + grain * 0.5), (0.55 + wear * 0.6) * (0.2 + 0.8 * gap)), h: gap * 0.7 + grain * 0.3, r: 0.62 + grain * 0.25 - wear * 0.12 };
  },
  /** Old gloss paint: tinted by the material; chips and soot come from here. */
  paint: (u: number, v: number): Texel => {
    const orange = fbm(u, v, 64, 2), grime = fbm(u, v, 4, 6);
    const chip = step(0.715, 0.735, fbm(u + 0.4, v + 0.8, 12, 5));
    const k = 0.62 + grime * 0.6;
    return { c: blend(tint([238, 234, 228], k), [58, 44, 38], chip), h: 0.6 + orange * 0.05 - chip * 0.35, r: mix(0.2 + (1 - grime) * 0.4, 0.85, chip) };
  },
  iron: (u: number, v: number): Texel => {
    const cast = fbm(u, v, 60, 3), rust = step(0.52, 0.74, fbm(u, v, 6, 6));
    return { c: blend(tint([74, 74, 78], 0.7 + cast * 0.5), tint([124, 66, 38], 0.6 + cast * 0.6), rust * 0.75), h: cast * 0.6 + rust * 0.2, r: 0.42 + cast * 0.2 + rust * 0.35 };
  },
  /** Woven cloth. */
  cloth: (u: number, v: number): Texel => {
    const n = 64, x = u * n, y = v * n;
    const over = (Math.floor(x) + Math.floor(y)) % 2 === 0;
    const a = Math.sin((x % 1) * Math.PI), b = Math.sin((y % 1) * Math.PI);
    const h = over ? a * 0.6 + b * 0.4 : b * 0.6 + a * 0.4;
    const fuzz = fbm(u, v, 24, 4);
    return { c: tint([240, 238, 234], (0.62 + h * 0.3) * (0.8 + fuzz * 0.36)), h: h * 0.8 + fuzz * 0.3, r: 0.92 };
  },
  /** Chunky wool: columns of slanted stitches. */
  knit: (u: number, v: number): Texel => {
    const n = 14, x = u * n, f = x % 1, side = f < 0.5 ? f * 2 : 2 - f * 2;
    const y = (v * n * 1.4 + (f < 0.5 ? f : 1 - f) * 1.1) % 1;
    const h = Math.sqrt(Math.max(0, Math.sin(side * Math.PI * 0.92 + 0.12) * Math.sin(y * Math.PI)));
    const fuzz = fbm(u, v, 40, 3);
    return { c: tint([242, 240, 236], (0.42 + h * 0.52) * (0.86 + fuzz * 0.26)), h: h + fuzz * 0.12, r: 0.96 };
  },
  skin: (u: number, v: number): Texel => {
    const pore = fbm(u, v, 90, 2), tone = fbm(u, v, 5, 4);
    return { c: tint([244, 240, 236], 0.86 + tone * 0.16 + pore * 0.05), h: pore * 0.35 + tone * 0.2, r: 0.5 + pore * 0.16 };
  },
  cotton: (u: number, v: number): Texel => {
    const a = fbm(u, v, 10, 6), strands = Math.abs(fbm(u + 0.3, v, 18, 4) - 0.5) * 2;
    return { c: tint([240, 240, 246], 0.66 + a * 0.4), h: a * 0.8 + (1 - strands) * 0.4, r: 1 };
  },
} satisfies Record<string, (u: number, v: number) => Texel>;
export type SurfaceName = keyof typeof RECIPES;

const DEPTH: Record<SurfaceName, number> = { platform: 3.4, brick: 5, plaster: 3.4, planks: 4, paint: 2.2, iron: 2.6, cloth: 2.6, knit: 5, skin: 0.9, cotton: 5 };

export const SURFACES = Object.keys(RECIPES) as SurfaceName[];

export interface Pixels { size: number; map: Uint8Array; normal: Uint8Array; rough: Uint8Array }

export function bake(name: SurfaceName): Pixels {
  const size = name === "platform" || name === "plaster" || name === "brick" || name === "planks" ? 512 : 256;
  const recipe: (u: number, v: number) => Texel = RECIPES[name];
  const heights = new Float32Array(size * size);
  const col = new Uint8Array(size * size * 4), nor = new Uint8Array(size * size * 4), rou = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1, i += 1) {
      const t = recipe(x / size, y / size);
      heights[i] = t.h;
      const j = i * 4;
      col[j] = Math.min(255, t.c[0]);
      col[j + 1] = Math.min(255, t.c[1]);
      col[j + 2] = Math.min(255, t.c[2]);
      rou[j] = rou[j + 1] = rou[j + 2] = Math.max(0, Math.min(255, t.r * 255));
      col[j + 3] = rou[j + 3] = 255;
    }
  }
  const at = (x: number, y: number) => heights[mod(y, size) * size + mod(x, size)];
  const k = DEPTH[name] * (size / 512);
  for (let y = 0, i = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1, i += 1) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * k, dy = (at(x, y - 1) - at(x, y + 1)) * k;
      const l = 1 / Math.hypot(dx, dy, 1);
      const j = i * 4;
      nor[j] = (dx * l * 0.5 + 0.5) * 255;
      nor[j + 1] = (dy * l * 0.5 + 0.5) * 255;
      nor[j + 2] = (l * 0.5 + 0.5) * 255;
      nor[j + 3] = 255;
    }
  }
  return { size, map: col, normal: nor, rough: rou };
}

/** Monsoon night: broken cloud lit from behind by the moon. */
export function skyPixels(): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(1024 * 512 * 4);
  for (let y = 0, i = 0; y < 512; y += 1) {
    for (let x = 0; x < 1024; x += 1, i += 4) {
      const u = x / 1024, v = y / 512;
      const d = Math.hypot(x - 735, y - 170);
      const cloud = step(0.38, 0.72, fbm(u, v * 0.6 + fbm(u, v, 4, 3) * 0.08, 5, 6));
      const halo = Math.exp(-d / 95);
      const disc = 1 - step(27, 29, d);
      const star = hash(x, y) > 0.9988 ? hash(y, x) * 150 : 0;
      const veil = 1 - cloud * 0.85;
      const lit = cloud * (18 + halo * 190) + halo * 60;
      const moon = disc * (0.72 + fbm(u * 6, v * 6, 8, 3) * 0.5) * 250 * (1 - cloud * 0.45);
      out[i] = mix(6, 30, v) + lit * 0.82 + star * veil + moon;
      out[i + 1] = mix(9, 30, v) + lit * 0.88 + star * veil + moon * 0.97;
      out[i + 2] = mix(22, 46, v) + lit + star * veil + moon * 0.88;
      out[i + 3] = 255;
    }
  }
  return out;
}
/** Dirt and wear for a painted canvas: how much of each pixel's light survives. */
export function wear(w: number, h: number, amount: number): Float64Array {
  const out = new Float64Array(w * h);
  for (let y = 0, i = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1, i += 1) {
      const u = x / w, v = y / h;
      out[i] = 1 - amount * (1 - fbm(u, v, 5, 5)) - amount * 0.35 * noise(u * 40, v * 3, 40, 3);
    }
  }
  return out;
}
