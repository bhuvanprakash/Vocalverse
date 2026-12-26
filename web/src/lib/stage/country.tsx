"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, IcosahedronGeometry, Object3D, type Group, type InstancedMesh } from "three";
import { useThree } from "@react-three/fiber";
import { Grass, Heavens, Skyless, Wind, Woods, type Planted, type Species } from "./nature";
import { fbm, hash, mix, mod, step } from "./paint";
import { Bench, Box, Bulb, COLUMN, Ground, Iron, Merged, Rod, StationBoard, Steel, Stuff, Turned, type V3 } from "./props";
import { City } from "./rooms";
import { heavenOf, Shrine, Unlit, type Sky } from "./scenery";
import { Autorickshaw, Houses } from "./sets";
import { lampGlow, puff } from "./textures";

/*
 * The country round Platform Zero, right to the horizon on every side, so the camera can go all the way round.
 * Tall things stand nearer than 8 or further than 29, because the camera travels in between.
 */

const LIVE = { live: true }, RAILS = 2.65, SECOND = 5.3, FAR = 1;
const field = (x: number, z: number, size: number, o = 4) => fbm(mod(x / (size * 6), 1), mod(z / (size * 6), 1), 6, o);
/** Level along the line and under the town, rolling in the fields, and hills all the way round the edge. */
export function countryAt(x: number, z: number): number {
  const r = Math.hypot(x, z), line = Math.abs(z - 4), town = step(-12, -22, z) * step(96, 80, Math.abs(x)) * step(-104, -86, z);
  const roll = step(13, 38, r) * step(3.6, 12, line) * (field(x + 20, z, 9, 3) - 0.42) * 3;
  const hill = step(62, 165, r) * step(8, 60, line) * ((1 - Math.abs(field(x + 40, z + 15, 26, 5) * 2 - 1)) ** 1.5 * 44 + 3);
  return -0.05 + (roll + hill) * (1 - town);
}
const inTown = (x: number, z: number) => z < -26 && Math.abs(x) < 50;
/** Room for the line, the yard, the road and the pond. */
const clear = (x: number, z: number, room = 0) => Math.abs(z - 4) < 3 + room || (Math.abs(x) < 9 + room && z > -8.5 - room && z < 5) || (z < -9 + room && z > -13.4 - room) || Math.hypot(x - POND[0], (z - POND[1]) * 1.3) < 9.5 + room;
const POND = [15, 27] as const;

function Fields() {
  const land = useMemo(() => {
    const rings = 86, around = 168, pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let i = 0; i <= rings; i += 1) for (let k = 0; k <= around; k += 1) {
      const r = 230 * (i / rings) ** 2.1, a = (k / around) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
      pos.push(x, countryAt(x, z), z); uv.push(x, -z);
      if (i < rings && k < around) { const p = i * (around + 1) + k, q = p + around + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const col = new Float32Array(pos.length), c = new Color(), green = new Color("#7c8f52"), straw = new Color("#a8965a"), earth = new Color("#96795a"), grit = new Color("#6f6860"), far = new Color("#5f7458"), rock = new Color("#8a8272");
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2], r = Math.hypot(x, z);
      // Fields in strips, each with its own crop.
      const crop = hash(Math.floor((x + field(x, z, 7, 2) * 5) / 11), Math.floor((z + 300) / 8));
      c.copy(green).lerp(straw, step(0.36, 0.64, field(x + 60, z, 5)) * 0.7);
      if (z > 9 && r > 20) c.lerp(crop > 0.6 ? straw : crop > 0.28 ? green : earth, 0.75);
      c.lerp(earth, Math.max(step(4.4, 2.7, Math.abs(z - 4)) * 0.8, step(11, 7, r) * 0.8, inTown(x, z) ? 0.8 : 0));
      c.lerp(grit, step(4.6, 2.9, Math.abs(z - 4)) * 0.9);
      c.lerp(far, step(60, 100, r)).lerp(rock, step(14, 34, y) * 0.8).multiplyScalar(0.8 + field(x, z, 2.2, 3) * 0.4);
      c.toArray(col, i);
    }
    g.setAttribute("color", new BufferAttribute(col, 3));
    return g;
  }, []);
  useEffect(() => () => land.dispose(), [land]);
  return <mesh receiveShadow geometry={land} userData={LIVE}><Stuff of="soil" tile={0.36} color="#ffffff" vertexColors roughness={1} /></mesh>;
}

