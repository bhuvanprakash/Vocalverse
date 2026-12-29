import { bake, fbm, mod, skyPixels, step, SURFACES, wear, type Pixels, type SurfaceName } from "./paint";
import type { Job } from "./paint.worker";
import { CanvasTexture, Color, DataTexture, LinearMipmapLinearFilter, LinearFilter, RepeatWrapping, RGBAFormat, SRGBColorSpace, type Texture } from "three";

/**
 * Every surface is computed from noise in the browser: no downloads and no licences to track.
 * A surface is colour, height (turned into a normal map) and roughness, all from the same field, so stains, dents and shine agree.
 */
export interface Surface {
  map: Texture;
  normalMap: Texture;
  roughnessMap: Texture;
}

function finish(data: Uint8Array, size: number, colour = false): DataTexture {
  const t = new DataTexture(data, size, size, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  if (colour) t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export type { SurfaceName };

/** Finished pixels from the workers. Anything missing is painted on the spot, so a blocked worker costs time and nothing else. */
const ready = new Map<string, unknown>();
const take = <T>(key: string, make: () => T): T => {
  const got = (ready.get(key) as T | undefined) ?? make();
  ready.delete(key);
  return got;
};
const JOBS: Job[] = [
  ...SURFACES.map((name): Job => ({ key: name, kind: "surface", name })),
  { key: "sky", kind: "sky" },
  ...([[1024, 288, 0.42], [512, 128, 0.5], [256, 256, 0.25], [1024, 256, 0.45]] as const).map(([w, h, amount]): Job => ({ key: `wear:${w}:${h}:${amount}`, kind: "wear", w, h, amount })),
];
let preparing: Promise<void> | null = null;
/** Paints every surface off the page's thread. Call it before a stage is first drawn; later calls are free. */
export function prepareSurfaces(): Promise<void> {
  return (preparing ??= new Promise((resolve) => {
    if (typeof Worker === "undefined") return resolve();
    const queue = [...JOBS];
    let open = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
    for (let n = open; n > 0; n -= 1) {
      const worker = new Worker(new URL("./paint.worker.ts", import.meta.url));
      const close = () => {
        worker.terminate();
        if ((open -= 1) === 0) resolve();
      };
      const next = () => {
        const job = queue.shift();
        if (job) worker.postMessage(job);
        else close();
      };
      worker.onmessage = (e: MessageEvent<{ key: string; result: unknown }>) => {
        ready.set(e.data.key, e.data.result);
        next();
      };
      worker.onerror = close;
      next();
    }
  }));
}
function dress(name: SurfaceName): Surface {
  const p = take<Pixels>(name, () => bake(name));
  return { map: finish(p.map, p.size, true), normalMap: finish(p.normal, p.size), roughnessMap: finish(p.rough, p.size) };
}

const baked = new Map<string, Surface>();
/** Baked once per page and shared by every set, so nothing here is disposed when a set changes. */
export function surface(name: SurfaceName, repeatX = 1, repeatY = repeatX): Surface {
  const key = `${name}:${repeatX}:${repeatY}`;
  let s = baked.get(key);
  if (!s) {
    let base = baked.get(name);
    if (!base) baked.set(name, (base = dress(name)));
    // Clones share the same image, so each repeat costs no extra memory.
    const tile = (t: Texture) => { const c = t.clone(); c.repeat.set(repeatX, repeatY); c.needsUpdate = true; return c; };
    s = { map: tile(base.map), normalMap: tile(base.normalMap), roughnessMap: tile(base.roughnessMap) };
    baked.set(key, s);
  }
  return s;
}

export function once<T>(make: () => T): () => T {
  let v: T | undefined;
  return () => (v ??= make());
}
export function draw(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d");
  if (c) paint(c);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** Dirt and wear over anything painted on a canvas. */
function age(c: CanvasRenderingContext2D, w: number, h: number, amount: number) {
  const img = c.getImageData(0, 0, w, h);
  const k = take(`wear:${w}:${h}:${amount}`, () => wear(w, h, amount));
  for (let i = 0; i < k.length; i += 1) for (let j = 0; j < 3; j += 1) img.data[i * 4 + j] *= k[i];
  c.putImageData(img, 0, 0);
}

/** Enamel railway board. */
export const stationSign = once(() =>
  draw(1024, 288, (c) => {
    c.fillStyle = "#E9B62F";
    c.fillRect(0, 0, 1024, 288);
    c.strokeStyle = "#17150F";
    c.lineWidth = 10;
    c.strokeRect(18, 18, 988, 252);
    c.fillStyle = "#17150F";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "800 104px 'Noto Sans Devanagari', 'Kohinoor Devanagari', sans-serif";
    c.fillText("प्लेटफ़ॉर्म ज़ीरो", 512, 112);
    c.font = "700 62px 'Helvetica Neue', Arial, sans-serif";
    c.fillText("PLATFORM ZERO", 512, 214);
    age(c, 1024, 288, 0.42);
  })
);
/** Board and lettering: painted wood, chalk, a marquee, carved stone, enamel. Each kind of place gets the one that suits it. */
const BOARDS = { wood: ["#7a5232", "#F6E7C4"], chalk: ["#23302b", "#EDF3EA"], marquee: ["#8f1f2c", "#FFE3A0"], stone: ["#b9ad98", "#3a2f26"], steel: ["#2c4a66", "#F3F6F8"], neon: ["#14121f", "#7ff0cf"] } as const;
export type BoardStyle = keyof typeof BOARDS;
/** A sign with a place's name on it. The caller disposes of it. */
export const placeSign = (name: string, style: BoardStyle) =>
  draw(1024, 288, (c) => {
    c.fillStyle = BOARDS[style][0];
    c.fillRect(0, 0, 1024, 288);
    c.strokeStyle = c.fillStyle = BOARDS[style][1];
    if (style === "neon") { c.shadowColor = "#3fd6ac"; c.shadowBlur = 26; }
    c.lineWidth = 8;
    c.strokeRect(20, 20, 984, 248);
    c.textAlign = "center";
    c.textBaseline = "middle";
    const font = (px: number) => { c.font = `800 ${px}px 'Noto Sans Devanagari', 'Kohinoor Devanagari', 'Helvetica Neue', Arial, sans-serif`; };
    font(118);
    font(Math.max(40, Math.min(118, (118 * 900) / c.measureText(name).width)));
    c.fillText(name, 512, 152);
    age(c, 1024, 288, 0.42);
  });
export const chaiSign = once(() =>
  draw(512, 128, (c) => {
    c.fillStyle = "#6E1C1A";
    c.fillRect(0, 0, 512, 128);
    c.fillStyle = "#F3E2BC";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "800 74px 'Noto Sans Devanagari', 'Kohinoor Devanagari', sans-serif";
    c.fillText("गरम चाय  ₹१०", 256, 70);
    age(c, 512, 128, 0.5);
  })
);
export const numberPlate = once(() =>
  draw(256, 96, (c) => {
    c.fillStyle = "#1A1210";
    c.fillRect(0, 0, 256, 96);
    c.strokeStyle = c.fillStyle = "#D9A94A";
    c.lineWidth = 6;
    c.strokeRect(7, 7, 242, 82);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "700 56px Georgia, serif";
    c.fillText("0000", 128, 51);
  })
);
export const clockFace = once(() =>
  draw(256, 256, (c) => {
    c.fillStyle = "#EFE4C8";
    c.fillRect(0, 0, 256, 256);
    c.fillStyle = c.strokeStyle = "#1B1712";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "600 30px Georgia, serif";
    for (let i = 1; i <= 12; i += 1) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      c.fillText(String(i), 128 + Math.cos(a) * 88, 128 + Math.sin(a) * 88);
    }
    for (let i = 0; i < 60; i += 1) {
      const a = (i / 60) * Math.PI * 2;
      c.lineWidth = i % 5 ? 1.5 : 4;
      c.beginPath();
      c.moveTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110);
      c.lineTo(128 + Math.cos(a) * 120, 128 + Math.sin(a) * 120);
      c.stroke();
    }
    age(c, 256, 256, 0.25);
  })
);
/** Red and cream canvas, faded and dirty along the bottom. */
export const awningCloth = once(() =>
  draw(1024, 256, (c) => {
    for (let i = 0; i < 16; i += 1) {
      c.fillStyle = i % 2 ? "#D8CBB0" : "#9E2A2B";
      c.fillRect(i * 64, 0, 64, 256);
    }
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "rgba(30,20,14,0)");
    g.addColorStop(1, "rgba(30,20,14,.5)");
    c.fillStyle = g;
    c.fillRect(0, 0, 1024, 256);
    age(c, 1024, 256, 0.45);
  })
);
/** Monsoon night: broken cloud lit from behind by the moon. */
export const nightSky = once(() =>
  draw(1024, 512, (c) => {
    c.putImageData(new ImageData(take("sky", skyPixels), 1024, 512), 0, 0);
  })
);
/** A painted sky: three colours from top to horizon, with clouds, or shafts of light under water. */
export const skyCloth = ([top, middle, low]: readonly [string, string, string], kind: string) =>
  draw(1024, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, top); g.addColorStop(0.5, middle); g.addColorStop(0.82, low); g.addColorStop(1, low);
    c.fillStyle = g;
    c.fillRect(0, 0, 1024, 512);
    if (kind === "water") {
      for (let i = 0; i < 9; i += 1) { const x = 60 + i * 115; c.fillStyle = `rgba(190,250,245,${0.05 + (i % 3) * 0.03})`; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 50, 0); c.lineTo(x + 150, 512); c.lineTo(x - 20, 512); c.fill(); }
      return;
    }
    if (kind === "dawn" || kind === "sunset") {
      const s = c.createRadialGradient(700, 330, 6, 700, 330, 190);
      s.addColorStop(0, "rgba(255,246,214,1)"); s.addColorStop(0.16, "rgba(255,232,170,0.95)"); s.addColorStop(0.2, "rgba(255,205,130,0.45)"); s.addColorStop(1, "rgba(255,190,120,0)");
      c.fillStyle = s; c.fillRect(0, 0, 1024, 512);
    }
    const tone = { day: "255,255,255", dawn: "255,226,206", sunset: "255,176,140", storm: "38,46,56" }[kind] ?? "255,255,255";
    for (let i = 0; i < (kind === "storm" ? 26 : 13); i += 1) {
      const x = (i * 397) % 1100, y = 60 + ((i * 173) % 250), w = 60 + ((i * 61) % 90);
      for (let k = 0; k < 9; k += 1) {
        const px = x + (k - 4) * w * 0.27, py = y + Math.sin(k * 2.3 + i) * w * 0.09, r = w * (0.42 - Math.abs(k - 4) * 0.07);
        const p = c.createRadialGradient(px, py, 0, px, py, r);
        p.addColorStop(0, `rgba(${tone},${kind === "storm" ? 0.34 : 0.4})`); p.addColorStop(1, `rgba(${tone},0)`);
        c.fillStyle = p; c.fillRect(px - r, py - r, r * 2, r * 2);
      }
    }
  });
