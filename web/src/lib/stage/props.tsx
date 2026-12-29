"use client";

import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeElements } from "@react-three/fiber";
import {
  AdditiveBlending, BufferGeometry, Color, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, Object3D, Path, PlaneGeometry, Shape, Skeleton, SkinnedMesh, SphereGeometry, Uint16BufferAttribute, Vector2, Vector3,
  type Bone, type Group, type MeshPhysicalMaterial, type ShaderMaterial, type Sprite, type Texture,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { wetGround } from "./look";
import {
  awningCloth, beamFade, bumpy, chaiSign, clockFace, lampGlow, nightSky, numberPlate, puff, stationSign, surface, type SurfaceName,
  draw, once,
} from "./textures";

export type V3 = [number, number, number];
/** Gives a shader the very settings object the page moves. Passed as a prop they would be copied, and its clock would stand still. */
export const sharing = (uniforms: ShaderMaterial["uniforms"]) => (m: ShaderMaterial | null) => { if (m) m.uniforms = uniforms; };
const STEEL = "#A9ADB3", SOOT = "#1B1A1C";
export const WARM = "#FFB463";

/** A real-world material: `of` picks the baked surface, `color` tints it. */
export function Stuff({ of, tile = 1, tileY, color = "#ffffff", bump = 1, ...rest }: { of: SurfaceName; tile?: number; tileY?: number; color?: string | Color; bump?: number } & Omit<ThreeElements["meshPhysicalMaterial"], "color">) {
  const s = surface(of, tile, tileY ?? tile);
  // The physical shader costs more per pixel, so only varnish, velvet and feathers pay for it.
  const Material = rest.clearcoat || rest.sheen || rest.iridescence ? "meshPhysicalMaterial" : "meshStandardMaterial";
  return <Material userData={{ of }} {...s} color={color} normalScale={[bump, bump]} {...rest} />;
}
export const Brass = () => <Stuff of="iron" tile={2} color="#FFD27A" metalness={1} roughness={0.57} bump={0.32} map={null} />;
export const Steel = () => <Stuff of="iron" tile={2} color={STEEL} metalness={1} roughness={0.57} bump={0.32} map={null} />;
export const Iron = ({ tile = 2 }: { tile?: number }) => <Stuff of="iron" tile={tile} metalness={0.65} roughness={1} />;

/** A mesh inside a `Merged` whose material changes on its own. */
export const LIVE = { live: true };
/** A group inside a `Merged` that is moved, turned or scaled as one piece. */
export const JOINT = { joint: true };
/** Pixels a metre must cover before every point of a shape is drawn. Below this the finest triangles are smaller than a pixel. */
const CLOSE = 240, eye = new Vector3();
const MAPS = ["map", "normalMap", "roughnessMap"] as const;

/**
 * Draws everything inside it as one mesh per kind of surface, because draw calls are what this scene runs out of.
 * Tint and tiling are baked into the vertices, and each `JOINT` group becomes a bone.
 * The originals stay in place, hidden, for clicks and for rebuilding when `sig` changes.
 */
export function Merged({ sig = "", far = false, children }: { sig?: string; /** Too far away for its shadows to be seen. */ far?: boolean; children: React.ReactNode }) {
  const root = useRef<Group>(null);
  useLayoutEffect(() => {
    const g = root.current;
    if (!g) return;
    g.updateWorldMatrix(true, true);
    const joints: Object3D[] = [g];
    const piles = new Map<string, { material: MeshPhysicalMaterial; shadow: boolean; parts: BufferGeometry[]; half: number[]; points: number; fewer: boolean }>();
    const hidden: Object3D[] = [];
    const visit = (o: Object3D, joint: number) => {
      if (o.userData.live) return;
      if (o.userData.joint) joint = joints.push(o) - 1;
      const mesh = o as Mesh, m = mesh.material as MeshPhysicalMaterial;
      if (mesh.isMesh && !(o as InstancedMesh).isInstancedMesh && !Array.isArray(m) && m.color && !m.transparent && !Object.hasOwn(m, "onBeforeCompile")) {
        const of = m.userData.of as SurfaceName | undefined;
        const src = mesh.geometry, count = src.attributes.position.count;
        const part = new BufferGeometry();
        for (const k of ["position", "normal", "uv"]) part.setAttribute(k, src.attributes[k].clone());
        part.setIndex(src.index ? Array.from(src.index.array) : Array.from({ length: count }, (_, i) => i));
        part.applyMatrix4(joints[joint].matrixWorld.clone().invert().multiply(mesh.matrixWorld));
        const rep = of ? (m.normalMap ?? m.map)?.repeat : undefined, uv = part.attributes.uv;
        if (rep) for (let i = 0; i < count; i += 1) uv.setXY(i, uv.getX(i) * rep.x, uv.getY(i) * rep.y);
        const own = m.vertexColors ? src.attributes.color : undefined;
        const tint = new Float32Array(count * 3), bone = new Uint16Array(count * 4), weight = new Float32Array(count * 4);
        for (let i = 0; i < count; i += 1) {
          m.color.toArray(tint, i * 3);
          if (own) for (let k = 0; k < 3; k += 1) tint[i * 3 + k] *= own.getComponent(i, k);
          bone[i * 4] = joint;
          weight[i * 4] = 1;
        }
        part.setAttribute("color", new Float32BufferAttribute(tint, 3));
        part.setAttribute("skinIndex", new Uint16BufferAttribute(bone, 4));
        part.setAttribute("skinWeight", new Float32BufferAttribute(weight, 4));
        const key = [
          m.type, of, ...MAPS.map((k) => (of ? Boolean(m[k]) : m[k]?.uuid)), m.metalness, m.roughness, m.side, m.emissive?.getHex(), m.emissiveIntensity, m.emissiveMap?.uuid,
          m.normalScale?.x, m.clearcoat, m.sheen, m.sheen && m.sheenColor?.getHex(), m.iridescence,
        ].join();
        let pile = piles.get(key);
        if (!pile) {
          const material = m.clone();
          material.color.set("#ffffff");
          material.vertexColors = true;
          if (of) for (const k of MAPS) if (m[k]) material[k] = surface(of)[k];
          piles.set(key, (pile = { material, shadow: mesh.castShadow && !far, parts: [], half: [], points: 0, fewer: false }));
        }
        pile.shadow ||= mesh.castShadow && !far;
        pile.parts.push(part);
        for (const i of (src.userData.half as number[] | undefined) ?? part.index!.array) pile.half.push(i + pile.points);
        pile.points += count;
        pile.fewer ||= Boolean(src.userData.half);
        hidden.push(mesh);
      }
      for (const c of o.children) visit(c, joint);
    };
    for (const c of g.children) visit(c, 0);
    // Vertices are stored in the space of their own joint, so no bind pose is needed.
    const skeleton = new Skeleton(joints as Bone[], joints.map(() => new Matrix4()));
    const made = [...piles.values()].map(({ material, shadow, parts, half, fewer }) => {
      const geometry = mergeGeometries(parts);
      parts.forEach((x) => x.dispose());
      let mesh: Mesh<BufferGeometry, MeshPhysicalMaterial>;
      if (joints.length > 1) {
        const skinned = new SkinnedMesh(geometry, material);
        skinned.bind(skeleton, new Matrix4());
        skinned.frustumCulled = false;
        mesh = skinned;
      } else mesh = new Mesh(geometry, material);
      if (fewer) {
        // Both ways of joining the points sit in one list, and each camera draws the part that suits its distance.
        const all = geometry.index!.count, at = new Vector3();
        geometry.setIndex([...geometry.index!.array, ...half]);
        geometry.setDrawRange(0, all);
        mesh.onBeforeRender = (gl, _scene, camera) => {
          const away = Math.max(0.1, at.setFromMatrixPosition(g.matrixWorld).distanceTo(eye.setFromMatrixPosition(camera.matrixWorld)));
          const tall = gl.getRenderTarget()?.height ?? gl.domElement.height;
          if ((camera.projectionMatrix.elements[5] * tall) / 2 / away > CLOSE) geometry.setDrawRange(0, all); else geometry.setDrawRange(all, half.length);
        };
      }
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      mesh.raycast = () => {};
      return mesh;
    });
    // Layers rather than `visible`, so live children of a merged mesh are still drawn.
    hidden.forEach((o) => o.layers.set(31));
    if (made.length) g.add(...made);
    return () => {
      hidden.forEach((o) => o.layers.set(0));
      made.forEach((o) => { g.remove(o); o.geometry.dispose(); o.material.dispose(); });
      skeleton.dispose();
    };
  }, [sig]);
  return <group ref={root}>{children}</group>;
}

const boxes = new Map<string, BufferGeometry>();
/**
 * A box with round edges, straight from the formula: every corner is a piece of a sphere, so its normals are known exactly.
 * One step across an edge already shades like a smooth curve; the old way needed eight and a search for creases.
 */
function wornBox([w, h, d]: V3, radius: number): BufferGeometry {
  const key = [w, h, d, radius].join();
  let g = boxes.get(key);
  if (!g) {
    const cuts = radius > 0.028 ? 3 : 1, n = cuts * 2 + 2, half = [w / 2 - radius, h / 2 - radius, d / 2 - radius];
    const bend = Array.from({ length: n }, (_, i) => (i <= cuts ? -Math.tan((1 - i / cuts) * (Math.PI / 4)) : Math.tan(((i - cuts - 1) / cuts) * (Math.PI / 4)))), side = (i: number) => (i <= cuts ? -1 : 1);
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], p = [0, 0, 0], q = [0, 0, 0];
    for (let axis = 0; axis < 3; axis += 1) for (const s of [1, -1]) {
      const a = (axis + 1) % 3, b = (axis + 2) % 3, base = pos.length / 3;
      for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) {
        const l = 1 / Math.hypot(bend[i], bend[j], 1);
        q[a] = bend[i] * l; q[b] = bend[j] * l; q[axis] = s * l;
        p[a] = side(i) * half[a] + q[a] * radius; p[b] = side(j) * half[b] + q[b] * radius; p[axis] = s * (half[axis] + l * radius);
        pos.push(p[0], p[1], p[2]); nor.push(q[0], q[1], q[2]);
        // In the size of the thing itself, so a surface has the same grain on every box.
        if (axis === 0) uv.push(p[2], p[1]); else if (axis === 1) uv.push(p[0], p[2]); else uv.push(p[0], p[1]);
        if (i < n - 1 && j < n - 1) { const k = base + j * n + i; if (s > 0) idx.push(k, k + 1, k + n, k + 1, k + n + 1, k + n); else idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); }
      }
    }
    g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    boxes.set(key, g);
  }
  return g;
}
/** A box with worn edges; nothing real has a perfectly sharp corner. */
export function Box({ at = [0, 0, 0], size, r, turn, children }: { at?: V3; size: V3; r?: number; turn?: V3; children: React.ReactNode }) {
  const radius = r ?? Math.min(0.025, Math.min(...size) * 0.3);
  return <mesh castShadow receiveShadow geometry={wornBox(size, radius)} position={at} rotation={turn}>{children}</mesh>;
}
export function Rod({ at = [0, 0, 0], r, r2, l, turn, sides = 20, children }: { at?: V3; r: number; r2?: number; l: number; turn?: V3; sides?: number; children: React.ReactNode }) {
  return (
    <mesh castShadow receiveShadow position={at} rotation={turn}>
      <cylinderGeometry args={[r2 ?? r, r, l, sides]} />
      {children}
    </mesh>
  );
}
/** Turned on a lathe: [radius, height] pairs from bottom to top. */
export function Turned({ at = [0, 0, 0], profile, turn, scale, children }: { at?: V3; profile: [number, number][]; turn?: V3; scale?: number | V3; children: React.ReactNode }) {
  const points = useMemo(() => profile.map(([x, y]) => new Vector2(x, y)), [profile]);
  return (
    <mesh castShadow receiveShadow position={at} rotation={turn} scale={scale}>
      <latheGeometry args={[points, 36]} />
      {children}
    </mesh>
  );
}
const X90: V3 = [Math.PI / 2, 0, 0], Z90: V3 = [0, 0, Math.PI / 2];

