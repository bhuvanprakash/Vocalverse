"use client";

import React, { createContext, useContext, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, IcosahedronGeometry, InstancedMesh, Matrix4, NormalBlending, Object3D, PlaneGeometry, Quaternion, Vector3,
  type MeshStandardMaterial,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { fbm, hash, mix, mod, step } from "./paint";
import { sharing, Stuff, type V3 } from "./props";
import { draw, once, puff, type SurfaceName } from "./textures";

/* The outdoors: sky, water, land, trees, grass and air. Grown from noise in the browser, so it downloads nothing. */

const NOISE = `
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.0), f.x), f.y); }
  float fb(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }`;

export interface Heaven {
  top: string; mid: string; low: string;
  /** Direction of the sun or moon as painted, its colour and how big it looks. */
  sun: V3; glow: string; disc: number;
  cloud: number; lit: string; shade: string; stars: number;
}

/** Scenery used a second time, behind the camera, leaves the sky to the first. */
export const Skyless = createContext(false);
/** The camera can go all the way round here, so nothing tall may stand in its path. */
export const Orbit = createContext(false);

/** The whole sky: haze at the horizon, a sun or moon, and clouds lit from its side that drift. */
export function Heavens({ of, still }: { of: Heaven; still: boolean }) {
  const uniforms = useMemo(() => ({
    uTop: { value: new Color(of.top) }, uMid: { value: new Color(of.mid) }, uLow: { value: new Color(of.low) }, uSun: { value: new Vector3(...of.sun).normalize() }, uGlow: { value: new Color(of.glow) }, uDisc: { value: of.disc },
    uCloud: { value: of.cloud }, uLit: { value: new Color(of.lit) }, uShade: { value: new Color(of.shade) }, uStars: { value: of.stars }, uTime: { value: 0 },
  }), [of]);
  useFrame((_, dt) => { if (!still) uniforms.uTime.value += dt; });
  if (useContext(Skyless)) return null;
  return (
    <mesh renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[260, 48, 32]} />
      <shaderMaterial
        side={BackSide} depthWrite={false} ref={sharing(uniforms)}
        vertexShader="varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }"
        fragmentShader={`
          uniform vec3 uTop, uMid, uLow, uSun, uGlow, uLit, uShade; uniform float uDisc, uCloud, uStars, uTime; varying vec3 vDir; ${NOISE}
          void main() {
            vec3 d = normalize(vDir); float h = max(d.y, 0.0), near = max(dot(d, uSun), 0.0);
            vec3 c = mix(uLow, uMid, smoothstep(0.0, 0.13, h)); c = mix(c, uTop, smoothstep(0.08, 0.42, h));
            c += uGlow * (pow(near, 7.0) * 0.16 + pow(near, 60.0) * 0.4);
            if (uStars > 0.0) { vec2 g = vec2(atan(d.x, -d.z), d.y) * 150.0; float s = h21(floor(g)); vec2 o = fract(g) - 0.5; c += vec3(0.8, 0.86, 1.0) * step(0.985, s) * smoothstep(0.16, 0.0, length(o)) * uStars * (0.4 + 0.6 * fract(s * 91.0)) * smoothstep(0.02, 0.2, h); }
            float disc = uDisc <= 0.0 ? 0.0 : smoothstep(1.0 - uDisc, 1.0 - uDisc * 0.8, near);
            c = mix(c, uGlow * (uStars > 0.0 ? 1.3 * (0.75 + 0.4 * fb(d.xy * 26.0)) : 3.2), disc);
            vec2 p = d.xz / (h + 0.16) * 0.85 + vec2(uTime * 0.006, 0.0);
            vec2 w = p + vec2(fb(p * 0.9 + 7.0), fb(p * 0.9 + 19.0)) * 0.9;
            float n = fb(w), edge = mix(0.72, 0.28, uCloud), cover = smoothstep(edge, edge + 0.24, n);
            float side = clamp((n - fb(w + (uSun.xz * 0.24 + vec2(0.0, 0.06)))) * 3.2 + 0.55, 0.0, 1.0);
            vec3 body = mix(uShade, uLit, side) + uGlow * pow(near, 5.0) * 0.35 * (1.0 - cover * 0.6);
            c = mix(c, body, cover * smoothstep(0.0, 0.1, h) * 0.92);
            gl_FragColor = vec4(c, 1.0);
          }`}
      />
    </mesh>
  );
}

