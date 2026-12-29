import { BufferGeometry, CatmullRomCurve3, Color, Float32BufferAttribute, Vector3 } from "three";
import { step } from "./paint";
import { once } from "./textures";

/* The puppets' own shapes: modelled in one piece like clay, instead of balls stuck on balls. */

const bump = (d: number, s: number) => Math.exp(-(d * d) / (s * s));

function skin(pos: number[], uv: number[], col: number[], cols: number, rows: number, caps: boolean) {
  const g = new BufferGeometry(), idx: number[] = [], w = cols + 1;
  // The same points joined at every second row and column, for when it is too small on screen to tell. `Merged` picks.
  const half: number[] = [], skip = (n: number) => [...Array.from({ length: Math.ceil(n / 2) }, (_, i) => i * 2), n], xs = skip(cols), ys = skip(rows);
  for (let j = 0; j < rows; j += 1) for (let i = 0; i < cols; i += 1) { const a = j * w + i, b = a + w; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  for (let j = 1; j < ys.length; j += 1) for (let i = 1; i < xs.length; i += 1) { const a = ys[j - 1] * w, b = ys[j] * w, l = xs[i - 1], r = xs[i]; half.push(a + l, b + l, a + r, a + r, b + l, b + r); }
  if (caps) for (const j of [0, rows]) {
    const r = j * w, c = pos.length / 3, mid = [0, 0, 0];
    for (let i = 0; i < cols; i += 1) for (let k = 0; k < 3; k += 1) mid[k] += pos[(r + i) * 3 + k] / cols;
    pos.push(...mid); uv.push(0, 0); col.push(1, 1, 1);
    for (let i = 0; i < cols; i += 1) idx.push(...(j ? [r + i + 1, r + i, c] : [r + i, r + i + 1, c]));
    for (let i = 1; i < xs.length; i += 1) half.push(...(j ? [r + xs[i], r + xs[i - 1], c] : [r + xs[i - 1], r + xs[i], c]));
  }
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.userData.half = half;
  g.computeVertexNormals();
  // The first and last column are the same line, so they share a normal and no seam shows.
  const n = g.attributes.normal, v = new Vector3();
  for (let j = 0; j <= rows; j += 1) {
    const a = j * w, b = a + cols;
    v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

type Ring = [x: number, y: number, z: number, wide: number, deep: number];
/** A sleeve, a coat, a finger: ellipses joined smoothly along a path. `fold` pushes the cloth in and out. */
function sweep(rings: Ring[], { n = 24, sides = 20, square = 2, tile = 1, front = [0, 0, 1], fold = () => 0 }: { n?: number; sides?: number; square?: number; tile?: number; front?: number[]; fold?: (a: number, t: number) => number } = {}) {
  const path = new CatmullRomCurve3(rings.map((p) => new Vector3(p[0], p[1], p[2]))), size = new CatmullRomCurve3(rings.map((p) => new Vector3(p[3], p[4], 0)));
  const pos: number[] = [], uv: number[] = [], col: number[] = [], along = new Vector3(), side = new Vector3(), out = new Vector3(), f = new Vector3(...front), long = path.getLength();
  for (let j = 0; j <= n; j += 1) {
    const t = j / n, o = path.getPoint(t), r = size.getPoint(t);
    path.getTangent(t, along);
    side.crossVectors(along, f).normalize();
    out.crossVectors(side, along).normalize();
    for (let i = 0; i <= sides; i += 1) {
      const a = (i / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = 1 + fold(a, t);
      const x = Math.sign(c) * Math.abs(c) ** (2 / square) * Math.max(1e-4, r.x) * k, z = Math.sign(s) * Math.abs(s) ** (2 / square) * Math.max(1e-4, r.y) * k;
      pos.push(o.x + side.x * x + out.x * z, o.y + side.y * x + out.y * z, o.z + side.z * x + out.z * z);
      uv.push((i / sides) * tile, (t * tile * long) / 0.9);
      // Dirt and shade gather in the folds.
      const shade = Math.min(1, 0.94 + (k - 1) * 2.4);
      col.push(shade, shade, shade);
    }
  }
  return skin(pos, uv, col, sides, n, true);
}

/** How far the clay reaches in a direction from the middle of the head: a round skull melted into a heavy jaw. */
function clay(x: number, y: number, z: number) {
  const skull = 1 / Math.hypot(x / 0.2, y / 0.225, z / 0.205);
  const [a, b, c] = [0.166, 0.134, 0.17], oy = 0.08, oz = -0.03;
  const A = (x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2, B = (y * oy) / b ** 2 + (z * oz) / c ** 2, C = (oy / b) ** 2 + (oz / c) ** 2 - 1, D = B * B - A * C;
  const jaw = D > 0 ? (-B + Math.sqrt(D)) / A : 0, k = 90;
  return Math.log(Math.exp(skull * k) + Math.exp(jaw * k)) / k;
}

const HEAD = [84, 64] as const;
/** The head around its own middle. `grow` lifts its surface into hair, and pushes it under the skin where there is none. */
function shell(paint: ((x: number, y: number, z: number) => [number, number, number]) | null, nose: boolean, grow?: (x: number, y: number, around: number) => number, tile = 2) {
  const [cols, rows] = HEAD, pos: number[] = [], uv: number[] = [], col: number[] = [];
  for (let j = 0; j <= rows; j += 1) for (let i = 0; i <= cols; i += 1) {
    // More points at the front, where the face is.
    const s = (i / cols) * 2 - 1, around = Math.PI * (0.6 * s + 0.4 * s ** 3), down = (j / rows) * Math.PI, ring = Math.sin(down);
    const dx = ring * Math.sin(around), dy = Math.cos(down), dz = ring * Math.cos(around);
    let r = clay(dx, dy, dz);
    const x = dx * r, y = dy * r, side = Math.abs(x), front = step(0.05, 0.5, dz);
    let out = 0.015 * bump(side - 0.104, 0.04) * bump(y + 0.068, 0.036); // cheeks
    out -= 0.016 * bump(side - 0.074, 0.036) * bump(y - 0.024, 0.032); // sockets
    out += 0.009 * bump(y - 0.078, 0.02) * step(0.15, 0.08, side); // brow
    out += 0.013 * bump(x, 0.04) * bump(y + 0.186, 0.026); // chin
    out -= 0.005 * bump(side - 0.062 - (-0.06 - y) * 0.25, 0.01) * step(-0.055, -0.075, y) * step(-0.145, -0.115, y); // smile lines
    if (nose) out += 0.05 * bump(x, 0.031) * bump(y + 0.05, 0.027) + 0.02 * bump(x, 0.019) * bump(y - 0.004, 0.045) + 0.014 * bump(side - 0.031, 0.014) * bump(y + 0.056, 0.016);
    // Nobody rolls clay perfectly round: thumb marks.
    out += 0.0016 * Math.sin(x * 47 + y * 31) * Math.sin(y * 53 - around * 3);
    r += out * front + (grow ? grow(x, y, around) : 0);
    pos.push(dx * r, dy * r, dz * r);
    uv.push(((s + 1) / 2) * tile * 2, (j / rows) * tile);
    col.push(...(paint && front > 0 ? paint(x, y, front) : ([1, 1, 1] as const)));
  }
  return skin(pos, uv, col, cols, rows, false);
}

const heads = new Map<string, BufferGeometry>();
/** One face per complexion. Blush, shade and stubble are painted into the clay. */
export function headOf(tone: string, nose: boolean, stubble: boolean) {
  const key = [tone, nose, stubble].join();
  let g = heads.get(key);
  if (!g) {
    const base = new Color(tone), c = new Color(), warm = base.clone().lerp(new Color("#c2432f"), 0.5), deep = base.clone().lerp(new Color("#2a0f0a"), 0.6), chin = base.clone().lerp(new Color("#2b2422"), 0.45);
    heads.set(key, (g = shell((x, y, f) => {
      const side = Math.abs(x);
      c.copy(base).lerp(warm, f * Math.min(1, 0.75 * bump(side - 0.106, 0.036) * bump(y + 0.066, 0.034) + (nose ? 0.6 * bump(x, 0.034) * bump(y + 0.056, 0.024) : 0)));
      c.lerp(deep, f * 0.6 * bump(side - 0.074, 0.04) * bump(y - 0.026, 0.03));
      if (nose) c.lerp(deep, f * 0.75 * bump(side - 0.014, 0.0065) * bump(y + 0.079, 0.006));
      if (stubble) c.lerp(chin, f * 0.6 * step(-0.075, -0.115, y) * step(0.18, 0.13, side));
      return [c.r / base.r, c.g / base.g, c.b / base.b];
    }, nose)));
  }
  return g;
}

/** Combed clumps of hair with a real hairline, higher at the temples and longer at the neck. */
export const hairOf = once(() => shell(null, false, (_x, y, around) => {
  const a = Math.abs(around), line = a < 0.8 ? 0.112 - a * 0.02 : a < 1.3 ? 0.096 - step(0.8, 1.25, a) * 0.115 : a < 1.75 ? -0.019 + step(1.3, 1.5, a) * 0.08 : 0.061 - step(1.7, 2.2, a) * 0.15;
  const lock = Math.sin(around * 17 + Math.sin(y * 26 + around * 2) * 1.6);
  return -0.02 + 0.036 * step(-0.012, 0.024, y - line + 0.007 * lock) + 0.0042 * lock + 0.0016 * Math.sin(around * 61 + y * 30);
}, 4));

/** Thick at the nose, thin at the tip. */
export const moustacheOf = once(() => [-1, 1].map((d) => sweep([[d * 0.003, 0.012, 0.008, 0.009, 0.007], [d * 0.022, 0.009, 0.007, 0.0165, 0.012], [d * 0.05, -0.003, -0.004, 0.0125, 0.01], [d * 0.074, 0.001, -0.021, 0.006, 0.005], [d * 0.086, 0.014, -0.032, 0.0014, 0.0014]], { sides: 18, tile: 1.4, fold: (a, t) => 0.1 * Math.sin(a * 7 + t * 5) })));
export const browOf = once(() => [-1, 1].map((d) => sweep([[d * -0.042, -0.006, 0.004, 0.005, 0.004], [d * -0.022, 0.003, 0.006, 0.0115, 0.008], [d * 0.01, 0.007, 0.001, 0.0105, 0.008], [d * 0.034, -0.002, -0.013, 0.006, 0.006], [d * 0.046, -0.011, -0.022, 0.0015, 0.0015]], { sides: 14, tile: 1, fold: (a, t) => 0.12 * Math.sin(a * 6 + t * 7) })));
export const earOf = once(() => [-1, 1].map((d) => sweep([[0, -0.036, 0, 0.004, 0.006], [0, -0.036, -0.004, 0.013, 0.009], [d * 0.005, -0.016, -0.012, 0.011, 0.009], [d * 0.01, 0.012, -0.022, 0.011, 0.01], [d * 0.01, 0.038, -0.012, 0.011, 0.01], [d * 0.006, 0.043, 0.008, 0.01, 0.009], [0, 0.022, 0.02, 0.006, 0.006]], { n: 18, sides: 8, front: [1, 0, 0.01] })));

/* ---------- clothes ---------- */

const COAT: Ring[] = [[0, -0.262, 0, 0.236, 0.222], [0, -0.252, 0, 0.254, 0.24], [0, -0.17, 0, 0.246, 0.232], [0, -0.05, 0, 0.226, 0.212], [0, 0.06, 0, 0.206, 0.19], [0, 0.15, 0, 0.194, 0.172], [0, 0.215, -0.002, 0.168, 0.146], [0, 0.262, -0.004, 0.112, 0.104], [0, 0.285, -0.004, 0.07, 0.07]];
/** How far forward the cloth is at a height, so buttons and pockets lie on it. */
export const chest = (y: number) => {
  const i = Math.max(1, COAT.findIndex((r) => r[1] >= y)), [a, b] = [COAT[i - 1], COAT[i]];
  return a[4] + ((b[4] - a[4]) * (y - a[1])) / (b[1] - a[1]);
};
/** Heavy cloth: it hangs in soft pleats from the waist, and creases where the arms pull. */
export const coatOf = once(() => sweep(COAT, { n: 36, sides: 56, square: 2.1, tile: 5, fold: (a, t) => 0.032 * Math.sin(a * 7 + 0.6) * step(0.55, 0.06, t) + 0.012 * Math.sin(a * 13 + 2) * step(0.4, 0.05, t) + 0.011 * Math.sin(t * 34 + Math.sin(a * 2) * 2) * bump(t - 0.6, 0.16) }));
export const flapOf = once(() => {
  const strip = (at: [number, number][], wide: number[], lift = 0.004, deep = 0.007) => sweep(at.map(([x, y], i): Ring => [x, y, Math.sqrt(Math.max(0, 1 - (x / 0.24) ** 2)) * chest(y) + lift, wide[i], deep]), { n: 22, sides: 14, square: 3, tile: 1 });
  return [
    strip([[0.03, -0.245], [0.03, -0.12], [0.03, 0], [0.028, 0.1], [0.022, 0.18]], [0.032, 0.032, 0.032, 0.031, 0.026]),
    ...[-1, 1].flatMap((d) => [
      strip([[d * 0.085, 0.225], [d * 0.092, 0.18], [d * 0.066, 0.13], [d * 0.026, 0.08]], [0.02, 0.05, 0.038, 0.006], 0.008, 0.008),
      sweep([-0.045, 0, 0.045].map((x): Ring => { const a = d * 0.62 + x * 4; return [Math.sin(a) * 0.238, -0.07 - Math.abs(x) * 0.05, Math.cos(a) * 0.225, 0.024, 0.008]; }), { n: 14, sides: 12, square: 4 }),
    ]),
  ];
});
/** Two loose turns of a scarf and the end that hangs down. */
export const scarfOf = once(() => {
  const turn = (y: number, r: number, wide: number, k: number) => sweep(Array.from({ length: 13 }, (_, i): Ring => { const a = (i / 12) * Math.PI * 2 + k; return [Math.sin(a) * r, y - Math.cos(a) * 0.014 + 0.007 * Math.sin(a * 3 + k), Math.cos(a) * r + 0.008, wide * (1 + 0.12 * Math.sin(a * 2 + k)), 0.029]; }), { n: 44, sides: 12, tile: 1.6, front: [0, 1, 0], fold: (a, t) => 0.09 * Math.sin(a * 3 + t * 12) });
  return [turn(0.243, 0.128, 0.034, 0.5), turn(0.282, 0.112, 0.03, 2.4)];
});
export const tailOf = once(() => [
  sweep([[0.05, 0.25, 0.148, 0.03, 0.02], [0.075, 0.2, 0.182, 0.04, 0.014], [0.08, 0.09, 0.2, 0.043, 0.012], [0.082, -0.03, 0.222, 0.045, 0.011]], { sides: 18, square: 3, tile: 0.8, fold: (a, t) => 0.05 * Math.sin(a * 4 + t * 8) }),
  ...Array.from({ length: 7 }, (_, i) => sweep([[0.046 + i * 0.012, -0.026, 0.222, 0.0042, 0.0042], [0.045 + i * 0.0124, -0.05, 0.225, 0.0044, 0.0044], [0.044 + i * 0.0126, -0.072, 0.228, 0.002, 0.002]], { n: 3, sides: 5, tile: 0.2 })),
]);
/** From the shoulder, with a soft bend and creases at the elbow. */
export const sleeveOf = once(() => [-1, 1].map((d) => sweep([[d * -0.05, 0.036, -0.004, 0.034, 0.045], [d * -0.004, 0.02, 0, 0.058, 0.064], [d * 0.036, -0.05, -0.002, 0.063, 0.066], [d * 0.05, -0.13, 0.002, 0.056, 0.059], [d * 0.048, -0.2, 0.024, 0.054, 0.056], [d * 0.044, -0.244, 0.042, 0.056, 0.058]], { n: 26, sides: 20, tile: 2, fold: (a, t) => 0.05 * bump(t - 0.6, 0.16) * Math.sin(t * 52 + a * 2) + 0.03 * bump(t - 0.95, 0.1) * Math.sin(a * 5) })));
export const cuffOf = once(() => [-1, 1].map((d) => sweep([[d * 0.046, -0.226, 0.036, 0.058, 0.06], [d * 0.045, -0.236, 0.039, 0.064, 0.066], [d * 0.043, -0.262, 0.05, 0.063, 0.065], [d * 0.042, -0.27, 0.054, 0.052, 0.054]], { n: 7, sides: 20, tile: 1.4 })));
/** A chubby hand, four fingers and a thumb, half open. */
export const handOf = once(() => [-1, 1].map((d) => [
  sweep([[0, 0.03, 0, 0.026, 0.024], [0, 0, 0, 0.03, 0.024], [0, -0.03, 0.002, 0.042, 0.026], [0, -0.054, 0.005, 0.041, 0.021], [0, -0.066, 0.007, 0.032, 0.014]], { n: 9, sides: 14, square: 2.4 }),
  ...([[-0.0295, 0.044], [-0.01, 0.052], [0.01, 0.049], [0.029, 0.039]] as const).map(([x, l], i) => { const w = i === 3 ? 0.0095 : 0.0112, curl = 0.012 + i * 0.002; return sweep([[x * 0.94, -0.052, 0.005, w, w], [x, -0.06 - l * 0.4, 0.008 + curl * 0.4, w * 1.05, w], [x * 1.05, -0.06 - l * 0.82, 0.012 + curl * 1.5, w * 0.92, w * 0.9], [x * 1.05, -0.06 - l, 0.015 + curl * 2, w * 0.35, w * 0.35]], { n: 7, sides: 8, tile: 0.4 }); }),
  sweep([[d * -0.02, -0.008, 0.006, 0.015, 0.014], [d * -0.046, -0.028, 0.017, 0.0135, 0.013], [d * -0.057, -0.052, 0.027, 0.0118, 0.011], [d * -0.058, -0.068, 0.032, 0.0045, 0.0045]], { n: 7, sides: 8, tile: 0.4 }),
]));
export const legOf = once(() => sweep([[0, -0.19, 0, 0.074, 0.076], [0, -0.29, 0, 0.066, 0.068], [0, -0.352, 0, 0.067, 0.072], [0, -0.364, 0, 0.06, 0.064]], { n: 12, sides: 18, tile: 2, fold: (a, t) => 0.05 * step(0.4, 0.9, t) * Math.sin(t * 38 + a) }));
export const shoeOf = once(() => [
  sweep([[0, -0.372, -0.062, 0.02, 0.02], [0, -0.362, -0.044, 0.05, 0.04], [0, -0.36, 0.005, 0.055, 0.042], [0, -0.368, 0.062, 0.064, 0.037], [0, -0.374, 0.108, 0.06, 0.032], [0, -0.382, 0.138, 0.024, 0.018]], { n: 14, sides: 18, front: [0, 1, 0] }),
  sweep([[0, -0.403, -0.07, 0.03, 0.009], [0, -0.403, -0.04, 0.056, 0.0095], [0, -0.403, 0.05, 0.068, 0.0095], [0, -0.403, 0.11, 0.065, 0.0095], [0, -0.403, 0.146, 0.026, 0.008]], { n: 10, sides: 14, square: 4, front: [0, 1, 0] }),
]);