export function Ground({ height, thick, size, at, color = "#ffffff", tile = 0.42 }: { height: number; thick: number; size: [number, number]; at: [number, number]; color?: string; tile?: number }) {
  const compile = useMemo(() => wetGround(height), [height]);
  return (
    <Box at={[at[0], height - thick / 2, at[1]]} size={[size[0], thick, size[1]]} r={0.02}>
      <Stuff of="platform" tile={tile} color={color} onBeforeCompile={compile} customProgramCacheKey={() => `wet${height}`} />
    </Box>
  );
}

/* ---------- theatre ---------- */

export function foldGeometry(width: number, height: number, folds: number, depth: number, hang: number) {
  const g = new PlaneGeometry(width, height, folds * 10, 24);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const u = p.getX(i) / width + 0.5, v = p.getY(i) / height + 0.5;
    const wob = bumpy(u * 9, v * 3, 2) - 0.5;
    const loose = 0.55 + (1 - v) * 0.6;
    p.setZ(i, Math.sin(u * folds * Math.PI * 2 + wob * 2.4) * depth * loose + wob * depth);
    p.setX(i, p.getX(i) + Math.sin(u * folds * Math.PI * 4) * depth * 0.22);
    if (hang) p.setY(i, p.getY(i) - (1 - v) * Math.abs(Math.sin(u * Math.PI * folds * 0.25)) * hang);
  }
  g.computeVertexNormals();
  return g;
}
const Velvet = () => <Stuff of="cloth" tile={3} color="#7A0F1C" side={DoubleSide} sheen={1} sheenRoughness={0.35} sheenColor="#D9566A" bump={0.4} />;

/** The theatre round the stage: two heavy drapes and a swagged valance, and below a line of footlights. */
export function Curtain() {
  const side = useMemo(() => foldGeometry(1.7, 5.1, 6, 0.13, 0), []);
  const top = useMemo(() => foldGeometry(13.8, 0.85, 34, 0.07, 0.22), []);
  useEffect(() => () => { side.dispose(); top.dispose(); }, [side, top]);
  return (
    <>
      {[-6, 6].map((x) => <mesh key={x} castShadow receiveShadow geometry={side} position={[x, 2.45, 3.2]}><Velvet /></mesh>)}
      <mesh castShadow geometry={top} position={[0, 4.75, 3.3]}><Velvet /></mesh>
    </>
  );
}
export function Footlights() {
  return (
    <>
      <Box at={[0, -0.02, 4.02]} size={[13.6, 0.2, 0.22]}><Stuff of="paint" tile={0.6} color="#8A6428" metalness={0.75} /></Box>
      {Array.from({ length: 13 }, (_, i) => (
        <group key={i} position={[-5.4 + i * 0.9, 0.1, 3.96]}>
          <Rod r={0.05} l={0.05}><Brass /></Rod>
          <Bulb at={[0, 0.06, 0]} size={0.034} />
        </group>
      ))}
    </>
  );
}