const plant = (n: number, seed: number, kinds: Species[], from: number, to: number, size: [number, number], room: number): Planted[] =>
  Array.from({ length: n }, (_, i) => {
    const a = hash(i, seed) * Math.PI * 2, r = from + hash(i, seed + 1) ** 1.4 * (to - from), x = Math.cos(a) * r, z = Math.sin(a) * r;
    return { kind: kinds[Math.floor(hash(i, seed + 2) * kinds.length)], x, z, y: countryAt(x, z), s: size[0] + hash(i, seed + 3) * (size[1] - size[0]), seed: Math.floor(hash(i, seed + 4) * 2) };
  }).filter((t) => !clear(t.x, t.z, room) && !inTown(t.x, t.z));

const quarter = (all: Planted[]) => [0, 1, 2, 3].map((q) => all.filter((t) => Math.floor((Math.atan2(t.z, t.x) / (Math.PI / 2) + 4) % 4) === q));

/** Grass everywhere it is not walked on: thick near the line, thinner with distance. */
const QUARTERS = [0, 1, 2, 3].map((q) => (u: number, v: number): V3 | null => {
  const a = (q + u) * (Math.PI / 2), r = 7 + v ** 1.25 * 36, x = Math.cos(a) * r, z = Math.sin(a) * r;
  return clear(x, z) || inTown(x, z) ? null : [x, countryAt(x, z), z];
});

/* ---------- the railway ---------- */

const STONE = 4600, REACH = 20;
/** One line of track that goes out of sight both ways. `gap` leaves room for the piece of track that belongs to the stage. */
function Line({ z, gap = 0 }: { z: number; gap?: number }) {
  const stones = useRef<InstancedMesh>(null), sleepers = useRef<InstancedMesh>(null), n = 380;
  const stone = useMemo(() => new IcosahedronGeometry(0.042, 0), []);
  useEffect(() => () => stone.dispose(), [stone]);
  useLayoutEffect(() => {
    const o = new Object3D(), c = new Color();
    const put = (m: InstancedMesh | null, i: number, x: number) => { if (Math.abs(x) < gap) o.scale.setScalar(0); o.updateMatrix(); m?.setMatrixAt(i, o.matrix); };
    for (let i = 0; i < STONE; i += 1) {
      const a = (i * 0.61803) % 1, b = (i * 0.75487) % 1, d = (i * 0.5698) % 1, side = b * 2 - 1, x = (a * 2 - 1) * REACH;
      o.position.set(x, 0.018 + (1 - side * side) * 0.024, side * 0.78); o.rotation.set(a * 40, b * 40, d * 40); o.scale.set(1, 0.7, 1).multiplyScalar(0.75 + d * 0.95); put(stones.current, i, x);
      stones.current?.setColorAt(i, c.setHSL(0.07 + a * 0.05, 0.06 + b * 0.1, 0.2 + d * d * 0.34));
    }
    for (let i = 0; i < n; i += 1) { const x = (i - n / 2) * 0.63 + 0.3; o.position.set(x, 0.045, 0); o.rotation.set(0, hash(i, 3) * 0.06 - 0.03, 0); o.scale.set(0.17, 0.05, 1.04); put(sleepers.current, i, x); }
  }, [gap]);
  const reach = 120;
  return (
    <group position={[0, 0, z]}>
      {(gap ? [-1, 1] : [0]).map((s) => { const l = gap ? reach - gap : reach * 2, x = s * (gap + l / 2); return (
        <React.Fragment key={s}>
          <Box at={[x, -0.01, 0]} size={[l, 0.04, 1.7]}><Stuff of="soil" tile={0.8} color="#6b5f55" /></Box>
          {[-0.3, 0.3].map((dz) => <React.Fragment key={dz}><Box at={[x, 0.158, dz]} size={[l, 0.026, 0.066]}><Steel /></Box><Box at={[x, 0.11, dz]} size={[l, 0.08, 0.026]}><Iron /></Box></React.Fragment>)}
        </React.Fragment>); })}
      <instancedMesh ref={stones} args={[stone, undefined, STONE]} receiveShadow frustumCulled={false}><Stuff of="rock" tile={0.35} roughness={0.95} /></instancedMesh>
      <instancedMesh ref={sleepers} args={[undefined, undefined, n]} receiveShadow frustumCulled={false}><boxGeometry /><meshStandardMaterial color="#4d3e33" roughness={0.9} /></instancedMesh>
    </group>
  );
}

