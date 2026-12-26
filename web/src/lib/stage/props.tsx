"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeElements } from "@react-three/fiber";
import {
  AdditiveBlending, BufferGeometry, Color, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, Object3D, Path, PlaneGeometry, Shape, Skeleton, SkinnedMesh, SphereGeometry, Uint16BufferAttribute, Vector2,
  type Bone, type Group, type MeshPhysicalMaterial, type Sprite, type Texture,
} from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { wetGround } from "./look";
import {
  awningCloth, beamFade, bumpy, chaiSign, clockFace, lampGlow, nightSky, numberPlate, puff, stationSign, surface, type SurfaceName,
} from "./textures";

export type V3 = [number, number, number];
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
const MAPS = ["map", "normalMap", "roughnessMap"] as const;

/**
 * Draws everything inside it as one mesh per kind of surface, because draw calls are what this scene runs out of.
 * Tint and tiling are baked into the vertices, and each `JOINT` group becomes a bone.
 * The originals stay in place, hidden, for clicks and for rebuilding when `sig` changes.
 */
export function Merged({ sig = "", children }: { sig?: string; children: React.ReactNode }) {
  const root = useRef<Group>(null);
  useLayoutEffect(() => {
    const g = root.current;
    if (!g) return;
    g.updateWorldMatrix(true, true);
    const joints: Object3D[] = [g];
    const piles = new Map<string, { material: MeshPhysicalMaterial; shadow: boolean; parts: BufferGeometry[] }>();
    const hidden: Object3D[] = [];
    const visit = (o: Object3D, joint: number) => {
      if (o.userData.live) return;
      if (o.userData.joint) joint = joints.push(o) - 1;
      const mesh = o as Mesh, m = mesh.material as MeshPhysicalMaterial;
      if (mesh.isMesh && !(o as InstancedMesh).isInstancedMesh && !Array.isArray(m) && !m.transparent && !Object.hasOwn(m, "onBeforeCompile")) {
        const of = m.userData.of as SurfaceName | undefined;
        const src = mesh.geometry, count = src.attributes.position.count;
        const part = new BufferGeometry();
        for (const k of ["position", "normal", "uv"]) part.setAttribute(k, src.attributes[k].clone());
        part.setIndex(src.index ? Array.from(src.index.array) : Array.from({ length: count }, (_, i) => i));
        part.applyMatrix4(joints[joint].matrixWorld.clone().invert().multiply(mesh.matrixWorld));
        const rep = of ? (m.normalMap ?? m.map)?.repeat : undefined, uv = part.attributes.uv;
        if (rep) for (let i = 0; i < count; i += 1) uv.setXY(i, uv.getX(i) * rep.x, uv.getY(i) * rep.y);
        const tint = new Float32Array(count * 3), bone = new Uint16Array(count * 4), weight = new Float32Array(count * 4);
        for (let i = 0; i < count; i += 1) {
          m.color.toArray(tint, i * 3);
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
          piles.set(key, (pile = { material, shadow: mesh.castShadow, parts: [] }));
        }
        pile.shadow ||= mesh.castShadow;
        pile.parts.push(part);
        hidden.push(mesh);
      }
      for (const c of o.children) visit(c, joint);
    };
    for (const c of g.children) visit(c, 0);
    // Vertices are stored in the space of their own joint, so no bind pose is needed.
    const skeleton = new Skeleton(joints as Bone[], joints.map(() => new Matrix4()));
    const made = [...piles.values()].map(({ material, shadow, parts }) => {
      const geometry = mergeGeometries(parts);
      parts.forEach((x) => x.dispose());
      let mesh: Mesh<BufferGeometry, MeshPhysicalMaterial>;
      if (joints.length > 1) {
        const skinned = new SkinnedMesh(geometry, material);
        skinned.bind(skeleton, new Matrix4());
        skinned.frustumCulled = false;
        mesh = skinned;
      } else mesh = new Mesh(geometry, material);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      mesh.raycast = () => {};
      return mesh;
    });
    // Layers rather than `visible`, so live children of a merged mesh are still drawn.
    hidden.forEach((o) => o.layers.set(31));
    g.add(...made);
    return () => {
      hidden.forEach((o) => o.layers.set(0));
      made.forEach((o) => { g.remove(o); o.geometry.dispose(); o.material.dispose(); });
      skeleton.dispose();
    };
  }, [sig]);
  return <group ref={root}>{children}</group>;
}