export function Bulb({ at, size = 0.05, power = 5, color = WARM }: { at: V3; size?: number; power?: number; color?: string }) {
  return (
    <mesh position={at}>
      <sphereGeometry args={[size, 16, 12]} />
      <meshStandardMaterial color="#201208" emissive={color} emissiveIntensity={power} />
    </mesh>
  );
}

export function Sky() {
  return (
    <mesh position={[0, 4.6, -8]}>
      <planeGeometry args={[34, 17]} />
      <meshBasicMaterial map={nightSky()} fog={false} />
    </mesh>
  );
}

/* ---------- station ---------- */

const RAIL: [number, number][] = [[-0.06, 0], [0.06, 0], [0.06, 0.012], [0.014, 0.024], [0.014, 0.062], [0.034, 0.072], [0.034, 0.098], [-0.034, 0.098], [-0.034, 0.072], [-0.014, 0.062], [-0.014, 0.024], [-0.06, 0.012]];

/** Rails on timber sleepers in a bed of loose stone. */
export function Track({ z }: { z: number }) {
  const rail = useMemo(() => new ExtrudeGeometry(new Shape(RAIL.map(([x, y]) => new Vector2(x, y))), { depth: 13, bevelEnabled: false }), []);
  const stone = useMemo(() => {
    const g = new IcosahedronGeometry(0.04, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i += 1) {
      const k = 0.72 + bumpy(p.getX(i) * 90, p.getY(i) * 90, p.getZ(i) * 90) * 0.6;
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.75, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  const stones = useRef<InstancedMesh>(null);
  useEffect(() => () => { rail.dispose(); stone.dispose(); }, [rail, stone]);
  useLayoutEffect(() => {
    const m = stones.current;
    if (!m) return;
    const o = new Object3D(), c = new Color();
    for (let i = 0; i < m.count; i += 1) {
      const a = (i * 0.61803) % 1, b = (i * 0.75487) % 1, d = (i * 0.5698) % 1;
      const side = b * 2 - 1;
      o.position.set(-6.5 + a * 13, 0.018 + (1 - side * side) * 0.024, side * 0.72);
      o.rotation.set(a * 40, b * 40, d * 40);
      o.scale.setScalar(0.55 + d * 0.8);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.setHSL(0.07 + a * 0.05, 0.06 + b * 0.1, 0.05 + d * d * 0.15));
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);
  return (
    <group position={[0, 0, z]}>
      <Box at={[0, 0.005, 0]} size={[13.2, 0.03, 1.5]}><meshStandardMaterial color="#17130f" roughness={1} /></Box>
      <instancedMesh ref={stones} args={[stone, undefined, 5200]} receiveShadow>
        <meshStandardMaterial roughness={0.62} />
      </instancedMesh>
      {Array.from({ length: 21 }, (_, i) => (
        <Box key={i} at={[-6.3 + i * 0.63, 0.045, 0]} size={[0.17, 0.05, 1.04]} turn={[0, bumpy(i, 3, 1) * 0.06 - 0.03, 0]}><Stuff of="planks" tile={1.6} color="#6b5646" /></Box>
      ))}
      {[-0.3, 0.3].map((dz) => (
        <mesh key={dz} castShadow receiveShadow geometry={rail} position={[-6.5, 0.07, dz]} rotation={[0, Math.PI / 2, 0]}>
          <Stuff of="iron" tile={1.5} color="#cfc6bd" metalness={0.95} roughness={0.55} />
        </mesh>
      ))}
    </group>
  );
}

const POST: [number, number][] = [[0.13, 0], [0.13, 0.08], [0.09, 0.12], [0.075, 0.3], [0.09, 0.33], [0.05, 0.38], [0.036, 1.5], [0.055, 1.54], [0.036, 1.58], [0.03, 2.3], [0.06, 2.34], [0.02, 2.38]];
const LANTERN: [number, number][] = [[0.05, 0], [0.1, 0.02], [0.14, 0.26], [0.15, 0.28]];
const CAP: [number, number][] = [[0.19, 0], [0.17, 0.05], [0.08, 0.13], [0.05, 0.16], [0.02, 0.24], [0, 0.25]];

export function LampPost({ at, power = 14 }: { at: V3; power?: number }) {
  return (
    <group position={at}>
      <Turned profile={POST}><Stuff of="paint" color="#26332c" metalness={0.4} /></Turned>
      <mesh position={[0, 2.38, 0]}>
        <latheGeometry args={[LANTERN.map(([x, y]) => new Vector2(x, y)), 6]} />
        <meshPhysicalMaterial color="#ffdcae" transparent opacity={0.28} roughness={0.12} side={DoubleSide} emissive={WARM} emissiveIntensity={0.5} />
      </mesh>
      <Bulb at={[0, 2.52, 0]} size={0.055} power={9} />
      <Turned at={[0, 2.65, 0]} profile={CAP}><Stuff of="paint" color="#26332c" metalness={0.4} /></Turned>
      {power > 0 && <pointLight position={[0, 2.5, 0.12]} color={WARM} intensity={power} distance={8} decay={2} />}
    </group>
  );
}

export function StationBoard({ sign = stationSign() }: { sign?: Texture }) {
  return (
    <group>
      <Box size={[2.62, 0.78, 0.07]} r={0.015}><Stuff of="paint" tile={0.8} color="#2c2a28" metalness={0.5} /></Box>
      <mesh position={[0, 0, 0.037]}>
        <planeGeometry args={[2.54, 0.7]} />
        <meshPhysicalMaterial map={sign} roughnessMap={surface("paint", 2, 1).roughnessMap} normalMap={surface("paint", 2, 1).normalMap} roughness={0.8} clearcoat={0.35} clearcoatRoughness={0.3} emissive="#ffc27a" emissiveMap={sign} emissiveIntensity={0.55} />
      </mesh>
      {[-0.8, 0.8].map((x) => (
        <group key={x} position={[x, 0.42, 0.05]}>
          <Rod at={[0, 0.06, 0.1]} r={0.011} l={0.3} turn={[1.05, 0, 0]} sides={8}><Iron /></Rod>
          <Turned at={[0, 0.1, 0.27]} turn={[-0.5, 0, 0]} profile={SHADE}><Stuff of="paint" color="#20352d" side={DoubleSide} /></Turned>
          <Bulb at={[0, 0.1, 0.262]} size={0.03} power={8} />
        </group>
      ))}
    </group>
  );
}
const SHADE: [number, number][] = [[0.13, 0], [0.12, 0.02], [0.06, 0.08], [0.03, 0.1], [0.025, 0.14], [0, 0.145]];

export function PendantLamp({ at, power = 3 }: { at: V3; power?: number }) {
  return (
    <group position={at}>
      <Rod at={[0, 0.3, 0]} r={0.006} l={0.36} sides={6}><meshStandardMaterial color={SOOT} /></Rod>
      <Turned profile={SHADE}><Stuff of="paint" color="#20352d" side={DoubleSide} /></Turned>
      <Bulb at={[0, 0.01, 0]} size={0.036} power={8} />
      {power > 0 && <pointLight position={[0, -0.08, 0]} color={WARM} intensity={power} distance={4.5} decay={2} />}
    </group>
  );
}

/** Platform shelter: cast iron columns, timber beams and a sagging striped canvas. */
export function Shelter() {
  const cloth = useMemo(() => {
    const g = new PlaneGeometry(4.3, 2.05, 96, 24);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i += 1) {
      const u = p.getX(i) / 4.3 + 0.5, v = p.getY(i) / 2.05 + 0.5;
      const sag = Math.sin(u * Math.PI * 4) ** 2 * 0.05 + (bumpy(u * 8, v * 8, 4) - 0.5) * 0.08;
      p.setXYZ(i, p.getX(i), v * 0.42 - sag, 1.05 - v * 2.05);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  const valance = useMemo(() => {
    const s = new Shape();
    s.moveTo(-2.15, 0);
    for (let i = 0; i < 16; i += 1) {
      const x = -2.15 + i * 0.26875;
      s.quadraticCurveTo(x + 0.02, -0.2, x + 0.134, -0.21);
      s.quadraticCurveTo(x + 0.25, -0.2, x + 0.26875, 0);
    }
    const g = new ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false });
    const p = g.attributes.position, uv = new Float32BufferAttribute(p.count * 2, 2);
    for (let i = 0; i < p.count; i += 1) uv.setXY(i, p.getX(i) / 4.3 + 0.5, 0.3 + p.getY(i));
    g.setAttribute("uv", uv);
    return g;
  }, []);
  useEffect(() => () => { cloth.dispose(); valance.dispose(); }, [cloth, valance]);
  const canvas = <meshPhysicalMaterial map={awningCloth()} normalMap={surface("cloth", 8, 4).normalMap} normalScale={[0.5, 0.5]} roughness={0.85} side={DoubleSide} emissive="#ffffff" emissiveMap={awningCloth()} emissiveIntensity={0.035} />;
  return (
    <group position={[1.7, 2.32, 0.3]}>
      <mesh castShadow receiveShadow geometry={cloth}>{canvas}</mesh>
      <mesh castShadow geometry={valance} position={[0, 0, 1.05]}>{canvas}</mesh>
      {[-1.25, 1.6].map((x) => (
        <group key={x}>
          <Turned at={[x, -2.04, 0.45]} profile={COLUMN}><Stuff of="paint" color="#33463c" metalness={0.4} /></Turned>
          <Turned at={[x, -2.04, -0.75]} profile={COLUMN}><Stuff of="paint" color="#33463c" metalness={0.4} /></Turned>
          <Box at={[x, 0.05, 0]} size={[0.08, 0.09, 2]} turn={[0.2, 0, 0]}><Stuff of="planks" color="#8b6f55" /></Box>
        </group>
      ))}
      <Box at={[0, -0.03, 0.98]} size={[4.3, 0.09, 0.07]}><Stuff of="planks" tile={0.8} color="#8b6f55" /></Box>
      <PendantLamp at={[-0.75, -0.42, 0.1]} power={0} />
      <PendantLamp at={[0.95, -0.42, 0.1]} power={0} />
      <pointLight position={[0.1, -0.5, 0.1]} color={WARM} intensity={9} distance={5} decay={2} />
    </group>
  );
}
export const COLUMN: [number, number][] = [[0.12, 0], [0.12, 0.1], [0.075, 0.14], [0.06, 0.4], [0.075, 0.44], [0.052, 0.48], [0.045, 1.7], [0.07, 1.74], [0.05, 1.8], [0.1, 1.94], [0.11, 2.05]];

export function StationClock({ hand }: { hand: React.RefObject<Mesh | null> }) {
  return (
    <group>
      <Rod r={0.33} l={0.15} turn={X90} sides={48}><Stuff of="paint" color="#1e2a25" metalness={0.5} /></Rod>
      <mesh position={[0, 0, 0.07]}><torusGeometry args={[0.3, 0.028, 14, 48]} /><Brass /></mesh>
      <mesh position={[0, 0, 0.077]}><circleGeometry args={[0.285, 48]} /><meshStandardMaterial map={clockFace()} emissive="#ffe2b0" emissiveMap={clockFace()} emissiveIntensity={0.35} roughness={0.6} /></mesh>
      <group position={[0, 0, 0.09]} rotation={[0, 0, 2.1]}><Box at={[0, 0.06, 0]} size={[0.022, 0.14, 0.006]}><meshStandardMaterial color="#14100c" /></Box></group>
      <mesh ref={hand} userData={JOINT} position={[0, 0, 0.098]}><boxGeometry args={[0.013, 0.4, 0.006]} /><meshStandardMaterial color="#14100c" /></mesh>
      <mesh position={[0, 0, 0.11]}><circleGeometry args={[0.285, 48]} /><meshPhysicalMaterial transparent opacity={0.12} roughness={0.04} color="#ffffff" clearcoat={1} /></mesh>
      <Rod at={[0, -0.4, 0]} r={0.022} l={0.3} sides={10}><Iron /></Rod>
    </group>
  );
}

const BELL: [number, number][] = [[0.2, 0], [0.21, 0.015], [0.18, 0.05], [0.135, 0.13], [0.115, 0.24], [0.09, 0.3], [0.04, 0.33], [0, 0.335]];
export function StationBell() {
  return (
    <group>
      <Turned profile={BELL}><Stuff of="iron" tile={2} color="#FFC76A" metalness={1} roughness={0.42} bump={0.4} map={null} side={DoubleSide} /></Turned>
      <mesh position={[0, 0, 0]} castShadow><sphereGeometry args={[0.04, 16, 12]} /><Iron /></mesh>
      <mesh position={[0, 0.36, 0]}><torusGeometry args={[0.035, 0.012, 10, 20]} /><Iron /></mesh>
      <Rod at={[0, -0.12, 0]} r={0.008} l={0.2} sides={8}><Stuff of="cloth" color="#b79a6a" /></Rod>
    </group>
  );
}

export function Bench() {
  const slat = <Stuff of="planks" tile={1.4} color="#7d9276" clearcoat={0.25} clearcoatRoughness={0.4} />;
  return (
    <group>
      {[-0.13, -0.02, 0.09].map((z) => <Box key={z} at={[0, 0.27, z]} size={[1.2, 0.035, 0.09]}>{slat}</Box>)}
      {[0.4, 0.51, 0.62].map((y, i) => <Box key={y} at={[0, y, -0.2 - i * 0.025]} size={[1.2, 0.085, 0.03]} turn={[-0.2, 0, 0]}>{slat}</Box>)}
      {[-0.5, 0.5].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <Box at={[0, 0.13, 0.1]} size={[0.04, 0.26, 0.04]}><Iron /></Box>
          <Box at={[0, 0.33, -0.2]} size={[0.04, 0.68, 0.04]} turn={[-0.16, 0, 0]}><Iron /></Box>
          <Box at={[0, 0.24, -0.02]} size={[0.04, 0.03, 0.32]}><Iron /></Box>
          <mesh position={[0, 0.36, 0.02]} rotation={[0, Math.PI / 2, 0]} castShadow><torusGeometry args={[0.12, 0.016, 10, 24, Math.PI]} /><Iron /></mesh>
        </group>
      ))}
    </group>
  );
}

export function Trunk({ at, size, turn = 0, color }: { at: V3; size: V3; turn?: number; color: string }) {
  const [w, h, d] = size;
  return (
    <group position={at} rotation={[0, turn, 0]}>
      <Box size={size} r={0.03}><Stuff of="paint" tile={1.6} color={color} /></Box>
      <Box at={[0, h * 0.18, 0]} size={[w + 0.006, 0.012, d + 0.006]}><meshStandardMaterial color={SOOT} roughness={0.8} /></Box>
      {[-1, 1].flatMap((sx) => [-1, 1].map((sy) => <Box key={`${sx}${sy}`} at={[sx * (w / 2 - 0.022), sy * (h / 2 - 0.022), d / 2 - 0.016]} size={[0.06, 0.06, 0.045]} r={0.012}><Brass /></Box>))}
      {[-0.28, 0.28].map((x) => <Box key={x} at={[x * w, 0, 0]} size={[0.035, h + 0.012, d + 0.012]}><Stuff of="cloth" color="#5b3a24" /></Box>)}
      <mesh position={[0, h / 2, 0]} castShadow><torusGeometry args={[0.055, 0.011, 10, 20, Math.PI]} /><Brass /></mesh>
    </group>
  );
}

const KETTLE: [number, number][] = [[0, 0], [0.1, 0], [0.13, 0.05], [0.125, 0.11], [0.07, 0.17], [0.06, 0.18], [0.05, 0.176], [0, 0.17]];
const LID: [number, number][] = [[0.064, 0], [0.062, 0.008], [0.046, 0.024], [0.016, 0.034], [0.019, 0.058], [0, 0.063]];
const KULHAD: [number, number][] = [[0, 0], [0.026, 0], [0.033, 0.04], [0.042, 0.08], [0.036, 0.08], [0.028, 0.015], [0, 0.012]];
const JAR: [number, number][] = [[0, 0], [0.06, 0], [0.066, 0.02], [0.066, 0.13], [0.045, 0.16], [0.045, 0.18]];

/** `talk` is how loudly the kettle is speaking, 0 to 1: its lid rattles and it steams. */
export function ChaiStall({ talk }: { talk?: () => number } = {}) {
  const steam = useRef<(Sprite | null)[]>([]);
  const kettle = useRef<Group>(null), lid = useRef<Group>(null);
  useFrame(({ clock }) => steam.current.forEach((s, i) => {
    if (!s) return;
    const c = (clock.getElapsedTime() * 0.28 + i / 4) % 1;
    s.position.set(-0.3 + Math.sin(c * 5 + i) * 0.03, 1.36 + c * 0.5, 0.12);
    const v = talk?.() ?? 0;
    s.scale.setScalar((0.1 + c * 0.32) * (1 + v * 0.9));
    s.material.opacity = Math.sin(c * Math.PI) * (0.22 + v * 0.5);
  }));
  useFrame(({ clock }) => {
    const v = talk?.() ?? 0, t = clock.getElapsedTime();
    if (kettle.current) { kettle.current.rotation.z = Math.sin(t * 31) * v * 0.07; kettle.current.scale.set(1 + v * 0.06, 1 - v * 0.05, 1 + v * 0.06); }
    if (lid.current) { lid.current.position.y = 0.178 + v * 0.05; lid.current.rotation.z = -v * 0.45 + Math.sin(t * 39) * v * 0.12; }
  });
  return (
    <group>
      {[0.14, 0.38, 0.62, 0.86].map((y) => <Box key={y} at={[0, y, 0.44]} size={[1.4, 0.225, 0.04]}><Stuff of="planks" tile={0.9} color="#c08a5e" /></Box>)}
      {[-0.68, 0.68].map((x) => <Box key={x} at={[x, 0.5, 0]} size={[0.05, 0.96, 0.9]}><Stuff of="planks" tile={0.9} color="#a5744d" /></Box>)}
      <Box at={[0, 1.02, 0]} size={[1.56, 0.07, 1.08]}><Stuff of="iron" tile={0.9} color="#e6e2da" metalness={0.9} roughness={0.7} /></Box>
      <mesh position={[0, 0.72, 0.465]}><planeGeometry args={[1.15, 0.29]} /><meshPhysicalMaterial map={chaiSign()} roughness={0.45} /></mesh>
      {[-0.7, 0.7].map((x) => <Rod key={x} at={[x, 1.5, -0.38]} r={0.022} l={0.95} sides={10}><Stuff of="planks" color="#8b6f55" /></Rod>)}
      <group position={[0, 2, 0]} rotation={[0.16, 0, 0]}>
        {Array.from({ length: 13 }, (_, i) => <Rod key={i} at={[-0.78 + i * 0.13, 0, 0]} r={0.045} l={1.15} turn={X90} sides={10}><Stuff of="iron" tile={1.4} color="#fff4e6" metalness={0.45} /></Rod>)}
      </group>
      {[-0.7, 0.7].map((x) => <Rod key={x} at={[x, 1.46, 0.46]} r={0.016} l={0.86} sides={8}><Iron /></Rod>)}
      <PendantLamp at={[0.1, 1.72, 0.1]} power={3.4} />
      <Rod at={[-0.34, 1.1, 0.1]} r={0.15} l={0.1}><Iron /></Rod>
      <mesh position={[-0.34, 1.152, 0.1]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.1, 0.135, 28]} /><meshStandardMaterial color="#100" emissive="#ff5a1c" emissiveIntensity={4} /></mesh>
      <group ref={kettle} userData={JOINT} position={[-0.34, 1.16, 0.1]}>
        <group ref={lid} userData={JOINT} position={[0, 0.178, 0]}><Turned profile={LID}><Brass /></Turned></group>
        <Turned profile={KETTLE}><Stuff of="iron" tile={1.5} color="#f0e4d2" metalness={1} roughness={0.5} bump={0.5} map={null} /></Turned>
        <Rod at={[0.15, 0.1, 0]} r={0.03} r2={0.014} l={0.14} turn={[0, 0, -0.9]} sides={12}><Steel /></Rod>
        <mesh position={[0, 0.17, 0]}><torusGeometry args={[0.1, 0.009, 8, 24, Math.PI]} /><Iron /></mesh>
      </group>
      {[[0.12, 0.3], [0.23, 0.33], [0.34, 0.29], [0.18, 0.2], [0.29, 0.2]].map(([x, z], i) => <Turned key={i} at={[x, 1.055, z]} profile={KULHAD}><Stuff of="plaster" color="#A9583A" side={DoubleSide} /></Turned>)}
      {[0.48, 0.63].map((x, i) => (
        <group key={x} position={[x, 1.055, 0.12]}>
          <Turned profile={JAR}><meshPhysicalMaterial color="#dfeee8" transparent opacity={0.3} roughness={0.05} clearcoat={1} side={DoubleSide} /></Turned>
          <Rod at={[0, 0.06, 0]} r={0.052} l={0.1}><Stuff of="plaster" tile={2} color={i ? "#C98B45" : "#8C4A2A"} /></Rod>
          <Rod at={[0, 0.19, 0]} r={0.05} l={0.03}><Stuff of="paint" color="#A32A22" /></Rod>
        </group>
      ))}
      {[0, 1, 2, 3].map((i) => <sprite key={i} ref={(el) => { steam.current[i] = el; }}><spriteMaterial map={puff()} color="#ffe6c4" transparent opacity={0} depthWrite={false} /></sprite>)}
    </group>
  );
}

export function Signal({ lamp }: { lamp: React.RefObject<Mesh | null> }) {
  return (
    <group>
      <Rod at={[0, 1.35, 0]} r={0.06} r2={0.042} l={2.7}><Stuff of="paint" color="#d9d5cb" /></Rod>
      <Box at={[0, 2.6, 0]} size={[0.3, 0.5, 0.18]}><Stuff of="paint" color="#1d1d1f" /></Box>
      <Rod at={[0, 2.68, 0.13]} r={0.085} l={0.12} turn={X90}><Stuff of="paint" color="#1d1d1f" side={DoubleSide} /></Rod>
      <mesh ref={lamp} userData={LIVE} position={[0, 2.68, 0.17]}><sphereGeometry args={[0.07, 20, 14]} /><meshStandardMaterial color="#0c1a14" emissive="#54D6A5" emissiveIntensity={4} /></mesh>
      {Array.from({ length: 9 }, (_, i) => <Rod key={i} at={[0.12, 0.35 + i * 0.24, 0]} r={0.008} l={0.16} turn={Z90} sides={6}><Iron /></Rod>)}
    </group>
  );
}

/* ---------- the locomotive ---------- */

export function Wheel({ at, r = 0.25 }: { at: V3; r?: number }) {
  return (
    <group position={at} name="wheel">
      <mesh castShadow><torusGeometry args={[r - 0.022, 0.026, 12, 44]} /><Stuff of="iron" color="#d8d0c8" metalness={0.95} roughness={0.6} /></mesh>
      <mesh castShadow><torusGeometry args={[r - 0.055, 0.02, 10, 44]} /><Stuff of="paint" color="#8d1f1c" /></mesh>
      {Array.from({ length: 6 }, (_, i) => <Box key={i} size={[0.022, (r - 0.05) * 2, 0.022]} turn={[0, 0, (i / 6) * Math.PI]}><Stuff of="paint" color="#8d1f1c" /></Box>)}
      <Rod r={0.05} l={0.07} turn={X90}><Steel /></Rod>
      {/* Counterweight */}
      <mesh position={[0, 0, 0.004]}><ringGeometry args={[r * 0.5, r - 0.05, 24, 1, 3.6, 2.2]} /><Stuff of="paint" color="#8d1f1c" side={DoubleSide} /></mesh>
    </group>
  );
}
/** What the locomotive is painted. */
export const Livery = createContext("#8A1A1E");
const Maroon = ({ tile = 1 }: { tile?: number }) => <Stuff of="paint" tile={tile} color={useContext(Livery)} clearcoat={0.55} clearcoatRoughness={0.28} metalness={0.15} />;
const Black = () => <Stuff of="paint" color="#2a292b" metalness={0.45} />;
const DOME: [number, number][] = [[0.15, 0], [0.13, 0.03], [0.125, 0.12], [0.1, 0.19], [0.05, 0.225], [0, 0.23]];
const FUNNEL: [number, number][] = [[0.17, 0], [0.12, 0.05], [0.1, 0.12], [0.105, 0.32], [0.15, 0.36], [0.155, 0.4], [0.12, 0.41], [0.1, 0.38]];

/** Built in two halves so it can come apart in the reveal. */
const coals = once(() => draw(256, 256, (c) => {
  c.fillStyle = "#1a0400"; c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i += 1) {
    const a = i * 2.4, d = Math.sqrt(i / 260) * 122, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, heat = Math.max(0, 1 - d / 128) * 0.75 + ((i * 37) % 10) / 32;
    const g = c.createRadialGradient(x, y, 0, x, y, 15);
    g.addColorStop(0, `rgba(255,${Math.round(70 + heat * 150)},${Math.round(heat * 70)},${0.35 + heat * 0.6})`); g.addColorStop(1, "rgba(120,10,0,0)");
    c.fillStyle = g; c.fillRect(x - 15, y - 15, 30, 30);
  }
}));
/** `door` swings the smokebox door on its hinge, with the fire behind it: the mouth of the engine. */
export function Locomotive({ front, rear, door }: { front: React.RefObject<Group | null>; rear: React.RefObject<Group | null>; door?: React.RefObject<Group | null> }) {
  return (
    <group>
      <group ref={front} userData={JOINT}>
        <Box at={[0.68, 0.42, 0]} size={[1.42, 0.09, 0.62]}><Black /></Box>
        <Box at={[0.6, 0.53, 0]} size={[1.24, 0.03, 0.86]}><Black /></Box>
        {/* What is seen when it opens: the boiler's tubes, and a footplate that slides out for the driver to stand on */}
        <Rod at={[-0.024, 0.92, 0]} r={0.29} l={0.012} turn={Z90} sides={40}><Iron /></Rod>
        {Array.from({ length: 37 }, (_, i) => { const a = i * 2.4, d = Math.sqrt(i / 37) * 0.245; return <Rod key={i} at={[-0.034, 0.92 + Math.cos(a) * d, Math.sin(a) * d]} r={0.017} l={0.014} turn={Z90} sides={10}><Brass /></Rod>; })}
        <Box at={[-0.5, 0.435, 0]} size={[1, 0.02, 0.56]}><Stuff of="deckplate" tile={0.6} color="#8b8f94" metalness={0.6} /></Box>
        <Rod at={[0.5, 0.92, 0]} r={0.31} l={1.04} turn={Z90} sides={48}><Maroon tile={2} /></Rod>
        <Rod at={[1.18, 0.92, 0]} r={0.32} l={0.36} turn={Z90} sides={48}><Black /></Rod>
        {[0.06, 0.36, 0.68, 0.99].map((x) => <Rod key={x} at={[x, 0.92, 0]} r={0.319} l={0.028} turn={Z90} sides={48}><Brass /></Rod>)}
        {/* Smokebox door */}
        <mesh position={[1.3615, 0.92, 0]} rotation={[0, Math.PI / 2, 0]}><circleGeometry args={[0.25, 40]} /><meshStandardMaterial color="#100" emissive="#ffffff" emissiveMap={coals()} emissiveIntensity={2.6} /></mesh>
        <group ref={door} userData={JOINT} position={[1.37, 0.92, -0.27]}>
          <mesh position={[-0.465, 0, 0.27]} rotation={[0, 0, -Math.PI / 2]} castShadow><sphereGeometry args={[0.54, 36, 12, 0, Math.PI * 2, 0, 0.5]} /><Black /></mesh>
          <Rod at={[0, 0, 0.27]} r={0.27} l={0.03} turn={Z90} sides={48}><Black /></Rod>
          <Rod at={[0.09, 0, 0.27]} r={0.02} l={0.07} turn={Z90}><Steel /></Rod>
        </group>
        {Array.from({ length: 18 }, (_, i) => <mesh key={i} position={[1.363, 0.92 + Math.cos(i * 0.349) * 0.297, Math.sin(i * 0.349) * 0.297]}><sphereGeometry args={[0.011, 8, 6]} /><Iron /></mesh>)}
        <Turned at={[1.16, 1.2, 0]} profile={FUNNEL}><Stuff of="paint" color="#2a292b" metalness={0.45} side={DoubleSide} /></Turned>
        <mesh position={[1.16, 1.585, 0]} rotation={X90}><torusGeometry args={[0.145, 0.018, 10, 32]} /><Brass /></mesh>
        <Turned at={[0.52, 1.19, 0]} profile={DOME}><Brass /></Turned>
        <Turned at={[0.12, 1.2, 0]} profile={DOME} scale={0.72}><Maroon /></Turned>
        {/* Rows of rivets where the boiler plates meet */}
        {[0.21, 0.52, 0.84].map((x) => Array.from({ length: 22 }, (_, i) => { const a = 0.35 + (i / 21) * 5.6; return <mesh key={`${x}${i}`} position={[x, 0.92 - Math.cos(a) * 0.311, Math.sin(a) * 0.311]}><sphereGeometry args={[0.0075, 6, 4]} /><Brass /></mesh>; }))}
        {/* Safety valves, whistle, and guards over the wheels */}
        {[-0.05, 0.05].map((z) => <Turned key={z} at={[0.3, 1.22, z]} profile={[[0.03, 0], [0.026, 0.05], [0.014, 0.06], [0.014, 0.14], [0.026, 0.15], [0.02, 0.175], [0, 0.18]]}><Brass /></Turned>)}
        <Turned at={[0.02, 1.2, 0.17]} profile={[[0.012, 0], [0.012, 0.13], [0.03, 0.14], [0.03, 0.25], [0.012, 0.28], [0, 0.29]]}><Brass /></Turned>
        <Box at={[0.6, 0.538, 0]} size={[1.27, 0.018, 0.9]}><Stuff of="paint" color="#8f2a22" /></Box>
        {[0.35, -0.35].map((z) => <group key={`p${z}`}>{[0.24, 0.76].map((x) => <mesh key={x} castShadow position={[x, 0.25, z * 0.93]} rotation={X90}><cylinderGeometry args={[0.295, 0.295, 0.13, 28, 1, true, Math.PI / 2 + 0.35, Math.PI - 0.7]} /><Stuff of="paint" color="#2a292b" metalness={0.45} side={DoubleSide} /></mesh>)}</group>)}
        {/* Hook, chain and brake hoses on the buffer beam */}
        <mesh position={[1.49, 0.38, 0]} rotation={X90}><torusGeometry args={[0.035, 0.012, 8, 20, 4.6]} /><Iron /></mesh>
        {[0, 1, 2].map((i) => <mesh key={i} position={[1.5, 0.32 - i * 0.045, 0]} rotation={[0, i % 2 ? Math.PI / 2 : 0, 0]}><torusGeometry args={[0.024, 0.007, 6, 14]} /><Iron /></mesh>)}
        {[-0.14, 0.14].map((z) => <mesh key={z} position={[1.47, 0.36, z]} rotation={[0, 0, -0.4]}><torusGeometry args={[0.07, 0.014, 8, 18, 3.4]} /><Black /></mesh>)}
        {/* Headlamp */}
        <Rod at={[1.36, 1.33, 0]} r={0.09} l={0.14} turn={Z90} sides={28}><Brass /></Rod>
        <mesh position={[1.435, 1.33, 0]} rotation={[0, Math.PI / 2, 0]}><circleGeometry args={[0.075, 28]} /><meshStandardMaterial color="#201208" emissive="#ffd9a0" emissiveIntensity={9} /></mesh>
        <mesh position={[2.95, 1.2, 0.02]} rotation={[0, 0, -0.07]}><planeGeometry args={[3.1, 1.7]} /><meshBasicMaterial map={beamFade()} color="#ffcf8f" transparent opacity={0.16} blending={AdditiveBlending} depthWrite={false} side={DoubleSide} fog={false} /></mesh>
        {[0.35, -0.35].map((z) => (
          <group key={z}>
            <Rod at={[0.62, 1.1, z * 0.92]} r={0.009} l={1.2} turn={Z90} sides={8}><Steel /></Rod>
            {[0.1, 0.6, 1.12].map((x) => <mesh key={x} position={[x, 1.1, z * 0.9]}><sphereGeometry args={[0.017, 10, 8]} /><Brass /></mesh>)}
            <Rod at={[1.08, 0.33, z]} r={0.095} l={0.32} turn={Z90} sides={28}><Maroon /></Rod>
            {[0.92, 1.24].map((x) => <Rod key={x} at={[x, 0.33, z]} r={0.105} l={0.025} turn={Z90} sides={28}><Steel /></Rod>)}
            <Rod at={[0.72, 0.33, z * 1.05]} r={0.014} l={0.44} turn={Z90} sides={10}><Steel /></Rod>
            <Wheel at={[0.24, 0.25, z * 0.86]} />
            <Wheel at={[0.76, 0.25, z * 0.86]} />
            <Box at={[0.44, 0.2, z * 1.05]} size={[0.7, 0.035, 0.02]}><Steel /></Box>
            <Rod at={[1.5, 0.42, z * 0.6]} r={0.022} l={0.12} turn={Z90}><Steel /></Rod>
            <Rod at={[1.565, 0.42, z * 0.6]} r={0.065} l={0.02} turn={Z90} sides={28}><Steel /></Rod>
          </group>
        ))}
        <Box at={[1.42, 0.42, 0]} size={[0.06, 0.17, 0.8]}><Stuff of="paint" color="#B3261E" /></Box>
        {[-0.3, -0.18, -0.06, 0.06, 0.18, 0.3].map((z) => <Box key={z} at={[1.52, 0.2, z]} size={[0.02, 0.3, 0.035]} turn={[0, 0, 0.55]}><Iron /></Box>)}
      </group>
      <group ref={rear} userData={JOINT}>
        <Box at={[-0.52, 0.42, 0]} size={[1.06, 0.09, 0.62]}><Black /></Box>
        <Box at={[-0.52, 0.72, 0]} size={[1.02, 0.52, 0.84]} r={0.03}><Maroon /></Box>
        {[0.422, -0.422].map((z) => <Box key={z} at={[-0.52, 0.965, z]} size={[1.03, 0.025, 0.012]}><Brass /></Box>)}
        {[0.422, -0.422].map((z) => <Box key={`b${z}`} at={[-0.52, 0.485, z]} size={[1.03, 0.025, 0.012]}><Brass /></Box>)}
        <mesh position={[-0.52, 0.74, 0.428]}><planeGeometry args={[0.44, 0.165]} /><meshPhysicalMaterial map={numberPlate()} metalness={0.5} roughness={0.4} /></mesh>
        {/* Cab: real openings, lit by the firebox */}
        {[[-0.05, 0.4], [-0.05, -0.4], [-0.99, 0.4], [-0.99, -0.4]].map(([x, z]) => <Box key={`${x}${z}`} at={[x, 1.24, z]} size={[0.09, 0.54, 0.05]}><Maroon /></Box>)}
        {[0.4, -0.4].map((z) => <Box key={z} at={[-0.52, 1.46, z]} size={[1.03, 0.1, 0.05]}><Maroon /></Box>)}
        <Box at={[-0.01, 1.22, 0]} size={[0.04, 0.56, 0.8]}><Black /></Box>
        {/* Brass round the cab openings, ribs on the roof, steps up, and coal in the bunker */}
        {[0.428, -0.428].map((z) => <group key={`f${z}`}>{[[-0.52, 1.405, 0.86, 0.018], [-0.52, 0.99, 0.86, 0.018]].map(([x, y, l, h]) => <Box key={y} at={[x, y, z]} size={[l, h, 0.014]}><Brass /></Box>)}{[-0.1, -0.94].map((x) => <Box key={x} at={[x, 1.2, z]} size={[0.018, 0.42, 0.014]}><Brass /></Box>)}</group>)}
        {[-1, -0.68, -0.36, -0.04].map((x) => <group key={x} position={[x, 0.95, 0]} rotation={[0, Math.PI / 2, 0]}><mesh rotation={[0, 0, Math.PI / 2 - 0.64]}><torusGeometry args={[0.763, 0.009, 6, 24, 1.28]} /><Iron /></mesh></group>)}
        {Array.from({ length: 34 }, (_, i) => <mesh key={`c${i}`} castShadow position={[-0.99 + bumpy(i, 1, 2) * 0.22, 0.99 + bumpy(i, 4, 3) * 0.07, (bumpy(i, 7, 5) - 0.5) * 0.7]} rotation={[i, i * 2, i * 3]}><icosahedronGeometry args={[0.045 + (i % 4) * 0.008, 0]} /><Stuff of="rock" color="#2b2b30" roughness={0.5} metalness={0.2} /></mesh>)}
        <mesh position={[-0.035, 1.12, 0]} rotation={[0, -Math.PI / 2, 0]}><circleGeometry args={[0.12, 24]} /><meshStandardMaterial color="#200" emissive="#ff6a1f" emissiveIntensity={6} /></mesh>
        <pointLight position={[-0.45, 1.25, 0]} color="#ff9040" intensity={1.6} distance={1.9} decay={2} />
        <mesh castShadow position={[-0.52, 0.95, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.76, 0.76, 1.2, 40, 1, true, Math.PI / 2 - 0.64, 1.28]} /><Stuff of="paint" tile={2} color="#2a292b" metalness={0.45} side={DoubleSide} /></mesh>
        {[0.35, -0.35].map((z) => (
          <group key={z}>
            <Wheel at={[-0.26, 0.25, z * 0.86]} />
            <Wheel at={[-0.8, 0.25, z * 0.86]} />
            <Box at={[-0.5, 0.2, z * 1.05]} size={[0.68, 0.035, 0.02]}><Steel /></Box>
            <Rod at={[-1.02, 0.86, z * 1.22]} r={0.01} l={0.6} sides={8}><Brass /></Rod>
          </group>
        ))}
        {[0.24, 0.36].map((y) => <Box key={y} at={[-0.94, y - 0.06, 0.45]} size={[0.16, 0.02, 0.1]}><Iron /></Box>)}
      </group>
    </group>
  );
}