/** Light lying on the ground under a lamp. Real lamps cost every material in the scene; this costs one square. */
const Pool = ({ at, r = 2.6, power = 0.4 }: { at: V3; r?: number; power?: number }) => (
  <mesh position={at} rotation={[-Math.PI / 2, 0, 0]} userData={LIVE} renderOrder={2}><planeGeometry args={[r * 2, r * 2]} /><meshBasicMaterial map={puff()} color="#ffb765" transparent opacity={power} blending={AdditiveBlending} depthWrite={false} fog={false} /></mesh>
);
const Lamp = ({ at, tall = 2.5, on }: { at: V3; tall?: number; on: number }) => (
  <group position={at}>
    <Turned profile={[[0.12, 0], [0.12, 0.08], [0.07, 0.14], [0.045, 0.4], [0.032, tall], [0, tall]]}><Stuff of="paint" color="#26332c" metalness={0.4} /></Turned>
    <Turned at={[0, tall - 0.02, 0]} profile={[[0.17, 0], [0.15, 0.04], [0.05, 0.13], [0, 0.16]]}><Stuff of="paint" color="#26332c" side={DoubleSide} /></Turned>
    <Bulb at={[0, tall - 0.03, 0]} size={0.055} power={2 + on * 8} />
    {on > 0 && <Pool at={[0, 0.03, 0]} power={on * 0.42} />}
  </group>
);

/** The platform carries on past the station, with its lamps, benches and name. */
function Platforms({ on }: { on: number }) {
  return (
    <>
      {[-1, 1].map((s) => (
        <group key={s}>
          <Ground height={0.272} thick={0.27} size={[14.6, 2.6]} at={[s * 11.75, 0.6]} />
          <Box at={[s * 11.75, 0.268, 1.8]} size={[14.6, 0.03, 0.16]}><Stuff of="paint" tile={1.2} color="#D9A227" /></Box>
          <Box at={[s * 19.9, 0.1, 0.6]} size={[1.9, 0.05, 2.5]} turn={[0, 0, s * -0.145]}><Stuff of="platform" tile={0.42} /></Box>
          {[8.2, 11.8, 15.4].map((x) => <Lamp key={x} at={[s * x, 0.272, -0.1]} on={on} />)}
          {[9.9, 13.6].map((x) => <group key={x} position={[s * x, 0.272, 0]}><Bench /></group>)}
          <group position={[s * 17.4, 1.55, 0.2]} rotation={[0, s * -0.5, 0]}><StationBoard />{[-0.9, 0.9].map((d) => <Rod key={d} at={[d, -0.75, -0.05]} r={0.035} l={1.3} sides={8}><Iron /></Rod>)}</group>
          {/* Railings along the back */}
          {[0.45, 0.78].map((y) => <Box key={y} at={[s * 12.9, y, -0.78]} size={[12.2, 0.035, 0.035]}><Iron /></Box>)}
          {Array.from({ length: 13 }, (_, i) => <Box key={i} at={[s * (6.85 + i * 1.01), 0.42, -0.78]} size={[0.05, 0.84, 0.05]}><Iron /></Box>)}
        </group>
      ))}
    </>
  );
}

