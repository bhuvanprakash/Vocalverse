import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";

export interface PBRMapSet {
  map: CanvasTexture;
  bumpMap: CanvasTexture;
  roughnessMap: CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  return [canvas, ctx];
}

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function finalizeTexture(canvas: HTMLCanvasElement, repeatX: number, repeatY: number, isColor = false): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Weathered wet Indian railway platform stone/concrete slab PBR maps.
 */
export function createPlatformStoneTextures(repeatX = 3, repeatY = 2): PBRMapSet {
  const size = 512;
  const rand = seeded(101);
  const [cCol, col] = makeCanvas(size);
  const [cBump, bump] = makeCanvas(size);
  const [cRough, rough] = makeCanvas(size);

  col.fillStyle = "#3E4158";
  col.fillRect(0, 0, size, size);
  bump.fillStyle = "#888888";
  bump.fillRect(0, 0, size, size);
  rough.fillStyle = "#C8C8C8";
  rough.fillRect(0, 0, size, size);

  // Subtle tile grid (4x4 stone slabs)
  const step = size / 4;
  for (let y = 0; y < 4; y += 1) {
    for (let x = 0; x < 4; x += 1) {
      const shade = Math.floor(54 + rand() * 20);
      col.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 18})`;
      col.fillRect(x * step + 3, y * step + 3, step - 6, step - 6);

      const bVal = Math.floor(135 + rand() * 45);
      bump.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
      bump.fillRect(x * step + 3, y * step + 3, step - 6, step - 6);

      const rVal = Math.floor(145 + rand() * 75);
      rough.fillStyle = `rgb(${rVal}, ${rVal}, ${rVal})`;
      rough.fillRect(x * step + 3, y * step + 3, step - 6, step - 6);
    }
  }

  // Grout seams
  col.strokeStyle = "#1E2030";
  col.lineWidth = 4;
  bump.strokeStyle = "#222222";
  bump.lineWidth = 5;
  rough.strokeStyle = "#EFEFEF";
  rough.lineWidth = 5;
  for (let i = 0; i <= 4; i += 1) {
    const p = i * step;
    for (const ctx of [col, bump, rough]) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
  }

  // Mineral aggregate speckle + subtle damp streaks
  for (let i = 0; i < 4500; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1 + rand() * 2.2;
    const v = rand() > 0.5 ? 255 : 15;
    col.fillStyle = `rgba(${v},${v},${v},0.04)`;
    col.fillRect(x, y, w, w);
    bump.fillStyle = `rgba(${v},${v},${v},0.12)`;
    bump.fillRect(x, y, w, w);
  }

  for (let i = 0; i < 10; i += 1) {
    const gx = rand() * size;
    const gy = rand() * size;
    const gr = 40 + rand() * 80;
    const g = rough.createRadialGradient(gx, gy, 5, gx, gy, gr);
    g.addColorStop(0, "rgba(40,40,40,0.65)");
    g.addColorStop(1, "rgba(40,40,40,0)");
    rough.fillStyle = g;
    rough.beginPath();
    rough.arc(gx, gy, gr, 0, Math.PI * 2);
    rough.fill();
  }

  const map = finalizeTexture(cCol, repeatX, repeatY, true);
  const bumpMap = finalizeTexture(cBump, repeatX, repeatY);
  const roughnessMap = finalizeTexture(cRough, repeatX, repeatY);
  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Crushed gravel ballast texture beneath railway sleepers and rails.
 */
export function createBallastTextures(repeatX = 6, repeatY = 1): PBRMapSet {
  const size = 256;
  const rand = seeded(303);
  const [cCol, col] = makeCanvas(size);
  const [cBump, bump] = makeCanvas(size);
  const [cRough, rough] = makeCanvas(size);

  col.fillStyle = "#26232E";
  col.fillRect(0, 0, size, size);
  bump.fillStyle = "#404040";
  bump.fillRect(0, 0, size, size);
  rough.fillStyle = "#E0E0E0";
  rough.fillRect(0, 0, size, size);

  for (let i = 0; i < 1800; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 2 + rand() * 4;
    const ry = 1.5 + rand() * 3.5;
    const rot = rand() * Math.PI;
    const shade = Math.floor(32 + rand() * 58);
    const warm = Math.floor(rand() * 14);
    col.save();
    col.translate(x, y);
    col.rotate(rot);
    col.fillStyle = `rgb(${shade + warm},${shade + 4},${shade})`;
    col.fillRect(-rx / 2, -ry / 2, rx, ry);
    col.restore();

    const b = Math.floor(90 + rand() * 160);
    bump.save();
    bump.translate(x, y);
    bump.rotate(rot);
    bump.fillStyle = `rgb(${b},${b},${b})`;
    bump.fillRect(-rx / 2, -ry / 2, rx, ry);
    bump.restore();
  }

  const map = finalizeTexture(cCol, repeatX, repeatY, true);
  const bumpMap = finalizeTexture(cBump, repeatX, repeatY);
  const roughnessMap = finalizeTexture(cRough, repeatX, repeatY);
  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Weathered wood grain texture for sleepers, chai stall & bench.
 */
export function createWoodTextures(baseHex = "#5A3B2C", repeatX = 1, repeatY = 1): PBRMapSet {
  const size = 256;
  const rand = seeded(707);
  const [cCol, col] = makeCanvas(size);
  const [cBump, bump] = makeCanvas(size);
  const [cRough, rough] = makeCanvas(size);

  col.fillStyle = baseHex;
  col.fillRect(0, 0, size, size);
  bump.fillStyle = "#808080";
  bump.fillRect(0, 0, size, size);
  rough.fillStyle = "#CFCFCF";
  rough.fillRect(0, 0, size, size);

  for (let i = 0; i < 160; i += 1) {
    const y = rand() * size;
    const h = 1 + rand() * 3;
    const dark = rand() > 0.4;
    col.fillStyle = dark ? "rgba(18,10,6,0.22)" : "rgba(255,214,170,0.09)";
    col.fillRect(0, y, size, h);
    bump.fillStyle = dark ? "rgba(30,30,30,0.35)" : "rgba(220,220,220,0.25)";
    bump.fillRect(0, y, size, h);
    rough.fillStyle = dark ? "rgba(235,235,235,0.25)" : "rgba(155,155,155,0.2)";
    rough.fillRect(0, y, size, h);
  }

  const map = finalizeTexture(cCol, repeatX, repeatY, true);
  const bumpMap = finalizeTexture(cBump, repeatX, repeatY);
  const roughnessMap = finalizeTexture(cRough, repeatX, repeatY);
  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Tactile stop-motion Plasticine/clay micro-bump texture (subtle thumbprints & grain).
 */
export function createClayBumpTexture(): CanvasTexture {
  const size = 256;
  const rand = seeded(909);
  const [cBump, bump] = makeCanvas(size);

  bump.fillStyle = "#808080";
  bump.fillRect(0, 0, size, size);

  // Faint concentric sculpted ridges
  for (let i = 0; i < 18; i += 1) {
    const cx = rand() * size;
    const cy = rand() * size;
    bump.strokeStyle = "rgba(220,220,220,0.12)";
    bump.lineWidth = 1.5;
    for (let r = 8; r < 34; r += 5) {
      bump.beginPath();
      bump.arc(cx, cy, r, 0, Math.PI * 1.4);
      bump.stroke();
    }
  }

  // Fine matte clay grain
  for (let i = 0; i < 3500; i += 1) {
    const v = rand() > 0.5 ? 190 : 75;
    bump.fillStyle = `rgba(${v},${v},${v},0.16)`;
    bump.fillRect(rand() * size, rand() * size, 1.5, 1.5);
  }

  return finalizeTexture(cBump, 2, 2);
}

/**
 * Heavy woven velvet texture for proscenium theatre curtains.
 */
export function createVelvetTexture(): CanvasTexture {
  const size = 256;
  const rand = seeded(555);
  const [canvas, ctx] = makeCanvas(size);

  ctx.fillStyle = "#8C1A2A";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < size; i += 3) {
    ctx.fillStyle = i % 6 === 0 ? "rgba(255,170,170,0.06)" : "rgba(18,2,6,0.18)";
    ctx.fillRect(i, 0, 1.5, size);
  }
  for (let i = 0; i < 2500; i += 1) {
    ctx.fillStyle = rand() > 0.5 ? "rgba(255,200,190,0.05)" : "rgba(0,0,0,0.12)";
    ctx.fillRect(rand() * size, rand() * size, 1.4, 2.2);
  }

  return finalizeTexture(canvas, 1, 2, true);
}