/** Open water: waves, the sky in it, sun on it, and foam where it meets the shore. */
export function Sea({ of, still, level = -0.12, shore = -3.4, rough = 1, deep = "#0d3a4c", shallow = "#3f8d92" }: { of: Heaven; still: boolean; level?: number; shore?: number; rough?: number; deep?: string; shallow?: string }) {
  const uniforms = useMemo(() => ({
    uLow: { value: new Color(of.low) }, uTop: { value: new Color(of.mid) }, uSun: { value: new Vector3(...of.sun).normalize() }, uGlow: { value: new Color(of.glow) }, uDeep: { value: new Color(deep) }, uShallow: { value: new Color(shallow) },
    uShore: { value: shore }, uRough: { value: rough }, uTime: { value: 0 },
  }), [of, shore, rough, deep, shallow]);
  useFrame((_, dt) => { if (!still) uniforms.uTime.value += dt; });
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, level, -100]} userData={{ live: true }}>
      <planeGeometry args={[420, 230]} />
      <shaderMaterial
        ref={sharing(uniforms)}
        vertexShader="varying vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }"
        fragmentShader={`
          uniform vec3 uLow, uTop, uSun, uGlow, uDeep, uShallow; uniform float uShore, uRough, uTime; varying vec3 vP; ${NOISE}
          float wave(vec2 p) { float t = uTime; return fb(p * vec2(0.55, 1.1) + vec2(t * 0.12, t * 0.34)) * 0.7 + fb(p * vec2(1.7, 3.1) - vec2(t * 0.2, -t * 0.42)) * 0.3; }
          void main() {
            vec2 p = vP.xz; float far = distance(vP, cameraPosition), e = 0.05 + far * 0.004;
            float w = wave(p), soft = uRough * 1.5 / (1.0 + far * 0.05);
            vec3 n = normalize(vec3((w - wave(p + vec2(e, 0.0))) / e * soft, 1.6, (w - wave(p + vec2(0.0, e))) / e * soft));
            vec3 v = normalize(cameraPosition - vP), r = reflect(-v, n); r.y = abs(r.y);
            float f = 0.03 + 0.75 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
            float out_ = uShore + (fb(vec2(p.x * 0.35, 3.0)) - 0.5) * 1.1 - p.y;
            vec3 c = mix(uShallow, uDeep, smoothstep(0.0, 7.0, out_)) * (0.62 + w * 0.7);
            c = mix(c, mix(uLow, uTop, smoothstep(0.0, 0.45, r.y)), f);
            c += uGlow * pow(max(dot(r, uSun), 0.0), 140.0) * 3.0;
            float swash = sin(out_ * 2.4 + uTime * 0.7 + fb(p * 0.8) * 3.0) * 0.5 + 0.5;
            float foam = smoothstep(1.7, 0.0, out_) * smoothstep(0.35, 0.75, swash + fb(p * 3.0) * 0.5 - 0.2) + smoothstep(0.62, 0.72, w) * 0.35 * uRough * smoothstep(60.0, 8.0, far);
            c = mix(c, vec3(0.93, 0.96, 0.95) * mix(uLow, vec3(1.0), 0.5), clamp(foam, 0.0, 0.85));
            gl_FragColor = vec4(mix(c, uLow, smoothstep(26.0, 150.0, far)), 1.0);
          }`}
      />
    </mesh>
  );
}

/* ---------- land ---------- */

const field = (x: number, z: number, size: number, o = 4) => fbm(mod(x / (size * 6), 1), mod(z / (size * 6), 1), 6, o);
export type Lie = "plain" | "hills" | "dunes" | "shore" | "flat" | "rocky";
/** Height of the ground at a spot. The playing area is always level; the land rises and falls beyond it. */
export function groundAt(lie: Lie, x: number, z: number): number {
  if (lie === "flat") return 0;
  const away = Math.max(step(6.2, 17, Math.abs(x)), step(3.6, 15, -z)), wide = Math.max(step(9, 34, Math.abs(x)), step(7, 40, -z));
  const small = (field(x, z, 1.6, 3) - 0.5) * 0.09;
  if (lie === "shore") return z < -2.4 ? small - step(2.4, 8, -z) * 1.6 : small + step(8, 20, Math.abs(x)) * field(x, z, 7) * 0.9;
  if (lie === "hills") return small + away * (field(x + 31, z, 9) - 0.42) * 2.4 + wide * (field(x + 4, z + 9, 26) * 15 - 3.4);
  if (lie === "dunes") { const d = 1 - Math.abs(field(x + z * 0.4, z, 13, 2) * 2 - 1); return small * 0.6 + away * (d ** 1.7 * 2.6 - 0.5) + wide * (1 - Math.abs(field(x * 0.6 + z * 0.3, z, 30, 2) * 2 - 1)) ** 1.6 * 7; }
  return small + away * (field(x, z, 6) - 0.45) * (lie === "rocky" ? 2.6 : 1.3);
}
/** A grid that is fine underfoot and coarse in the distance. */
function landGrid(front: number, back: number, wide: number, nx: number, nz: number, height: (x: number, z: number) => number, paint: (x: number, z: number, y: number, slope: number) => [number, number, number]) {
  const g = new PlaneGeometry(1, 1, nx, nz), p = g.attributes.position, uv = g.attributes.uv, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 1) {
    const u = p.getX(i) * 2, v = 0.5 - p.getY(i);
    const x = Math.sign(u) * Math.abs(u) ** 1.7 * wide, z = mix(back, front, 1 - (1 - v) ** 1.9);
    p.setXYZ(i, x, height(x, z), z);
    uv.setXY(i, x, -z);
  }
  g.computeVertexNormals();
  const n = g.attributes.normal;
  for (let i = 0; i < p.count; i += 1) col.set(paint(p.getX(i), p.getZ(i), p.getY(i), 1 - n.getY(i)), i * 3);
  g.setAttribute("color", new BufferAttribute(col, 3));
  return g;
}
function useMade<T extends { dispose: () => void }>(make: () => T, deps: React.DependencyList): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const made = useMemo(make, deps);
  useEffect(() => () => made.dispose(), [made]);
  return made;
}
const rgb = (hex: string): [number, number, number] => new Color(hex).toArray() as [number, number, number];