/** The iron footbridge at the far end. */
function Footbridge({ x }: { x: number }) {
  const green = <Stuff of="paint" tile={0.8} color="#3d5a4c" metalness={0.4} />, z0 = -1.7, z1 = 7.6, mid = (z0 + z1) / 2, y = 3;
  return (
    <group position={[x, 0, 0]}>
      <Box at={[0, y, mid]} size={[1.5, 0.1, z1 - z0]}><Stuff of="planks" tile={0.5} color="#8b6f55" /></Box>
      {[-0.75, 0.75].map((d) => (
        <React.Fragment key={d}>
          <Box at={[d, y - 0.02, mid]} size={[0.07, 0.24, z1 - z0]}>{green}</Box><Box at={[d, y + 0.82, mid]} size={[0.07, 0.07, z1 - z0]}>{green}</Box>
          {Array.from({ length: 9 }, (_, i) => <Box key={i} at={[d, y + 0.4, z0 + 0.58 + i * 1.02]} size={[0.035, 1.24, 0.035]} turn={[i % 2 ? 0.88 : -0.88, 0, 0]}>{green}</Box>)}
          {[z0 + 0.2, z1 - 0.2].map((z) => <Turned key={z} at={[d, 0, z]} scale={[1.2, y / 2.05, 1.2]} profile={COLUMN}>{green}</Turned>)}
        </React.Fragment>
      ))}
      {[z0 + 0.4, z1 - 0.4].map((z) => Array.from({ length: 14 }, (_, i) => <Box key={`${z}${i}`} at={[0.9 + i * 0.26, y - 0.1 - i * 0.21, z]} size={[0.28, 0.05, 0.9]}><Stuff of="planks" color="#8b6f55" /></Box>))}
      {[z0 + 0.4, z1 - 0.4].map((z) => [-0.45, 0.45].map((d) => <Box key={`${z}${d}`} at={[2.6, y / 2 - 0.1, z + d]} size={[4.45, 0.14, 0.05]} turn={[0, 0, -0.68]}>{green}</Box>))}
    </group>
  );
}

/* ---------- the station from behind ---------- */

