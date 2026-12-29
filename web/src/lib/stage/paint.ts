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
    // The top coat goes first, then the render under it, and only in the middle of the worst places the brick shows.
    const loss = fbm(u + 0.2, v + 0.6, 5, 7), bare = step(0.645, 0.66, loss), gone = step(0.7, 0.72, loss), hair = (1 - step(0, 0.006, Math.abs(fbm(u + 0.7, v + 0.3, 6, 5) - 0.5))) * step(0.52, 0.66, fbm(u + 0.4, v + 0.9, 4, 3));
    const wall = tint([236, 230, 218], (0.62 + big * 0.42) * (0.9 + grain * 0.14) * (0.88 + runs * 0.16));
    const under = RECIPES.brick(u, v), render = tint([168, 156, 138], 0.6 + grain * 0.5), old: RGB = [under.c[0] * 0.8 + 14, under.c[1] * 0.92 + 16, under.c[2] * 0.95 + 16];
    return { c: tint(blend(blend(wall, render, bare), old, gone), 1 - hair * 0.3), h: mix(mix(0.75 + grain * 0.08 + big * 0.1, 0.58 + grain * 0.12, bare), under.h * 0.42, gone) - hair * 0.12, r: 0.88 };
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
    const chip = step(0.76, 0.79, fbm(u + 0.4, v + 0.8, 34, 4)) * step(0.45, 0.6, fbm(u + 0.2, v + 0.5, 5, 3));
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
  /** Combed strands, some catching the light. */
  hair: (u: number, v: number): Texel => {
    const bend = fbm(u, v, 3, 3) * 0.14, fine = noise((u + bend) * 110, v * 3, 110, 3), lock = noise((u + bend) * 26, v * 2, 26, 2);
    return { c: tint([242, 238, 234], 0.4 + fine * 0.42 + lock * 0.3), h: fine * 0.55 + lock * 0.5, r: 0.46 + (1 - fine) * 0.28 };
  },
  cotton: (u: number, v: number): Texel => {
    const a = fbm(u, v, 10, 6), strands = Math.abs(fbm(u + 0.3, v, 18, 4) - 0.5) * 2;
    return { c: tint([240, 240, 246], 0.66 + a * 0.4), h: a * 0.8 + (1 - strands) * 0.4, r: 1 };
  },
  /** Short turf seen from standing height: blades over soil, with bare and yellowed patches. */
  turf: (u: number, v: number): Texel => {
    const patch = fbm(u, v, 4, 5), bare = step(0.6, 0.76, fbm(u + 0.3, v + 0.7, 6, 5));
    const blade = noise(u * 150, v * 70, 150, 70) * 0.55 + noise(u * 70 + 3, v * 150, 70, 150) * 0.45;
    const green = blend([112, 132, 66], [158, 158, 92], patch);
    return { c: blend(tint(green, 0.45 + blade * 0.85), tint([128, 104, 76], 0.6 + blade * 0.5), bare * 0.7), h: blade * 0.8 + patch * 0.2, r: 0.95 };
  },
  /** Trodden earth: fine grit, small stones, dried cracks. */
  soil: (u: number, v: number): Texel => {
    const big = fbm(u, v, 3, 6), grit = fbm(u, v, 70, 3), stone = step(0.7, 0.76, fbm(u + 0.4, v + 0.2, 34, 2));
    const crack = 1 - step(0.0, 0.035, Math.abs(fbm(u + 0.6, v + 0.1, 7, 4) - 0.5));
    const k = (0.62 + big * 0.62) * (0.72 + grit * 0.5) * (1 - crack * 0.35);
    return { c: blend(tint([214, 196, 172], k), tint([226, 222, 214], 0.6 + grit * 0.5), stone * 0.75), h: big * 0.25 + grit * 0.3 + stone * 0.55 - crack * 0.3, r: 0.96 };
  },
  /** Dry sand combed into ripples by the wind. */
  dune: (u: number, v: number): Texel => {
    const bend = fbm(u, v, 4, 4), grain = hash(Math.floor(u * 512), Math.floor(v * 512));
    const ripple = Math.sin((v * 22 + bend * 3.2 + noise(u * 6, v * 3, 6, 3) * 0.8) * Math.PI * 2) * 0.5 + 0.5;
    const soft = ripple ** 1.6;
    return { c: tint([240, 226, 200], (0.76 + soft * 0.12 + bend * 0.16) * (0.93 + grain * 0.12)), h: soft * 0.5 + bend * 0.3 + grain * 0.08, r: 0.97 };
  },
  drift: (u: number, v: number): Texel => {
    const soft = fbm(u, v, 3, 5), grain = fbm(u, v, 90, 2), glint = hash(Math.floor(u * 512), Math.floor(v * 512)) > 0.992 ? 1 : 0;
    return { c: tint([244, 248, 255], 0.84 + soft * 0.16 + grain * 0.05), h: soft * 0.8 + grain * 0.22, r: 0.86 - glint * 0.6 };
  },
  /** Weathered cliff: strata, cracks and lichen. */
  rock: (u: number, v: number): Texel => {
    const warp = fbm(u, v, 4, 5), layer = noise(u * 3 + warp * 2, v * 26 + warp * 9, 3, 26), grit = fbm(u, v, 44, 4);
    const crack = 1 - step(0, 0.05, Math.abs(fbm(u + 0.2, v + 0.5, 5, 5) - 0.5)), lichen = step(0.6, 0.72, fbm(u + 0.7, v + 0.1, 9, 5));
    const c = tint(blend([196, 190, 182], [150, 144, 138], layer), (0.55 + grit * 0.75) * (1 - crack * 0.55));
    return { c: blend(c, [150, 150, 112], lichen * 0.35), h: layer * 0.3 + grit * 0.5 - crack * 0.6 + warp * 0.3, r: 0.93 };
  },
  bark: (u: number, v: number): Texel => {
    const warp = fbm(u, v, 4, 4), ridge = Math.abs(noise(u * 16 + warp * 3, v * 5, 16, 5) - 0.5) * 2, grit = fbm(u, v, 50, 3);
    return { c: tint(blend([74, 58, 46], [170, 146, 120], ridge ** 0.7), 0.6 + grit * 0.7), h: ridge * 0.85 + grit * 0.25, r: 0.95 };
  },
  /** A looked-after wall: smooth paint with roller marks, hairline cracks and hand-height smudges. */
  wall: (u: number, v: number): Texel => {
    const big = fbm(u, v, 3, 5), grain = fbm(u, v, 80, 3), hair = (1 - step(0, 0.005, Math.abs(fbm(u + 0.1, v + 0.4, 3, 6) - 0.52))) * step(0.52, 0.62, fbm(u + 0.6, v + 0.2, 4, 3));
    return { c: tint([243, 240, 233], (0.86 + big * 0.16) * (0.96 + grain * 0.07) * (1 - hair * 0.1)), h: 0.6 + grain * 0.12 + big * 0.1 - hair * 0.14, r: 0.82 + grain * 0.1 };
  },
  /** Glazed square tiles, no two quite alike; every other one darker. */
  tiles: (u: number, v: number): Texel => {
    const n = 4, x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const solid = step(0.008, 0.024, Math.min(fx, 1 - fx, fy, 1 - fy)), id = hash(i + 3, j + 9), dirt = fbm(u, v, 5, 5), scuff = fbm(u + 0.3, v, 36, 3);
    const k = ((i + j) % 2 ? 0.52 : 1) * (0.92 + id * 0.1) * (0.84 + dirt * 0.22);
    return { c: blend([98, 92, 84], tint([244, 241, 234], k), solid), h: solid * 0.6 + id * 0.05, r: mix(0.9, 0.16 + scuff * 0.22 + dirt * 0.16, solid) };
  },
  marble: (u: number, v: number): Texel => {
    const n = 2, x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), solid = step(0.002, 0.007, Math.min(x - i, 1 - x + i, y - j, 1 - y + j));
    const o = hash(i + 5, j + 2), warp = fbm(u + o, v + o * 0.7, 4, 6), vein = 1 - step(0, 0.045, Math.abs(fbm(u + warp * 0.25 + o, v + o, 3, 5) - 0.5));
    return { c: blend([150, 142, 130], blend([240, 236, 228], [168, 160, 152], vein * 0.6 + warp * 0.22), solid), h: solid * 0.5, r: mix(0.8, 0.1 + warp * 0.14, solid) };
  },
  /** Dry flagstones, swept, with grit and weeds in the joints. */
  paving: (u: number, v: number): Texel => {
    const b = bond(u, v, 3, 4, 0.045), grain = fbm(u, v, 60, 4), stain = fbm(u, v, 4, 5);
    return { c: blend([92, 90, 70], tint(blend([204, 194, 178], [168, 164, 160], b.id), (0.66 + stain * 0.46) * (0.76 + grain * 0.44)), b.solid), h: b.solid * 0.6 + grain * 0.22 + b.id * 0.14, r: 0.84 + grain * 0.12 };
  },
  /** Painted steel floor: seams, rivets, wheel marks. */
  deckplate: (u: number, v: number): Texel => {
    const n = 2, x = u * n, y = v * n, fx = x - Math.floor(x), fy = y - Math.floor(y), edge = Math.min(fx, 1 - fx, fy, 1 - fy), solid = step(0.004, 0.012, edge);
    const rx = Math.abs(((fx * 8) % 1) - 0.5), ry = Math.abs(((fy * 8) % 1) - 0.5), rivet = edge > 0.03 && edge < 0.09 ? 1 - step(0.1, 0.22, Math.hypot(rx, ry)) : 0;
    const scuff = noise(u * 5, v * 90, 5, 90) * 0.5 + fbm(u, v, 30, 3) * 0.5, grime = fbm(u, v, 4, 5);
    return { c: tint([188, 194, 202], (0.55 + grime * 0.5) * (0.86 + scuff * 0.22) * (0.4 + solid * 0.6) * (1 + rivet * 0.16)), h: solid * 0.6 + rivet * 0.35 + scuff * 0.06, r: 0.32 + scuff * 0.28 + grime * 0.16 };
  },
} satisfies Record<string, (u: number, v: number) => Texel>;
export type SurfaceName = keyof typeof RECIPES;

const DEPTH: Record<SurfaceName, number> = { platform: 3.4, brick: 5, plaster: 3.4, planks: 4, paint: 2.2, iron: 2.6, cloth: 2.6, knit: 5, hair: 4, skin: 0.9, cotton: 5, turf: 3.4, soil: 3.6, dune: 5, drift: 3.4, rock: 6, bark: 7, wall: 1.6, tiles: 2.4, marble: 1.2, paving: 4, deckplate: 2.6 };

export const SURFACES = Object.keys(RECIPES) as SurfaceName[];

const SMALL = new Set<SurfaceName>(["paint", "iron", "cloth", "knit", "skin", "hair", "cotton"]);
export interface Pixels { size: number; map: Uint8Array; normal: Uint8Array; rough: Uint8Array }

export function bake(name: SurfaceName): Pixels {
  const size = name === "platform" || name === "plaster" || name === "brick" || name === "planks" || !SMALL.has(name) ? 512 : 256;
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