export function Land({ lie, of, tile, color, second, roughness, back = -75, front = 9, sink = 0 }: { lie: Lie; of: SurfaceName; tile: number; color: string; second: string; roughness?: number; back?: number; front?: number; sink?: number }) {
  const land = useMade(() => {
    const a = rgb(color), b = rgb(second);
    return landGrid(front, back, 60, 150, 130, (x, z) => groundAt(lie, x, z) - sink, (x, z, _y, slope) => {
      const t = step(0.34, 0.66, field(x + 60, z + 20, 5, 5)), k = (0.82 + field(x, z, 2.2, 3) * 0.36) * (1 - Math.min(0.35, slope * 0.8));
      return [mix(a[0], b[0], t) * k, mix(a[1], b[1], t) * k, mix(a[2], b[2], t) * k];
    });
  }, [lie, color, second, back, front, sink]);
  return <mesh receiveShadow geometry={land} userData={{ live: true }}><Stuff of={of} tile={tile} color="#ffffff" vertexColors roughness={roughness ?? 1} /></mesh>;
}

/** A mountain range with cliffs, gullies and snow that lies where it is flat enough. */
export function Range({ rock, foot, snow, tall = 15, seed = 0 }: { rock: string; foot: string; snow: number; tall?: number; seed?: number }) {
  const land = useMade(() => {
    const R = rgb(rock), F = rgb(foot), S = rgb("#f3f7fc");
    const ridge = (x: number, z: number) => {
      let sum = 0, amp = 0.55, keep = 1, size = 24;
      for (let o = 0; o < 6; o += 1, size /= 2.05, amp *= 0.5) { const r = (1 - Math.abs(field(x + seed * 40 + o * 13, z + o * 7, size, 1) * 2 - 1)) ** 2 * keep; sum += r * amp; keep = Math.min(1, r * 1.7); }
      return sum;
    };
    const high = (x: number, z: number) => ridge(x, z) * tall * 1.5 * step(16, 42, -z) * (0.72 + 0.28 * Math.cos(x * 0.045 + seed)) - 1.2;
    return landGrid(-14, -74, 88, 230, 110, high, (x, z, y, slope) => {
      const white = step(0, 1.6, y - tall * (1 - snow) + field(x, z, 3) * 3) * step(0.62, 0.34, slope), low = step(tall * 0.3, tall * 0.08, y);
      return [0, 1, 2].map((i) => mix(mix(R[i], F[i], low * 0.85), S[i], white)) as [number, number, number];
    });
  }, [rock, foot, snow, tall, seed]);
  return <mesh geometry={land} userData={{ live: true }}><Stuff of="rock" tile={0.16} color="#ffffff" vertexColors roughness={1} bump={0.8} /></mesh>;
}