function House({ on }: { on: number }) {
  const roof = useMemo(() => {
    // A hipped roof: four slopes that meet along a ridge.
    const w = 7.25, d = 1.95, y = 1.35, k = 5.4, A: V3 = [-w, 0, d], B: V3 = [w, 0, d], C: V3 = [w, 0, -d], D: V3 = [-w, 0, -d], L: V3 = [-k, y, 0], R: V3 = [k, y, 0];
    const tri: V3[] = [A, B, R, A, R, L, C, D, L, C, L, R, B, C, R, D, A, L], g = new BufferGeometry(), up = Math.hypot(d, y);
    g.setAttribute("position", new Float32BufferAttribute(tri.flat(), 3));
    g.setAttribute("uv", new Float32BufferAttribute(tri.flatMap(([x, h, z], i) => [i < 12 ? x : z, (h / y) * up]), 2)); g.computeVertexNormals();
    return g;
  }, []);
  useEffect(() => () => roof.dispose(), [roof]);
  const wall = <Stuff of="plaster" tile={0.32} color="#C9B48C" />, trim = <Stuff of="plaster" tile={0.6} color="#D8C49C" />, wood = <Stuff of="planks" color="#4e6149" />;
  const glass = (k: number) => <meshBasicMaterial map={lampGlow()} color={k % 3 === 1 ? "#5a4a40" : on ? "#ffffff" : "#8a7f70"} />;
  return (
    <group position={[0, 0, -5.55]}>
      <Box at={[0, 1.66, 0.02]} size={[13.6, 3.32, 3.3]}>{wall}</Box>
      <Box at={[0, 0.2, -0.02]} size={[13.74, 0.42, 3.4]}><Stuff of="plaster" tile={0.6} color="#5E2A22" /></Box>
      <Box at={[0, 3.34, 0]} size={[14, 0.16, 3.7]}>{trim}</Box>
      <mesh castShadow receiveShadow geometry={roof} position={[0, 3.42, 0]}><Stuff of="brick" tile={0.9} color="#c06a48" roughness={0.9} /></mesh>
      <Box at={[0, 4.78, 0]} size={[10.9, 0.09, 0.16]} r={0.03}><Stuff of="brick" tile={1} color="#9c4e36" /></Box>
      {[-3.6, 3.9].map((x) => <group key={x} position={[x, 4.6, 0.5]}><Box size={[0.46, 1.1, 0.46]}><Stuff of="brick" tile={0.8} color="#b9785a" /></Box><Box at={[0, 0.58, 0]} size={[0.58, 0.1, 0.58]}>{trim}</Box></group>)}
      {[-5.6, -4.1, -2.6, 2.6, 4.1, 5.6].map((x, i) => (
        <group key={x} position={[x, 1.55, -1.64]} rotation={[0, Math.PI, 0]}>
          <mesh position={[0, 0, 0.012]}><planeGeometry args={[0.8, 1.3]} />{glass(i)}</mesh>
          <Box at={[0, 0, 0.03]} size={[0.05, 1.3, 0.04]}>{wood}</Box>{[-0.3, 0.3].map((y) => <Box key={y} at={[0, y, 0.03]} size={[0.8, 0.04, 0.04]}>{wood}</Box>)}
          <Box at={[0, 0.74, 0.04]} size={[1.06, 0.14, 0.12]}>{trim}</Box><Box at={[0, -0.7, 0.06]} size={[1.06, 0.09, 0.18]}>{trim}</Box>
          {[-0.56, 0.56].map((d) => <Box key={d} at={[d, 0, 0.06]} size={[0.3, 1.3, 0.035]} turn={[0, d * 0.5, 0]}><Stuff of="planks" tile={1.2} color="#4e6149" /></Box>)}
        </group>
      ))}
      {[-1, 1].map((s) => <group key={s} position={[s * 6.82, 1.55, 0]} rotation={[0, s * (Math.PI / 2), 0]}><mesh position={[0, 0, 0.012]}><planeGeometry args={[0.9, 1.3]} />{glass(0)}</mesh><Box at={[0, 0, 0.03]} size={[0.05, 1.3, 0.04]}>{wood}</Box><Box at={[0, 0.74, 0.04]} size={[1.16, 0.14, 0.12]}>{trim}</Box></group>)}
      {on > 0 && [-6.3, -3.35, 3.35, 6.3].map((x) => (
        <group key={x} position={[x, 2.55, -1.72]}>
          <Turned at={[0, 0, -0.12]} profile={[[0.13, 0], [0.12, 0.03], [0.04, 0.1], [0, 0.12]]}><Iron /></Turned><Bulb at={[0, 0, -0.12]} size={0.04} power={9} />
          <mesh position={[0, -0.35, 0.03]} rotation={[0, Math.PI, 0]} userData={LIVE}><planeGeometry args={[3.2, 3.4]} /><meshBasicMaterial map={puff()} color="#ffa552" transparent opacity={on * 0.5} blending={AdditiveBlending} depthWrite={false} fog={false} /></mesh>
          <Pool at={[0, -2.52, -1.1]} r={2} power={on * 0.35} />
        </group>
      ))}
      {/* The way in from the road */}
      <group position={[0, 0, -1.65]} rotation={[0, Math.PI, 0]}>
        <mesh position={[0, 1.12, 0.012]}><planeGeometry args={[1.7, 2.1]} />{glass(0)}</mesh>
        {[-0.45, 0, 0.45].map((x) => <Box key={x} at={[x, 1.1, 0.03]} size={[0.045, 2.1, 0.05]}>{wood}</Box>)}
        <Box at={[0, 2.5, 0.85]} size={[4.1, 0.16, 1.8]}>{trim}</Box><Box at={[0, 0.07, 0.95]} size={[4.3, 0.16, 2]}><Stuff of="platform" tile={0.42} /></Box>
        {[-1.8, -0.75, 0.75, 1.8].map((x) => <Turned key={x} at={[x, 0.14, 1.55]} scale={[1.3, 1.11, 1.3]} profile={COLUMN}>{trim}</Turned>)}
        <group position={[0, 3.02, 1.62]}><StationBoard /></group>
        {on > 0 && <Pool at={[0, 0.17, 1.6]} r={3} power={on * 0.45} />}
      </group>
    </group>
  );
}