/* ---------- weather ---------- */

const RAIN = 5200, RINGS = 700;
const scatter = (n: number) => { const a = new Float32Array(n * 3); for (let i = 0; i < n; i += 1) a.set([(i * 0.61803399 + 0.5) % 1, (i * 0.75487767 + 0.5) % 1, (i * 0.56984029 + 0.5) % 1], i * 3); return a; };
/**
 * Rain over the whole country. The drops fill a block of air that goes where the camera looks and wraps round at its edges, so it has no end to find.
 * The graphics card moves them; the page only says how hard it rains. `amount` is 0..4.
 */
export function Rainfall({ amount, still, floor = 0.02 }: { amount: () => number; still: boolean; /** Height of the platform the rings lie on. */ floor?: number }) {
  const drops = useRef<InstancedMesh>(null), rings = useRef<InstancedMesh>(null), looking = useMemo(() => new Vector3(), []);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uMid: { value: new Vector3() }, uFloor: { value: floor } }), [floor]);
  const seeds = useMemo(() => [scatter(RAIN), scatter(RINGS)], []);
  useFrame(({ clock, camera }) => {
    if (!drops.current || !rings.current) return;
    const k = Math.max(0, amount());
    if (!still) uniforms.uTime.value = clock.getElapsedTime();
    camera.getWorldDirection(looking);
    uniforms.uMid.value.set(looking.x, 0, looking.z).normalize().multiplyScalar(14).add(camera.position);
    drops.current.count = Math.min(RAIN, Math.round(k * 1500));
    rings.current.count = still ? 0 : Math.min(RINGS, Math.round(k * 200));
  });
  return (
    <>
      <instancedMesh ref={drops} args={[undefined, undefined, RAIN]} frustumCulled={false}>
        <planeGeometry args={[1, 1]}><instancedBufferAttribute attach="attributes-seed" args={[seeds[0], 3]} /></planeGeometry>
        <shaderMaterial transparent depthWrite={false} side={DoubleSide} ref={sharing(uniforms)} vertexShader={`uniform float uTime; uniform vec3 uMid; attribute vec3 seed; varying float vA; varying float vY;
          void main() {
            vec3 box = vec3(34.0, 11.0, 34.0);
            float fall = fract(seed.y + uTime * (0.75 + seed.x * 0.25)), len = 0.3 + seed.z * 0.34;
            vec3 p = vec3(0.0, box.y * (1.0 - fall), 0.0);
            p.xz = uMid.xz + (fract((seed.xz * box.xz - uMid.xz) / box.xz) - 0.5) * box.xz; p.x -= fall * 0.75;
            vec3 away = p - cameraPosition; float far = length(away);
            vec3 down = normalize(vec3(0.068, 1.0, 0.0)), across = normalize(cross(away, down));
            p += across * position.x * max(0.005, far * 0.00075) + down * position.y * len;
            vA = smoothstep(1.2, 3.5, far) * (1.0 - smoothstep(24.0, 31.0, far)); vY = position.y;
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }`} fragmentShader={"varying float vA; varying float vY; void main() { gl_FragColor = vec4(0.62, 0.71, 0.88, 0.24 * vA * smoothstep(0.5, 0.1, abs(vY))); }"} />
      </instancedMesh>
      <instancedMesh ref={rings} args={[undefined, undefined, RINGS]} frustumCulled={false}>
        <ringGeometry args={[0.8, 1, 18]}><instancedBufferAttribute attach="attributes-seed" args={[seeds[1], 3]} /></ringGeometry>
        <shaderMaterial transparent depthWrite={false} ref={sharing(uniforms)} vertexShader={`uniform float uTime, uFloor; attribute vec3 seed; varying float vA;
          void main() {
            float beat = uTime * 1.7 + seed.x, life = fract(beat), n = floor(beat);
            vec2 at = fract(seed.yz + vec2(n * 0.7548, n * 0.5698)); vec3 p = vec3((at.x - 0.5) * 26.0, 0.0, at.y * 9.0 - 3.2);
            p.y = p.z > -0.7 && p.z < 1.9 ? uFloor : 0.02;
            p.xz += position.xy * (0.012 + life * 0.05); vA = 1.0 - life;
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }`} side={DoubleSide} fragmentShader={"varying float vA; void main() { gl_FragColor = vec4(0.7, 0.78, 0.92, 0.16 * vA); }"} />
      </instancedMesh>
    </>
  );
}