/** A boulder: split along flat faces, then worn. */
export function rockGeometry(seed: number): BufferGeometry {
  const g = new IcosahedronGeometry(1, 9), p = g.attributes.position, v = new Vector3();
  const cuts = Array.from({ length: 13 }, (_, i) => { const y = 1 - (i + 0.5) / 6.5, a = i * 2.4 + seed * 1.7, r = Math.sqrt(Math.max(0, 1 - y * y)); return [new Vector3(Math.cos(a) * r, y, Math.sin(a) * r), 0.6 + hash(i, seed + 3) * 0.32] as const; });
  for (let i = 0; i < p.count; i += 1) {
    v.fromBufferAttribute(p, i);
    let k = 1;
    for (const [n, d] of cuts) { const t = v.dot(n); if (t > 0.01) k = Math.min(k, d / t); }
    v.multiplyScalar(k * (0.94 + fbm(mod(v.x * 0.21 + v.z * 0.17 + seed * 0.3, 1), mod(v.y * 0.23 - v.z * 0.1, 1), 9, 4) * 0.16));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
export function Boulder({ seed, at, s, color = "#a8a199", turn }: { seed: number; at: V3; s: number | V3; color?: string; turn?: V3 }) {
  const rock = useMade(() => rockGeometry(seed), [seed]);
  return <mesh castShadow receiveShadow geometry={rock} position={at} scale={s} rotation={turn ?? [0, seed * 1.3, 0]}><Stuff of="rock" tile={1.4} color={color} roughness={1} /></mesh>;
}

/* ---------- plants ---------- */

type Leaf = "broad" | "needle" | "frond";
const LEAVES: Record<Leaf, () => ReturnType<typeof draw>> = {
  broad: once(() => draw(256, 256, (c) => {
    for (let i = 0; i < 46; i += 1) {
      const a = hash(i, 1) * 6.283, d = Math.sqrt(hash(i, 2)) * 92, l = 26 + hash(i, 3) * 20, g = 120 + hash(i, 4) * 110;
      c.save(); c.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); c.rotate(a + (hash(i, 5) - 0.5) * 1.8);
      c.fillStyle = `rgb(${g * 0.86},${g},${g * 0.66})`; c.beginPath(); c.moveTo(-l / 2, 0); c.quadraticCurveTo(0, -l * 0.42, l / 2, 0); c.quadraticCurveTo(0, l * 0.42, -l / 2, 0); c.fill();
      c.strokeStyle = "rgba(20,30,8,.35)"; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-l / 2, 0); c.lineTo(l / 2, 0); c.stroke(); c.restore();
    }
  })),
  needle: once(() => draw(256, 256, (c) => {
    c.lineCap = "round";
    for (let b = 0; b < 5; b += 1) { const y = 40 + b * 44; for (let i = 0; i < 74; i += 1) { const x = 10 + i * 3.2, g = 96 + hash(i, b) * 110, l = 22 + hash(b, i) * 16; c.strokeStyle = `rgb(${g * 0.74},${g},${g * 0.74})`; c.lineWidth = 3; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + l * 0.6, y + s * l * 0.8); c.stroke(); } } }
  })),
  frond: once(() => draw(512, 128, (c) => {
    c.strokeStyle = "#a8a860"; c.lineWidth = 5; c.beginPath(); c.moveTo(0, 64); c.lineTo(505, 64); c.stroke();
    for (let i = 0; i < 74; i += 1) { const x = 14 + i * 6.6, l = Math.sin(Math.min(1, (i + 5) / 74) * Math.PI) * 58 + 7, g = 130 + hash(i, 8) * 90; c.fillStyle = `rgb(${g * 0.82},${g},${g * 0.55})`; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(x, 64); c.quadraticCurveTo(x + 14, 64 + s * l * 0.4, x + 30, 64 + s * l); c.quadraticCurveTo(x + 3, 64 + s * l * 0.5, x - 5, 64); c.fill(); } }
  })),
};
/** Leaves are lit as the round mass they belong to, from either side, and stir in the wind. */
const breeze = { value: 0 };
export const Foliage = ({ of, sway = 0.05, tint = "#ffffff" }: { of: Leaf; sway?: number; tint?: string }) => {
  const compile = useMemo(() => (shader: Parameters<MeshStandardMaterial["onBeforeCompile"]>[0]) => {
    shader.uniforms.uWind = breeze;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float uWind;").replace("#include <begin_vertex>", `#include <begin_vertex>
      float gust = sin(uWind * 1.1 + position.x * 1.3 + position.z) + 0.5 * sin(uWind * 2.7 + position.y * 3.0 + position.x * 4.0);
      transformed.xz += gust * ${sway.toFixed(3)} * smoothstep(0.0, 2.0, position.y + 0.3);`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
  }, [sway]);
  return <meshStandardMaterial map={LEAVES[of]()} color={tint} vertexColors alphaTest={0.42} alphaToCoverage side={DoubleSide} roughness={0.8} onBeforeCompile={compile} customProgramCacheKey={() => `leaf${sway}`} />;
};
/** Moves the wind on. One per set. */
export function Wind({ still }: { still: boolean }) {
  useFrame((_, dt) => { if (!still) breeze.value += Math.min(dt, 0.1); });
  return null;
}

type Grown = { wood: BufferGeometry; leaves: BufferGeometry | null; leaf: Leaf };
/** Flat cards with many leaves on each, turned every way, shaded darker towards the middle of the crown. */
function cards(list: { at: Vector3; size: number; q: Quaternion; k: number; hue: number }[], centre: Vector3, reach: number): BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], v = new Vector3(), n = new Vector3();
  list.forEach(({ at, size, q, k, hue }, i) => {
    n.copy(at).sub(centre).divideScalar(reach); n.y += 0.35; n.normalize();
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      v.set(x * size, y * size, 0).applyQuaternion(q).add(at);
      pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); uv.push((x + 1) / 2, (y + 1) / 2); col.push(k * (0.92 + hue * 0.3), k, k * (0.8 - hue * 0.25));
    }
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new Float32BufferAttribute(uv, 2)); g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
const UP = new Vector3(0, 1, 0);
function limb(a: Vector3, b: Vector3, r: number, r2: number, sides: number): BufferGeometry {
  const l = a.distanceTo(b), g = new CylinderGeometry(r2, r, l, sides, 1, true), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) uv.setY(i, uv.getY(i) * l * 0.7);
  return g.applyMatrix4(new Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), new Vector3(1, 1, 1)));
}
export type Species = "broad" | "tall" | "pine" | "dead" | "palm" | "bush";
const grown = new Map<string, Grown>();
/** Grows a tree about three metres tall by forking. The same seed always grows the same tree, and each is grown once per page. */
export function grow(kind: Species, seed: number): Grown {
  const key = `${kind}${seed}`, had = grown.get(key);
  if (had) return had;
  let n = seed * 101 + 7;
  const rnd = () => hash(n++, seed + 11), wood: BufferGeometry[] = [], list: Parameters<typeof cards>[0] = [], tips: Vector3[] = [];
  const any = () => new Quaternion(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
  let leaf: Leaf = "broad", centre = new Vector3(0, 2.3, 0), reach = 1.5;
  if (kind === "pine") {
    leaf = "needle"; centre = new Vector3(0, 1.4, 0);
    wood.push(limb(new Vector3(), new Vector3(0.03, 3.5, 0), 0.13, 0.015, 9));
    for (let t = 0; t < 13; t += 1) {
      const y = 0.62 + t * 0.225, r = 1.02 * (1 - t / 13.6) ** 0.85 + 0.05, m = Math.max(4, Math.round(9 - t * 0.35));
      for (let i = 0; i < m; i += 1) {
        const a = (i / m) * 6.283 + t * 0.9 + rnd() * 0.35, droop = -0.32 - rnd() * 0.22, dir = new Vector3(Math.cos(a), 0, Math.sin(a));
        for (const [f, s] of [[0.42, 0.36], [0.78, 0.28]] as const) {
          const q = new Quaternion().setFromAxisAngle(UP, -a).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), droop)).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2 + (rnd() - 0.5) * 0.9));
          list.push({ at: dir.clone().multiplyScalar(r * f).setY(y + Math.sin(droop) * r * f), size: r * s + 0.07, q, k: (0.34 + f * 0.62) * (0.8 + rnd() * 0.3), hue: rnd() * 0.3 });
        }
      }
    }
  } else if (kind === "palm") {
    leaf = "frond"; let p = new Vector3();
    const lean = rnd() * 6.283;
    for (let i = 0; i < 9; i += 1) { const q = new Vector3(Math.cos(lean) * i * i * 0.011, 0.34 + i * 0.34, Math.sin(lean) * i * i * 0.011); wood.push(limb(p, q, 0.13 - i * 0.007, 0.115 - i * 0.007, 10)); p = q; }
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
    for (let f = 0; f < 19; f += 1) {
      const a = f * 2.4 + rnd(), rise = 0.95 - (f / 19) * 1.35, long = 1.5 + rnd() * 0.35, base = pos.length / 3, side = new Vector3(-Math.sin(a), 0, Math.cos(a)), at = p.clone();
      let tilt = rise;
      for (let s = 0; s <= 7; s += 1) {
        const w = 0.27 * Math.sin(Math.min(1, (s + 1.4) / 8.4) * Math.PI) + 0.03, k = 0.55 + (s / 7) * 0.45;
        for (const d of [-1, 1]) { pos.push(at.x + side.x * w * d, at.y - w * 0.45, at.z + side.z * w * d); nor.push(Math.cos(a) * 0.3 + side.x * d * 0.3, 1, Math.sin(a) * 0.3 + side.z * d * 0.3); uv.push(s / 7, (d + 1) / 2); col.push(k * (f > 15 ? 1.25 : 0.95), k, k * 0.7); }
        if (s < 7) idx.push(base + s * 2, base + s * 2 + 1, base + s * 2 + 2, base + s * 2 + 1, base + s * 2 + 3, base + s * 2 + 2);
        at.add(new Vector3(Math.cos(a) * Math.cos(tilt), Math.sin(tilt), Math.sin(a) * Math.cos(tilt)).multiplyScalar(long / 7)); tilt -= 0.27;
      }
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new Float32BufferAttribute(uv, 2)); g.setAttribute("color", new Float32BufferAttribute(col, 3)); g.setIndex(idx); g.normalizeNormals();
    const made = { wood: mergeGeometries(wood), leaves: g, leaf };
    grown.set(key, made);
    return made;
  } else if (kind === "bush") {
    centre = new Vector3(0, 0.1, 0); reach = 0.7;
    wood.push(limb(new Vector3(), new Vector3(0, 0.3, 0), 0.04, 0.02, 5));
    for (let i = 0; i < 130; i += 1) { const a = rnd() * 6.283, y = rnd(), r = Math.sqrt(1 - y * y) * (0.55 + rnd() * 0.2), d = 0.6 + rnd() * 0.4; list.push({ at: new Vector3(Math.cos(a) * r * d, 0.06 + y * 0.62 * d, Math.sin(a) * r * d), size: 0.15 + rnd() * 0.07, q: any(), k: (0.35 + y * 0.45 + (d - 0.6) * 0.7) * (0.8 + rnd() * 0.35), hue: rnd() * 0.5 }); }
  } else {
    const fork = (a: Vector3, dir: Vector3, l: number, r: number, depth: number) => {
      const b = a.clone().addScaledVector(dir, l * 0.5).add(new Vector3((rnd() - 0.5) * l * 0.16, 0, (rnd() - 0.5) * l * 0.16)), c = b.clone().addScaledVector(dir, l * 0.5);
      wood.push(limb(a, b, r, r * 0.86, depth > 2 ? 9 : 5), limb(b, c, r * 0.86, r * 0.7, depth > 2 ? 9 : 5));
      if (depth <= 1) tips.push(c);
      if (depth === 0) return;
      const m = depth > 2 ? 3 : 2 + (rnd() > 0.55 ? 1 : 0), spin = rnd() * 6.283;
      for (let i = 0; i < m; i += 1) {
        const lean = kind === "tall" ? 0.32 + rnd() * 0.3 : 0.5 + rnd() * 0.42, side = new Vector3(Math.cos(spin + (i / m) * 6.283), 0, Math.sin(spin + (i / m) * 6.283));
        fork(c, dir.clone().multiplyScalar(Math.cos(lean)).addScaledVector(side, Math.sin(lean)).add(new Vector3(0, 0.14, 0)).normalize(), l * (0.66 + rnd() * 0.14), r * 0.62, depth - 1);
      }
    };
    const trunk = kind === "tall" ? 1.35 : 0.98;
    // Roots flare where the trunk meets the ground.
    for (let i = 0; i < 5; i += 1) { const a = i * 1.257 + rnd(); wood.push(limb(new Vector3(Math.cos(a) * 0.34, -0.06, Math.sin(a) * 0.34), new Vector3(Math.cos(a) * 0.06, 0.3, Math.sin(a) * 0.06), 0.045, 0.1, 6)); }
    fork(new Vector3(0, -0.05, 0), new Vector3((rnd() - 0.5) * 0.12, 1, (rnd() - 0.5) * 0.12).normalize(), trunk, 0.17, 4);
    if (kind !== "dead") {
      centre = tips.reduce((s, t) => s.add(t), new Vector3()).divideScalar(tips.length); reach = Math.max(...tips.map((t) => t.distanceTo(centre))) + 0.2;
      for (const t of tips) for (let i = 0; i < 5; i += 1) {
        const at = t.clone().add(new Vector3(rnd() - 0.5, rnd() - 0.4, rnd() - 0.5).multiplyScalar(0.5)), out = Math.min(1, at.distanceTo(centre) / reach);
        list.push({ at, size: 0.2 + rnd() * 0.12, q: any(), k: (0.3 + out * 0.5 + Math.max(0, (at.y - centre.y) / reach) * 0.35) * (0.8 + rnd() * 0.35), hue: rnd() * 0.5 });
      }
    }
  }
  const made: Grown = { wood: mergeGeometries(wood), leaves: list.length ? cards(list, centre, reach) : null, leaf };
  grown.set(key, made);
  return made;
}
const BARK: Record<Species, string> = { broad: "#8d755f", tall: "#a39684", pine: "#7d6452", dead: "#8a817a", palm: "#b09a7c", bush: "#7d6452" };

export type Planted = { kind: Species; x: number; z: number; s: number; y?: number; seed?: number };
/** Any number of trees and bushes. Each kind of tree is drawn once, however many stand there. */
export function Woods({ items, green = "#8fae62", shadow = true }: { items: Planted[]; green?: string; shadow?: boolean }) {
  const groups = useMemo(() => {
    const m = new Map<string, Planted[]>();
    for (const t of items) { const k = `${t.kind}:${t.seed ?? 0}`; m.set(k, [...(m.get(k) ?? []), t]); }
    return [...m];
  }, [items]);
  return <group userData={{ live: true }}>{groups.map(([k, list]) => <Stand key={`${k}${list.length}`} list={list} green={green} shadow={shadow} />)}</group>;
}
function Stand({ list, green, shadow }: { list: Planted[]; green: string; shadow: boolean }) {
  const { kind, seed = 0 } = list[0], tree = useMemo(() => grow(kind, seed), [kind, seed]);
  const wood = useRef<InstancedMesh>(null), leaves = useRef<InstancedMesh>(null);
  React.useLayoutEffect(() => {
    const o = new Object3D(), c = new Color();
    list.forEach((t, i) => {
      o.position.set(t.x, (t.y ?? 0) - 0.03, t.z); o.rotation.set(0, hash(Math.round(t.x * 9), Math.round(t.z * 9)) * 6.283, 0); o.scale.set(t.s, t.s * (0.92 + hash(i, 5) * 0.18), t.s); o.updateMatrix();
      wood.current?.setMatrixAt(i, o.matrix); leaves.current?.setMatrixAt(i, o.matrix);
      leaves.current?.setColorAt(i, c.set(green).offsetHSL((hash(i, 21) - 0.5) * 0.05, (hash(i, 22) - 0.5) * 0.14, (hash(i, 23) - 0.5) * 0.09));
    });
    for (const m of [wood.current, leaves.current]) if (m) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); }
  }, [list, green]);
  return (
    <>
      <instancedMesh ref={wood} args={[tree.wood, undefined, list.length]} castShadow={shadow} receiveShadow><Stuff of="bark" tile={1} tileY={1} color={BARK[kind]} /></instancedMesh>
      {tree.leaves && <instancedMesh ref={leaves} args={[tree.leaves, undefined, list.length]} castShadow={shadow} receiveShadow><Foliage of={tree.leaf} sway={kind === "bush" ? 0.03 : kind === "pine" ? 0.015 : 0.035} /></instancedMesh>}
    </>
  );
}

const TUFT = once(() => {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
  for (let b = 0; b < 9; b += 1) {
    const a = b * 2.4, r = 0.05 * hash(b, 2), x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.55 + hash(b, 3) * 0.45, lean = 0.12 + hash(b, 4) * 0.34, w = 0.021, base = pos.length / 3;
    const dx = Math.cos(a) * lean, dz = Math.sin(a) * lean, sx = -Math.sin(a) * w, sz = Math.cos(a) * w;
    for (const [t, k] of [[0, 1], [0.5, 0.8]] as const) for (const s of [-1, 1]) { pos.push(x + dx * t * t + sx * s * k, h * t, z + dz * t * t + sz * s * k); nor.push(0, 1, 0); const c = 0.42 + t * 0.6; col.push(c, c, c); }
    pos.push(x + dx, h * 0.94, z + dz); nor.push(0, 1, 0); col.push(1.12, 1.12, 1);
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new Float32BufferAttribute(nor, 3)); g.setAttribute("color", new Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
});
/** Grass blades over the whole ground, thinner where people walk. */
export function Grass({ lie, color, second, amount = 1, tall = 0.24, flowers = 0, spread }: { lie: Lie; color: string; second: string; amount?: number; tall?: number; flowers?: number; /** Where a tuft goes, from two numbers between 0 and 1. */ spread?: (u: number, v: number) => V3 | null }) {
  const count = Math.round(9500 * amount), mesh = useRef<InstancedMesh>(null);
  const compile = useMemo(() => (shader: Parameters<MeshStandardMaterial["onBeforeCompile"]>[0]) => {
    shader.uniforms.uWind = breeze;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float uWind;").replace("#include <begin_vertex>", `#include <begin_vertex>
      vec2 at = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
      transformed.x += (sin(uWind * 1.4 + at.x * 0.7 + at.y * 0.4) * 0.16 + sin(uWind * 3.3 + at.x * 3.0) * 0.05) * position.y * position.y;`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
  }, []);
  React.useLayoutEffect(() => {
    const m = mesh.current; if (!m) return;
    const o = new Object3D(), a = new Color(color), b = new Color(second), c = new Color();
    let put = 0;
    for (let i = 0; i < count; i += 1) {
      const u = (i * 0.754877) % 1, v = (i * 0.569840) % 1, own = spread?.(u, v), z = own ? own[2] : 6.4 - v ** 1.5 * 27, x = own ? own[0] : (u * 2 - 1) * (7.5 + (6.4 - z) * 0.62);
      if (spread && !own) continue;
      const thick = field(x + 60, z + 20, 5, 5), walked = Math.abs(x) < 5 && z > -2.6 && z < 3 ? 0.62 : 1, r = hash(i, 9);
      o.position.set(x, own ? own[1] : groundAt(lie, x, z) - 0.01, z); o.rotation.set(0, r * 6.283, 0);
      const s = tall * walked * (0.5 + thick * 0.9 + r * 0.35); o.scale.set(0.5 + s * 1.6, s, 0.5 + s * 1.6); o.updateMatrix(); m.setMatrixAt(put, o.matrix);
      m.setColorAt(put++, c.copy(a).lerp(b, step(0.34, 0.66, thick) * 0.8 + r * 0.2).multiplyScalar(0.82 + hash(i, 4) * 0.36));
    }
    m.count = put; m.computeBoundingSphere();
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [lie, color, second, count, tall, spread]);
  return (
    <group userData={{ live: true }}>
      <instancedMesh key={count} ref={mesh} args={[TUFT(), undefined, count]} receiveShadow frustumCulled={Boolean(spread)}><meshStandardMaterial vertexColors side={DoubleSide} roughness={0.85} onBeforeCompile={compile} customProgramCacheKey={() => "grass"} /></instancedMesh>
      {flowers > 0 && <Scatter lie={lie} count={Math.round(420 * flowers)} seed={5} size={[0.03, 0.055]} lift={tall * 0.75} colors={["#f2ece0", "#f0c84a", "#d9679a", "#8f7fd6"]} clump />}
    </group>
  );
}
const PEBBLE = once(() => { const g = new IcosahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i += 1) { const k = 0.8 + fbm(mod(p.getX(i) * 0.3 + 0.5, 1), mod(p.getZ(i) * 0.3 + p.getY(i) * 0.2, 1), 5, 2) * 0.4; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.62, p.getZ(i) * k); } g.computeVertexNormals(); return g; });
/** Small things lying about: pebbles, shells, dropped leaves, flower heads. */
export function Scatter({ lie, count, seed, size, colors, lift = 0, clump, flat, from = -14, wide = 11 }: { lie: Lie; count: number; seed: number; size: [number, number]; colors: string[]; lift?: number; clump?: boolean; flat?: boolean; from?: number; wide?: number }) {
  const mesh = useRef<InstancedMesh>(null), sig = `${lie}${count}${seed}${colors.join()}`;
  React.useLayoutEffect(() => {
    const m = mesh.current; if (!m) return;
    const o = new Object3D(), c = new Color();
    for (let i = 0; i < count; i += 1) {
      let x = (hash(i, seed) * 2 - 1) * wide, z = 5.4 - hash(i, seed + 1) * (5.4 - from);
      if (clump) { const g = Math.floor(i / 14); x = (hash(g, seed) * 2 - 1) * wide + (hash(i, 3) - 0.5) * 1.6; z = 4 - hash(g, seed + 1) * (4 - from) + (hash(i, 7) - 0.5) * 1.6; if (Math.abs(x) < 4.6 && z > -2.4) x += Math.sign(x || 1) * 4.6; }
      o.position.set(x, groundAt(lie, x, z) + lift * (0.7 + hash(i, 8) * 0.6), z); o.rotation.set(flat ? (hash(i, 12) - 0.5) * 0.6 : 0, hash(i, 13) * 6.283, 0);
      const s = mix(size[0], size[1], hash(i, seed + 2) ** 2); o.scale.set(s, flat ? s * 0.08 : s, s * (flat ? 0.6 : 1)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(colors[i % colors.length]).multiplyScalar(0.75 + hash(i, 14) * 0.4));
    }
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  return <instancedMesh key={sig} ref={mesh} args={[PEBBLE(), undefined, count]} castShadow={size[1] > 0.05 && !flat} receiveShadow frustumCulled={false} userData={{ live: true }}><meshStandardMaterial roughness={0.9} /></instancedMesh>;
}

/* ---------- air ---------- */

export const AIR = {
  snow: { n: 1500, size: 0.05, c: ["#ffffff", "#e6f0fa"], v: [0.25, -0.75, 0.1], wobble: 0.5, add: false, a: 0.85 },
  dust: { n: 420, size: 0.022, c: ["#ffe6bd", "#fff5e0"], v: [0.05, 0.02, 0.02], wobble: 0.25, add: true, a: 0.3 },
  fireflies: { n: 90, size: 0.055, c: ["#d8ff6a", "#fff08a"], v: [0.02, 0.03, 0], wobble: 1.1, add: true, a: 1 },
  leaves: { n: 90, size: 0.085, c: ["#c98a3a", "#b8602e", "#d6b04a"], v: [0.55, -0.42, 0.12], wobble: 0.9, add: false, a: 1 },
  petals: { n: 160, size: 0.055, c: ["#f0a0b8", "#f6c23c", "#fff0e4"], v: [0.3, -0.36, 0.1], wobble: 0.7, add: false, a: 1 },
  embers: { n: 160, size: 0.035, c: ["#ff9a3c", "#ffd07a"], v: [0.12, 0.7, 0], wobble: 0.5, add: true, a: 1 },
  bubbles: { n: 170, size: 0.05, c: ["#cfeef2", "#ffffff"], v: [0, 0.5, 0], wobble: 0.2, add: true, a: 0.35 },
} as const;
/** Things drifting through the air. They all move in the shader, so a thousand flakes cost one draw. */
export function Drift({ of, still, amount = 1, deep = 30 }: { of: keyof typeof AIR; still: boolean; amount?: number; deep?: number }) {
  const s = AIR[of], n = Math.round(s.n * amount * 4.5);
  const g = useMade(() => {
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new Color(), made = new BufferGeometry();
    for (let i = 0; i < n; i += 1) { pos.set([hash(i, 1), hash(i, 2), hash(i, 3)], i * 3); c.set(s.c[i % s.c.length]).toArray(col, i * 3); }
    made.setAttribute("position", new BufferAttribute(pos, 3)); made.setAttribute("color", new BufferAttribute(col, 3));
    return made;
  }, [of, n]);
  const uniforms = useMemo(() => ({ uTime: { value: 3 }, uV: { value: new Vector3(...s.v) }, uSize: { value: s.size }, uA: { value: s.a }, uWob: { value: s.wobble }, uDeep: { value: deep }, uBlink: { value: of === "fireflies" ? 1 : 0 }, uH: { value: 800 }, uMid: { value: new Vector3() } }), [of, s, deep]);
  useFrame(({ size, viewport, camera }, dt) => { camera.getWorldDirection(uniforms.uMid.value).setY(0).normalize().multiplyScalar(11).add(camera.position); if (!still) uniforms.uTime.value += Math.min(dt, 0.1); uniforms.uH.value = size.height * viewport.dpr; });
  return (
    <points geometry={g} frustumCulled={false}>
      <shaderMaterial
        key={of} transparent depthWrite={false} blending={s.add ? AdditiveBlending : NormalBlending} ref={sharing(uniforms)}
        vertexShader={`uniform float uTime, uSize, uWob, uDeep, uH, uBlink; uniform vec3 uV, uMid; attribute vec3 color; varying vec3 vC; varying float vK;
          void main() { vec3 box = vec3(30.0, 9.0, uDeep), s = position; vec3 p = s * box + uV * uTime * (0.6 + 0.8 * s.zxy); p.y = mod(p.y, box.y); p.xz = uMid.xz + (fract((p.xz - uMid.xz) / box.xz) - 0.5) * box.xz;
            p += vec3(sin(uTime * 0.9 + s.y * 40.0), sin(uTime * 0.6 + s.x * 50.0) * 0.4, cos(uTime * 0.7 + s.z * 30.0)) * uWob * 0.4;
            vec4 m = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = max(1.0, uSize * (0.5 + s.y) * uH * projectionMatrix[1][1] * 0.5 / -m.z);
            vC = color; vK = mix(1.0, pow(0.5 + 0.5 * sin(uTime * (1.2 + s.x * 2.0) + s.y * 60.0), 3.0) * 2.6, uBlink); }`}
        fragmentShader={`uniform float uA; varying vec3 vC; varying float vK; void main() { float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, ${of === "leaves" || of === "petals" ? "0.42" : "0.05"}, d); if (a < 0.02) discard; gl_FragColor = vec4(vC * vK, a * uA); }`}
      />
    </points>
  );
}
/** Low banks of mist that slide across the ground. */
export function Mist({ color, thick, still }: { color: string; thick: number; still: boolean }) {
  const root = useRef<import("three").Group>(null);
  useFrame(({ clock }) => { if (root.current && !still) root.current.children.forEach((c, i) => { c.position.x = mod(i * 5.3 + clock.elapsedTime * (0.08 + (i % 3) * 0.04), 26) - 13; }); });
  return <group ref={root}>{Array.from({ length: 12 }, (_, i) => <sprite key={i} position={[mod(i * 5.3, 26) - 13, 0.35 + (i % 3) * 0.32, 1.6 - i * 1.1]} scale={[8.5, 2 + (i % 3) * 0.6, 1]}><spriteMaterial map={puff()} color={color} transparent opacity={thick * (0.16 + (i % 4) * 0.05)} depthWrite={false} fog={false} /></sprite>)}</group>;
}