/** The road at the front of the station, with something waiting on it. */
function Road({ on }: { on: number }) {
  return (
    <>
      <Box at={[0, -0.02, -11.2]} size={[130, 0.06, 3.1]}><Stuff of="platform" tile={0.3} color="#6d6a6c" roughness={0.95} /></Box>
      <Box at={[0, -0.02, -8.6]} size={[9, 0.05, 2.4]}><Stuff of="paving" tile={0.42} color="#a59a8c" /></Box>
      {[-9.7, -12.7].map((z) => <Box key={z} at={[0, 0.02, z]} size={[130, 0.06, 0.12]}><Stuff of="plaster" tile={0.6} color="#a9a298" /></Box>)}
      {Array.from({ length: 25 }, (_, i) => <Box key={i} at={[-36 + i * 3, 0.013, -11.2]} size={[1.2, 0.004, 0.08]}><Stuff of="paint" tile={1} color="#cfc6ae" /></Box>)}
      {[-17, -8.5, 8.5, 17, 27, -27].map((x) => <Lamp key={x} at={[x, 0, -9.5]} tall={3.1} on={on} />)}
      {([[-4.9, -10.4, 0.1], [-7.2, -10.5, -0.05], [5.4, -11.9, Math.PI]] as const).map(([x, z, a]) => <group key={x} position={[x, 0.01, z]} rotation={[0, a, 0]} scale={0.82}><Autorickshaw lamp={on > 0} /></group>)}
    </>
  );
}