/** What is behind the station arches: a warm room, brighter near the lamp. */
export const lampGlow = once(() =>
  draw(128, 256, (c) => {
    const g = c.createRadialGradient(64, 90, 4, 64, 110, 170);
    g.addColorStop(0, "#FFDFA0");
    g.addColorStop(0.25, "#D9883A");
    g.addColorStop(0.7, "#4A2412");
    g.addColorStop(1, "#160B08");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 256);
  })
);
/** Soft irregular puff for steam. */
export const puff = once(() => {
  const t = draw(128, 128, (c) => {
    const img = c.createImageData(128, 128);
    for (let y = 0, i = 0; y < 128; y += 1) {
      for (let x = 0; x < 128; x += 1, i += 4) {
        const d = Math.hypot(x - 64, y - 64) / 64;
        const a = step(0, 1, 1 - d) * step(0.2, 0.75, fbm(x / 128, y / 128, 4, 5) + 0.25 * (1 - d));
        const l = 200 + fbm(x / 128 + 0.5, y / 128, 6, 3) * 55;
        img.data.set([l, l, l, a * 255], i);
      }
    }
    c.putImageData(img, 0, 0);
  });
  return t;
});
/** Headlamp beam seen from the side: spreads, softens and dies away. */
export const beamFade = once(() =>
  draw(256, 128, (c) => {
    const img = c.createImageData(256, 128);
    for (let y = 0, i = 0; y < 128; y += 1) {
      for (let x = 0; x < 256; x += 1, i += 4) {
        const u = x / 255, d = (y / 127 - 0.5) / (0.05 + u * 0.36);
        const l = 255 * Math.exp(-d * d * 4) * (1 - u) ** 1.6 * Math.min(1, u * 14);
        img.data.set([l, l, l, 255], i);
      }
    }
    c.putImageData(img, 0, 0);
  })
);
export const iris = once(() =>
  draw(512, 256, (c) => {
    // Wrapped round a sphere, the centre of the image faces forward.
    c.fillStyle = "#EDE6DC";
    c.fillRect(0, 0, 512, 256);
    const g = c.createRadialGradient(128, 128, 2, 128, 128, 46);
    for (const [at, hex] of [[0, "#050202"], [0.44, "#070303"], [0.5, "#6b3d1e"], [0.8, "#4a2611"], [0.95, "#160a05"], [1, "#160a05"]] as const) g.addColorStop(at, hex);
    c.fillStyle = g;
    c.beginPath();
    c.arc(128, 128, 46, 0, Math.PI * 2);
    c.fill();
    for (let i = 0; i < 90; i += 1) {
      const a = (i / 90) * Math.PI * 2, k = ((i * 37) % 11) / 11;
      c.strokeStyle = `rgba(190,124,66,${0.12 + k * 0.4})`;
      c.beginPath();
      c.moveTo(128 + Math.cos(a) * 24, 128 + Math.sin(a) * 24);
      c.lineTo(128 + Math.cos(a) * (32 + k * 8), 128 + Math.sin(a) * (32 + k * 8));
      c.stroke();
    }
  })
);

/** Felt and cotton colours are never as saturated as a screen colour. */
export const dyed = (hex: string) => {
  const c = new Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return c.setHSL(hsl.h, hsl.s * 0.72, hsl.l * 0.72);
};
export const bumpy = (x: number, y: number, z: number) => fbm(mod(x * 0.11 + z * 0.07, 1), mod(y * 0.11 - z * 0.05, 1), 8, 4);
export const onAir = once(() =>
  draw(256, 64, (c) => {
    c.fillStyle = "#240504";
    c.fillRect(0, 0, 256, 64);
    c.fillStyle = "#ffffff";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "800 44px 'Helvetica Neue', Arial, sans-serif";
    c.fillText("ON AIR", 128, 34);
  })
);