const boxes = new Map<string, BufferGeometry>();
/** Sleepers, planks and window bars repeat the same few sizes, so each size is built once per page. */
function wornBox([w, h, d]: V3, radius: number): BufferGeometry {
  const key = [w, h, d, radius].join();
  let g = boxes.get(key);
  if (!g) {
    const e = 1e-5, r = radius - e, s = new Shape();
    s.absarc(e, e, e, -Math.PI / 2, -Math.PI, true);
    s.absarc(e, h - r * 2, e, Math.PI, Math.PI / 2, true);
    s.absarc(w - r * 2, h - r * 2, e, Math.PI / 2, 0, true);
    s.absarc(w - r * 2, e, e, 0, -Math.PI / 2, true);
    g = new ExtrudeGeometry(s, { depth: d - radius * 2, bevelEnabled: true, bevelSegments: 8, steps: 1, bevelSize: radius - e, bevelThickness: radius, curveSegments: 2 });
    g.center();
    boxes.set(key, (g = toCreasedNormals(g, 0.4)));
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

function foldGeometry(width: number, height: number, folds: number, depth: number, hang: number) {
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

/** Proscenium: two heavy drapes, a swagged valance and a line of footlights. */
export function Proscenium() {
  const side = useMemo(() => foldGeometry(1.7, 5.1, 6, 0.13, 0), []);
  const top = useMemo(() => foldGeometry(13.8, 0.85, 34, 0.07, 0.22), []);
  useEffect(() => () => { side.dispose(); top.dispose(); }, [side, top]);
  return (
    <>
      {[-6, 6].map((x) => <mesh key={x} castShadow receiveShadow geometry={side} position={[x, 2.45, 3.2]}><Velvet /></mesh>)}
      <mesh castShadow geometry={top} position={[0, 4.75, 3.3]}><Velvet /></mesh>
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

/** The station building: limewashed brick, five lit arches, a tiled parapet. */
export function Arcade({ wall: tint = "#C9B48C" }: { wall?: string }) {
  const wall = useMemo(() => {
    const s = new Shape([new Vector2(-6.8, 0), new Vector2(6.8, 0), new Vector2(6.8, 3.25), new Vector2(-6.8, 3.25)]);
    for (let i = 0; i < 6; i += 1) {
      const x = -5.5 + i * 2.2;
      const h = new Path();
      h.moveTo(x - 0.62, 0.02);
      h.lineTo(x - 0.62, 1.55);
      h.absarc(x, 1.55, 0.62, Math.PI, 0, true);
      h.lineTo(x + 0.62, 0.02);
      s.holes.push(h);
    }
    return new ExtrudeGeometry(s, { depth: 0.32, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 24 });
  }, []);
  useEffect(() => () => wall.dispose(), [wall]);
  return (
    <group position={[0, 0, -3.35]}>
      <mesh castShadow receiveShadow geometry={wall}><Stuff of="plaster" tile={0.32} color={tint} /></mesh>
      {Array.from({ length: 6 }, (_, i) => (
        <group key={i} position={[-5.5 + i * 2.2, 0, 0]}>
          <mesh position={[0, 1.1, -0.5]}>
            <planeGeometry args={[1.8, 2.4]} />
            <meshBasicMaterial map={lampGlow()} color={i % 3 === 1 ? "#6b5a50" : "#ffffff"} />
          </mesh>
          {/* Fanlight and door frame, dark against the room behind */}
          {[-0.3, 0, 0.3].map((x) => <Box key={x} at={[x, 1.08, 0.06]} size={[0.035, 2.15, 0.05]}><Stuff of="planks" color="#33402f" /></Box>)}
          {[0.75, 1.55].map((y) => <Box key={y} at={[0, y, 0.06]} size={[1.24, 0.05, 0.06]}><Stuff of="planks" color="#33402f" /></Box>)}
          <Box at={[0, 0.38, 0.06]} size={[1.22, 0.72, 0.05]}><Stuff of="planks" tile={1.2} color="#4e6149" /></Box>
          <Box at={[1.1, 1.3, 0.38]} size={[0.26, 2.6, 0.1]}><Stuff of="plaster" tile={0.6} color="#B79E74" /></Box>
        </group>
      ))}
      <Box at={[0, 0.2, 0.36]} size={[13.6, 0.4, 0.1]}><Stuff of="plaster" tile={0.6} color="#5E2A22" /></Box>
      <Box at={[0, 2.72, 0.4]} size={[13.6, 0.14, 0.22]}><Stuff of="plaster" tile={0.6} color="#D8C49C" /></Box>
      <Box at={[0, 3.32, 0.26]} size={[13.8, 0.16, 0.6]}><Stuff of="plaster" tile={0.6} color="#D8C49C" /></Box>
      {[-2.7, 2.7].map((x) => <pointLight key={x} position={[x, 1.8, 1]} color={WARM} intensity={5} distance={5} decay={2} />)}
    </group>
  );
}

const RAIL: [number, number][] = [[-0.06, 0], [0.06, 0], [0.06, 0.012], [0.014, 0.024], [0.014, 0.062], [0.034, 0.072], [0.034, 0.098], [-0.034, 0.098], [-0.034, 0.072], [-0.014, 0.062], [-0.014, 0.024], [-0.06, 0.012]];

/** Rails on timber sleepers in a bed of loose stone. */
export function Track({ z }: { z: number }) {
  const rail = useMemo(() => new ExtrudeGeometry(new Shape(RAIL.map(([x, y]) => new Vector2(x, y))), { depth: 13, bevelEnabled: false }), []);
  const stone = useMemo(() => {
    const g = new IcosahedronGeometry(0.055, 0);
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
      m.setColorAt(i, c.setHSL(0.07 + a * 0.05, 0.06 + b * 0.1, 0.1 + d * 0.16));
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);
  return (
    <group position={[0, 0, z]}>
      <Box at={[0, 0.005, 0]} size={[13.2, 0.03, 1.5]}><meshStandardMaterial color="#17130f" roughness={1} /></Box>
      <instancedMesh ref={stones} args={[stone, undefined, 2600]} receiveShadow>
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
      <pointLight position={[0, 2.5, 0.12]} color={WARM} intensity={power} distance={8} decay={2} />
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

const KETTLE: [number, number][] = [[0, 0], [0.1, 0], [0.13, 0.05], [0.125, 0.11], [0.07, 0.17], [0.06, 0.18], [0.045, 0.2], [0.015, 0.21], [0.018, 0.235], [0, 0.24]];
const KULHAD: [number, number][] = [[0, 0], [0.026, 0], [0.033, 0.04], [0.042, 0.08], [0.036, 0.08], [0.028, 0.015], [0, 0.012]];
const JAR: [number, number][] = [[0, 0], [0.06, 0], [0.066, 0.02], [0.066, 0.13], [0.045, 0.16], [0.045, 0.18]];

export function ChaiStall() {
  const steam = useRef<(Sprite | null)[]>([]);
  useFrame(({ clock }) => steam.current.forEach((s, i) => {
    if (!s) return;
    const c = (clock.getElapsedTime() * 0.28 + i / 4) % 1;
    s.position.set(-0.3 + Math.sin(c * 5 + i) * 0.03, 1.36 + c * 0.5, 0.12);
    s.scale.setScalar(0.1 + c * 0.32);
    s.material.opacity = Math.sin(c * Math.PI) * 0.22;
  }));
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
      <group position={[-0.34, 1.16, 0.1]}>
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

function Wheel({ at, r = 0.25 }: { at: V3; r?: number }) {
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
const Maroon = ({ tile = 1 }: { tile?: number }) => <Stuff of="paint" tile={tile} color="#8A1A1E" clearcoat={0.55} clearcoatRoughness={0.28} metalness={0.15} />;
const Black = () => <Stuff of="paint" color="#2a292b" metalness={0.45} />;
const DOME: [number, number][] = [[0.15, 0], [0.13, 0.03], [0.125, 0.12], [0.1, 0.19], [0.05, 0.225], [0, 0.23]];
const FUNNEL: [number, number][] = [[0.17, 0], [0.12, 0.05], [0.1, 0.12], [0.105, 0.32], [0.15, 0.36], [0.155, 0.4], [0.12, 0.41], [0.1, 0.38]];

/** Built in two halves so it can come apart in the reveal. */
export function Locomotive({ front, rear }: { front: React.RefObject<Group | null>; rear: React.RefObject<Group | null> }) {
  return (
    <group>
      <group ref={front} userData={JOINT}>
        <Box at={[0.68, 0.42, 0]} size={[1.42, 0.09, 0.62]}><Black /></Box>
        <Box at={[0.6, 0.53, 0]} size={[1.24, 0.03, 0.86]}><Black /></Box>
        <Rod at={[0.5, 0.92, 0]} r={0.31} l={1.04} turn={Z90} sides={48}><Maroon tile={2} /></Rod>
        <Rod at={[1.18, 0.92, 0]} r={0.32} l={0.36} turn={Z90} sides={48}><Black /></Rod>
        {[0.06, 0.36, 0.68, 0.99].map((x) => <Rod key={x} at={[x, 0.92, 0]} r={0.319} l={0.028} turn={Z90} sides={48}><Brass /></Rod>)}
        {/* Smokebox door */}
        <mesh position={[0.905, 0.92, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow><sphereGeometry args={[0.54, 36, 12, 0, Math.PI * 2, 0, 0.5]} /><Black /></mesh>
        <Rod at={[1.37, 0.92, 0]} r={0.27} l={0.03} turn={Z90} sides={48}><Black /></Rod>
        <Rod at={[1.46, 0.92, 0]} r={0.02} l={0.07} turn={Z90}><Steel /></Rod>
        {Array.from({ length: 18 }, (_, i) => <mesh key={i} position={[1.363, 0.92 + Math.cos(i * 0.349) * 0.297, Math.sin(i * 0.349) * 0.297]}><sphereGeometry args={[0.011, 8, 6]} /><Iron /></mesh>)}
        <Turned at={[1.16, 1.2, 0]} profile={FUNNEL}><Stuff of="paint" color="#2a292b" metalness={0.45} side={DoubleSide} /></Turned>
        <mesh position={[1.16, 1.585, 0]} rotation={X90}><torusGeometry args={[0.145, 0.018, 10, 32]} /><Brass /></mesh>
        <Turned at={[0.52, 1.19, 0]} profile={DOME}><Brass /></Turned>
        <Turned at={[0.12, 1.2, 0]} profile={DOME} scale={0.72}><Maroon /></Turned>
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

/** Thin motion-blurred streaks and the rings they leave on the ground. `amount` is 0..4. */
export function Rainfall({ amount, still, floor = 0.02 }: { amount: () => number; still: boolean; floor?: number }) {
  const drops = useRef<InstancedMesh>(null), rings = useRef<InstancedMesh>(null);
  const o = useMemo(() => new Object3D(), []);
  useFrame(({ clock }) => {
    if (!drops.current || !rings.current) return;
    const t = still ? 0 : clock.getElapsedTime(), k = amount();
    drops.current.count = Math.min(900, Math.round(k * 260));
    rings.current.count = still ? 0 : Math.min(160, Math.round(k * 46));
    for (let i = 0; i < drops.current.count; i += 1) {
      const a = (i * 0.61803) % 1, b = (i * 0.75487) % 1, c = (i * 0.5698) % 1;
      const fall = (t * (1.5 + c * 0.5) + a * 7) % 1;
      o.position.set(-6.4 + a * 12.8 - fall * 0.35, 5.2 - fall * 5.2, -2.9 + b * 6.6);
      o.rotation.set(0, 0, -0.067);
      o.scale.set(1, 0.7 + c * 0.8, 1);
      o.updateMatrix();
      drops.current.setMatrixAt(i, o.matrix);
    }
    for (let i = 0; i < rings.current.count; i += 1) {
      const life = (t * 1.7 + ((i * 0.61803) % 1)) % 1, n = Math.floor(t * 1.7 + ((i * 0.61803) % 1));
      const a = ((i * 7 + n * 13) * 0.7548) % 1, b = ((i * 11 + n * 5) * 0.5698) % 1;
      o.position.set(-5.4 + a * 10.8, floor, -1.4 + b * 3.2);
      o.rotation.set(-Math.PI / 2, 0, 0);
      const s = 0.012 + life * 0.05;
      o.scale.set(s, s, (1 - life) * 0.01);
      o.updateMatrix();
      rings.current.setMatrixAt(i, o.matrix);
    }
    drops.current.instanceMatrix.needsUpdate = rings.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={drops} args={[undefined, undefined, 900]} frustumCulled={false}>
        <planeGeometry args={[0.005, 0.42]} />
        <meshBasicMaterial color="#cfdcf2" transparent opacity={0.17} depthWrite={false} side={DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={rings} args={[undefined, undefined, 160]} frustumCulled={false}>
        <ringGeometry args={[0.8, 1, 20]} />
        <meshBasicMaterial color="#dbe6f7" transparent opacity={0.16} depthWrite={false} />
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