function Poles() {
  const xs = [-60, -48, -36, -24.5, -13, 13, 24.5, 36, 48, 60];
  const wires = useMemo(() => {
    const p: number[] = [];
    for (let i = 1; i < xs.length; i += 1) for (const [h, d] of [[4.6, -0.4], [4.6, 0.4], [4.25, -0.3], [4.25, 0.3]]) for (let s = 0; s < 14; s += 1) for (const t of [s / 14, (s + 1) / 14]) p.push(mix(xs[i - 1], xs[i], t), h - Math.sin(t * Math.PI) * 0.4 + (i === 5 ? 1 : 0) * Math.sin(t * Math.PI) * 0.2, -8.2 + d);
    const g = new BufferGeometry(); g.setAttribute("position", new Float32BufferAttribute(p, 3)); return g;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => wires.dispose(), [wires]);
  return <>{xs.map((x) => <group key={x} position={[x, 0, -8.2]}><Rod at={[0, 2.4, 0]} r={0.06} r2={0.045} l={4.9} sides={8}><Stuff of="planks" color="#5d4a3b" /></Rod>{[4.6, 4.25].map((y) => <Box key={y} at={[0, y, 0]} size={[0.06, 0.07, 1]}><Stuff of="planks" color="#5d4a3b" /></Box>)}</group>)}<lineSegments geometry={wires} userData={LIVE}><lineBasicMaterial color="#17161a" /></lineSegments></>;
}

/** A few houses out in the fields, with a light on. */
function Village({ on }: { on: number }) {
  return <>{([[-29, 21, 0.5], [-33, 27, 1.2], [-20, 34, 2.4], [34, 13, -0.9], [40, 19, -1.6], [2, 40, 3.1]] as const).map(([x, z, a], i) => (
    <group key={x} position={[x, countryAt(x, z) - 0.1, z]} rotation={[0, a, 0]} scale={1.35}>
      <Box at={[0, 0.75, 0]} size={[2.6, 1.5, 2]}><Stuff of="plaster" tile={0.4} color={["#c9a988", "#d8c3a0", "#a9b6b0"][i % 3]} /></Box>
      <mesh castShadow position={[0, 2.05, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1.12, 1, 0.9]}><coneGeometry args={[2, 1.2, 4]} /><Stuff of="planks" tile={2} color="#a58a5a" /></mesh>
      {[-1, 1].map((s) => <Box key={s} at={[s * 0.7, 0.9, -s * 1.005]} size={[0.5, 0.55, 0.02]}><meshStandardMaterial color="#2a1c10" emissive="#ffac55" emissiveIntensity={0.05 + on * 2} /></Box>)}
      <Box at={[0, 0.55, 1.005]} size={[0.6, 1.1, 0.02]}><Stuff of="planks" color="#5a4030" /></Box>
    </group>
  ))}</>;
}

/** Scenery that never moves: nobody works out again where it is, and puddles do not reflect it. The eye does not miss it; the frame rate would. */
function Settled({ children }: { children: React.ReactNode }) {
  const root = useRef<Group>(null), camera = useThree((s) => s.camera);
  useLayoutEffect(() => {
    const g = root.current; if (!g) return;
    camera.layers.enable(FAR);
    g.updateWorldMatrix(true, true);
    // `Merged` has already moved the pieces it replaced out of sight by their layer; those stay where they are.
    g.traverse((o) => { if (o.layers.mask === 1) o.layers.set(FAR); });
    g.updateMatrixWorld = () => {};
    return () => { delete (g as Partial<Group>).updateMatrixWorld; };
  });
  return <group ref={root}>{children}</group>;
}

/** How brightly people have their lamps on at each hour. */
export const LAMPS: Partial<Record<Sky, number>> = { night: 1, storm: 0.7, sunset: 0.6, dawn: 0.45 };

export function Country({ sky, still }: { sky: Sky; still: boolean }) {
  const on = LAMPS[sky] ?? 0, night = sky === "night";
  const trees = useMemo(() => quarter(plant(150, 5, ["broad", "broad", "tall", "palm"], 30, 104, [1.5, 2.9], 1.5)), []), bushes = useMemo(() => quarter(plant(110, 41, ["bush"], 10, 50, [0.4, 1], 0.4)), []);
  return (
    <>
      <Heavens of={heavenOf(sky)} still={still} />
      <Unlit key={sky}><Settled>
        <Fields />
        {/* Four quarters, so the ones behind the camera are not drawn. */}
        {QUARTERS.map((spread, q) => (
          <React.Fragment key={q}>
            <Grass lie="flat" color="#93a85a" second="#b09c55" tall={0.23} amount={0.24} spread={spread} />
            <Woods items={trees[q]} shadow={false} /><Woods items={bushes[q]} green="#7f9f52" shadow={false} />
          </React.Fragment>
        ))}
        <mesh position={[POND[0], 0.02, POND[1]]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 0.77, 1]} userData={LIVE}><circleGeometry args={[9, 64]} /><meshStandardMaterial color={night ? "#1b2a44" : "#5f8794"} roughness={0.08} metalness={0.6} /></mesh>
        <Merged><Platforms on={on} /><House on={on} /></Merged>
        <Merged far><Line z={RAILS} gap={6.5} /><Line z={SECOND} /><Footbridge x={30} />
        </Merged>
        <Merged far><Road on={on} /><Poles />
        {[-11.5, 0, 11.5].map((x) => <group key={x} position={[x, 0, -25]} scale={1.3}><Houses /></group>)}
        <group position={[0, 0, -28]}><City night={night} glow={on * 0.8} wall="#c9b08a" from={-7} low /></group>
        </Merged>
        <Merged far><Village on={on} />
        <group position={[-30, countryAt(-30, 42) + 0.1, 42]} rotation={[0, Math.PI * 0.8, 0]} scale={1.7}><Shrine color="#d9b48a" /></group>
        </Merged>
      </Settled></Unlit>
      <Wind still={still} />
    </>
  );
}

/** What lies behind the camera in any other open place: the same scenery again, facing back. It has no sky of its own. */
export function Behind({ children }: { children: React.ReactNode }) {
  return <group position={[0, 0, 23]} rotation={[0, Math.PI, 0]}><Skyless.Provider value>{children}</Skyless.Provider></group>;
}