/** Steam that thins, spreads and drifts as it rises. */
export function Steam({ at, on }: { at: V3; on: () => boolean }) {
  const puffs = useRef<(Sprite | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime(), show = on();
    puffs.current.forEach((s, i) => {
      if (!s) return;
      s.visible = show;
      const c = (t * 0.2 + i / 14) % 1;
      s.position.set(at[0] - c * c * 1.5 + Math.sin(i * 9 + c * 3) * 0.08, at[1] + c * 1.7, at[2] + Math.cos(i * 5) * 0.1 * c);
      s.scale.setScalar(0.22 + c * 1.35);
      s.material.rotation = i * 1.7 + c * 0.8;
      s.material.opacity = Math.min(1, c * 9) * (1 - c) ** 1.6 * 0.42;
    });
  });
  return <>{Array.from({ length: 14 }, (_, i) => <sprite key={i} ref={(el) => { puffs.current[i] = el; }}><spriteMaterial map={puff()} color="#b9b3b4" transparent opacity={0} depthWrite={false} /></sprite>)}</>;
}

/** A tuft of cotton wool: a ball with softer balls pushed out of it. */
export function cottonGeometry(seed: number) {
  const g = new SphereGeometry(1, 72, 48);
  const p = g.attributes.position;
  const lumps = Array.from({ length: 26 }, (_, j) => {
    const y = 1 - (j + 0.5) / 13, a = j * 2.39996 + seed, r = Math.sqrt(1 - y * y);
    return [Math.cos(a) * r, y, Math.sin(a) * r, 0.16 + bumpy(j * 3, seed, 1) * 0.34];
  });
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    let out = 0;
    for (const [a, b, c, h] of lumps) out = Math.max(out, h * Math.sqrt(Math.max(0, 1 - (2 - 2 * (x * a + y * b + z * c)) * 4.2)));
    const k = 0.72 + out;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
}
