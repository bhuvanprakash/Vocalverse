"use client";

import React, { useMemo } from "react";
import { DoubleSide, Quaternion, Shape, ShapeGeometry, Vector3 } from "three";
import type { ScenePlan } from "@/lib/director/scene";
import { Beat } from "./flyers";
import { Part, Vapour } from "./living";
import { Ball, Clay, Lit, Paint, Wood } from "./parts";
import { Box, Brass, Iron, LIVE, Rod, Steel, Stuff, Turned, type V3 } from "./props";
import { draw, once } from "./textures";

/* Builds what Sarvam only had to describe: which kind of thing, which features, which colours. Everything stands on y = 0 and faces +z. */

type Of<T extends ScenePlan["type"]> = Extract<ScenePlan, { type: T }>;
const two = (f: (d: number) => React.ReactNode) => [-1, 1].map((d) => <React.Fragment key={d}>{f(d)}</React.Fragment>);
const UP = new Vector3(0, 1, 0);

/** A round limb from one point to another, thinner at the far end, with a rounded joint. */
function Limb({ from, to, r, r2 = r, children }: { from: V3; to: V3; r: number; r2?: number; children: React.ReactNode }) {
  const a = new Vector3(...from), b = new Vector3(...to), l = a.distanceTo(b), turn = new Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize());
  return <><mesh castShadow receiveShadow position={a.clone().lerp(b, 0.5)} quaternion={turn}><cylinderGeometry args={[r2, r, l, 22]} />{children}</mesh><Ball at={to} r={r2}>{children}</Ball></>;
}
const Cone = ({ at, r, h, turn, children }: { at: V3; r: number; h: number; turn?: V3; children: React.ReactNode }) => <mesh castShadow position={at} rotation={turn}><coneGeometry args={[r, h, 20]} />{children}</mesh>;

/** Skin stretched between three fingers. */
const membrane = once(() => { const g = new ShapeGeometry(new Shape().moveTo(0, 0.12).quadraticCurveTo(0.35, 0.6, 0.72, 0.5).quadraticCurveTo(0.95, 0.4, 1.05, 0.05).quadraticCurveTo(0.8, 0.12, 0.72, -0.16).quadraticCurveTo(0.5, 0, 0.4, -0.3).quadraticCurveTo(0.22, -0.12, 0, -0.16).closePath(), 14); g.rotateX(-Math.PI / 2); return g; });

function Creature({ p }: { p: Of<"creature"> }) {
  const skin = <Stuff of="knit" tile={5} color={p.main} />, soft = <Stuff of="knit" tile={5} color={p.belly} />, trim = <Clay c={p.accent} />;
  const long = 0.34 * p.long, wide = p.legs === 2 ? 0.25 : 0.24, tall = p.legs === 0 ? 0.17 : p.back === "shell" ? 0.27 : p.legs === 2 ? 0.52 : 0.5, bird = p.head === "beak", tip = tall + 0.14 + p.neck * 0.72;
  // A two-legged body stands up; a four-legged one lies along its legs.
  const lift = p.legs === 2 && !bird ? -0.5 : bird ? -0.3 : 0;
  const head: V3 = [0, tip + (lift ? 0.1 : 0.06), long * 0.8 + 0.1 + p.neck * 0.12];
  const s = 1.18 / Math.max(1, tip * 0.95);
  const spine = Array.from({ length: 7 }, (_, i): V3 => { const t = i / 6; return [0, tall + 0.21 - t * 0.02, long * 0.7 - t * long * 1.6]; });
  const tail = Array.from({ length: 6 }, (_, i): V3 => { const t = i / 5; return [Math.sin(t * 3.4) * 0.16, Math.max(0.05, tall + 0.03 - t * tall * 0.95), -long * 0.75 - t * 0.85]; });
  return (
    <group scale={s}>
      <Part shake={0.02} grow={0.02}>
        <group position={[0, tall, 0]} rotation={[lift, 0, 0]}><Ball at={[0, 0, 0]} r={[wide, 0.235, long]}>{skin}</Ball><Ball at={[0, -0.04, 0.035]} r={[wide * 0.86, 0.212, long * 0.97]}>{soft}</Ball></group>
        <Limb from={[0, tall + 0.04, long * 0.62]} to={[0, head[1] - 0.06, head[2] - 0.05]} r={0.15 - p.neck * 0.03} r2={0.1}>{skin}</Limb>
        {p.legs === 4 && two((d) => [long * 0.62, -long * 0.62].map((z) => <React.Fragment key={z}><Limb from={[d * 0.14, tall - 0.06, z]} to={[d * 0.15, 0.06, z + 0.01]} r={0.085} r2={0.056}>{skin}</Limb><Ball at={[d * 0.15, 0.035, z + 0.04]} r={[0.07, 0.036, 0.09]}>{trim}</Ball></React.Fragment>))}
        {p.legs === 2 && two((d) => <><Limb from={[d * 0.12, tall - 0.08, -0.02]} to={[d * 0.14, 0.05, 0.02]} r={bird ? 0.035 : 0.12} r2={bird ? 0.022 : 0.06}>{bird ? trim : skin}</Limb><Ball at={[d * 0.14, 0.03, 0.08]} r={[0.07, 0.03, 0.12]}>{bird ? trim : skin}</Ball>{!bird && <Limb from={[d * 0.18, tall + 0.1, long * 0.55]} to={[d * 0.2, tall + 0.02, long * 0.55 + 0.17]} r={0.04} r2={0.024}>{skin}</Limb>}</>)}
        {p.legs === 0 && Array.from({ length: 5 }, (_, i) => <Ball key={i} at={[Math.sin(i * 1.5) * 0.2, 0.15 - i * 0.012, -0.1 - i * 0.2]} r={[0.17 - i * 0.02, 0.15 - i * 0.02, 0.2]}>{skin}</Ball>)}

        {p.back === "spikes" && [...spine, ...(p.tail === "long" ? tail.slice(1, 5) : [])].map((at, i) => <Cone key={i} at={[at[0], at[1] + (i < 7 ? 0.05 : 0.09), at[2]]} r={0.05} h={i < 7 ? 0.16 : 0.12} turn={[-0.35, 0, 0]}>{trim}</Cone>)}
        {p.back === "hump" && [0.1, -0.16].map((z) => <Ball key={z} at={[0, tall + 0.2, z]} r={[0.15, 0.2, 0.13]}>{skin}</Ball>)}
        {p.back === "shell" && <><Ball at={[0, tall + 0.02, -0.02]} r={[0.36, 0.3, 0.42]}><Paint c={p.accent} shine={0.2} /></Ball>{Array.from({ length: 7 }, (_, i) => { const a = i * 1.047, k = i === 6 ? 0 : 1; return <Ball key={i} at={[Math.cos(a) * 0.21 * k, tall + 0.32 - k * 0.1, -0.02 + Math.sin(a) * 0.25 * k]} r={[0.085, 0.022, 0.085]}>{skin}</Ball>; })}</>}

        {p.tail === "short" && <Part at={[0, tall + 0.06, -long * 0.9]} shake={0.4}><Limb from={[0, 0, 0]} to={[0, 0.05, -0.17]} r={0.055} r2={0.025}>{bird ? trim : skin}</Limb></Part>}
        {p.tail === "long" && <Part shake={0.05}>{tail.slice(1).map((to, i) => <Limb key={i} from={tail[i]} to={to} r={0.12 - i * 0.02} r2={0.1 - i * 0.02}>{skin}</Limb>)}<Cone at={[tail[5][0], tail[5][1] + 0.01, tail[5][2] - 0.08]} r={0.07} h={0.17} turn={[-Math.PI / 2, 0, 0]}>{trim}</Cone></Part>}
        {p.tail === "fan" && <Part at={[0, tall + 0.02, -long * 0.6]} turn={[-0.12, 0, 0]} shake={0.05} grow={0.1}>{Array.from({ length: 17 }, (_, i) => { const a = (i / 16 - 0.5) * 2.75, l = 0.98 - Math.abs(a) * 0.09; return (
          <group key={i} rotation={[-0.22, 0, -a]} position={[0, 0, -0.012 * (i % 2)]}>
            <Ball at={[0, l * 0.52, 0]} r={[0.058, l * 0.5, 0.012]}><Paint c="#1f7f52" shine={0.35} /></Ball>
            <Ball at={[0, l * 0.88, 0.01]} r={[0.082, 0.1, 0.013]}><Paint c={p.accent} shine={0.5} /></Ball><Ball at={[0, l * 0.875, 0.021]} r={[0.056, 0.066, 0.011]}><Paint c="#1f9f9a" shine={0.5} /></Ball><Ball at={[0, l * 0.865, 0.031]} r={[0.032, 0.038, 0.01]}><Paint c="#20308f" shine={0.5} /></Ball>
          </group>); })}</Part>}

        {p.wings === "bat" && two((d) => <Beat side={d} at={[d * 0.12, tall + 0.16, 0]} speed={3.4} wide={0.38} live><group scale={[d * 1.05, 1, 1.05]} rotation={[0.55, 0, 0]}><mesh geometry={membrane()} castShadow><meshStandardMaterial color={p.accent} side={DoubleSide} roughness={0.7} emissive={p.accent} emissiveIntensity={0.12} /></mesh>{[[0.72, 0.5], [1.05, 0.05], [0.72, -0.16]].map(([x, y]) => <Limb key={x + y} from={[0, 0, 0]} to={[x, 0.01, -y]} r={0.022} r2={0.01}><meshStandardMaterial color={p.main} roughness={0.8} /></Limb>)}</group></Beat>)}
        {p.wings === "feather" && two((d) => <Beat side={d} at={[d * wide * 0.9, tall + 0.08, 0]} speed={3} wide={0.16}><group rotation={[0, 0, d * -1.15]}><Ball at={[d * 0.16, 0, -0.03]} r={[0.2, 0.035, 0.13]}>{skin}</Ball><Ball at={[d * 0.24, 0, -0.08]} r={[0.17, 0.025, 0.09]}>{trim}</Ball></group></Beat>)}

        <Part at={head} turn={[-0.2, 0, 0]} shake={0.03}>
          <Ball at={[0, 0.04, 0]} r={p.head === "long" ? [0.15, 0.145, 0.17] : [0.17, 0.17, 0.165]}>{skin}</Ball>
          {p.head === "long" && <><Ball at={[0, 0.02, 0.17]} r={[0.105, 0.08, 0.16]}>{skin}</Ball>{two((d) => <Ball at={[d * 0.045, 0.06, 0.305]} r={0.015}><Clay c="#1c1412" /></Ball>)}</>}
          {p.head === "beak" && <Cone at={[0, 0.045, 0.21]} r={0.055} h={0.17} turn={[Math.PI / 2, 0, 0]}><Paint c={p.accent} shine={0.2} /></Cone>}
          <Part at={[0, -0.035, p.head === "round" ? 0.08 : 0.09]} turn={[0.6, 0, 0]} lift={[0, -0.02, 0]}>{bird ? <Cone at={[0, 0.015, 0.1]} r={0.04} h={0.12} turn={[Math.PI / 2, 0, 0]}><Paint c={p.accent} shine={0.2} /></Cone> : <><Ball at={[0, -0.01, 0.07]} r={[0.085, 0.034, p.head === "long" ? 0.15 : 0.09]}>{soft}</Ball><Ball at={[0, 0.012, 0.075]} r={[0.055, 0.014, 0.1]}><Clay c="#a8423e" /></Ball></>}</Part>
          {two((d) => <><Ball at={[d * 0.088, 0.105, 0.105]} r={0.042}><Clay c="#fbf6ea" /></Ball><Ball at={[d * 0.095, 0.108, 0.135]} r={0.026}><meshPhysicalMaterial color="#120b07" roughness={0.06} clearcoat={1} /></Ball><Ball at={[d * 0.102, 0.12, 0.158]} r={0.007}><Lit c="#ffffff" power={1.2} /></Ball></>)}
          {p.top === "ears" && two((d) => <Ball at={[d * 0.11, 0.21, -0.02]} r={[0.045, 0.085, 0.03]}>{skin}</Ball>)}
          {p.top === "horns" && two((d) => <><Limb from={[d * 0.07, 0.16, -0.03]} to={[d * 0.12, 0.29, -0.09]} r={0.03} r2={0.02}><Clay c="#efe2c4" /></Limb><Limb from={[d * 0.12, 0.29, -0.09]} to={[d * 0.13, 0.38, -0.05]} r={0.02} r2={0.006}><Clay c="#efe2c4" /></Limb></>)}
          {p.top === "crest" && [-0.35, 0, 0.35].map((a) => <group key={a} position={[0, 0.18, -0.02]} rotation={[0, 0, a]}><Rod at={[0, 0.07, 0]} r={0.008} l={0.16} sides={8}>{trim}</Rod><Ball at={[0, 0.16, 0]} r={[0.03, 0.036, 0.016]}>{trim}</Ball></group>)}
          {p.top === "mane" && <>{two((d) => <Ball at={[d * 0.08, 0.2, -0.02]} r={[0.03, 0.07, 0.025]}>{skin}</Ball>)}{Array.from({ length: 6 }, (_, i) => <Ball key={i} at={[0, 0.17 - i * 0.075, -0.09 - i * 0.03]} r={[0.045, 0.075, 0.06]}>{trim}</Ball>)}</>}
          {p.fire && <Vapour at={[0, -0.02, 0.33]} dir={[0, -0.12, 1]} idle={0.05} size={0.42} color="#ff8a3a" />}
        </Part>
      </Part>
    </group>
  );
}

const Tyre = ({ at, r = 0.17, hub = "#cfd4da" }: { at: V3; r?: number; hub?: string }) => <group position={at} rotation={[0, 0, Math.PI / 2]}><mesh castShadow rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[r * 0.74, r * 0.27, 14, 34]} /><Clay c="#1d1c1f" /></mesh><Rod at={[0, 0, 0]} r={r * 0.6} l={0.07}><Paint c={hub} shine={0.8} /></Rod><Rod at={[0, 0, 0]} r={r * 0.2} l={0.1}><Brass /></Rod></group>;
const Glass = () => <Stuff of="paint" tile={1} color="#16242e" metalness={0.75} clearcoat={1} clearcoatRoughness={0.05} />;
const Lamp = ({ at, c = "#ffe9b0" }: { at: V3; c?: string }) => <Ball at={at} r={[0.055, 0.055, 0.03]}><Lit c={c} power={2.4} /></Ball>;
function Vehicle({ p }: { p: Of<"vehicle"> }) {
  const body = <Stuff of="paint" tile={1} color={p.main} clearcoat={0.7} clearcoatRoughness={0.2} metalness={0.2} />, trim = <Stuff of="paint" tile={1} color={p.accent} clearcoat={0.5} metalness={0.15} />;
  if (p.body === "bike") return (
    <Part shake={0.02}>
      <Tyre at={[0, 0.2, 0.42]} r={0.2} /><Tyre at={[0, 0.2, -0.38]} r={0.2} />
      <Limb from={[0, 0.2, 0.42]} to={[0, 0.78, 0.24]} r={0.032}>{body}</Limb><Box at={[0, 0.3, 0.02]} size={[0.26, 0.07, 0.46]} r={0.03}>{body}</Box><Ball at={[0, 0.5, 0.31]} r={[0.17, 0.25, 0.06]}>{body}</Ball><Ball at={[0, 0.42, -0.3]} r={[0.17, 0.17, 0.31]}>{body}</Ball>
      <Box at={[0, 0.6, -0.24]} size={[0.2, 0.08, 0.48]} r={0.035}><Clay c="#3a2620" /></Box><Rod at={[0, 0.8, 0.24]} r={0.018} l={0.5} turn={[0, 0, Math.PI / 2]}><Steel /></Rod>{two((d) => <><Rod at={[d * 0.25, 0.8, 0.24]} r={0.03} l={0.11} turn={[0, 0, Math.PI / 2]}><Clay c="#1c1a1a" /></Rod><Limb from={[d * 0.14, 0.8, 0.24]} to={[d * 0.2, 0.95, 0.24]} r={0.007}><Steel /></Limb><Ball at={[d * 0.2, 0.98, 0.24]} r={[0.05, 0.04, 0.012]}><Glass /></Ball></>)}<Lamp at={[0, 0.72, 0.31]} /><Box at={[0, 0.5, 0.375]} size={[0.13, 0.08, 0.02]}>{trim}</Box>
    </Part>
  );
  const bus = p.body === "bus", truck = p.body === "truck", l = bus ? 1.75 : truck ? 1.75 : 1.4, h = bus ? 0.8 : truck ? 0.32 : 0.27, w = 0.66;
  return (
    <group scale={bus || truck ? 0.95 : 1.05}>
      {two((d) => [l * 0.31, -l * 0.31].map((z) => <Tyre key={z} at={[d * w * 0.48, 0.17, z]} />))}
      <Part shake={0.018} lift={[0, 0.03, 0]}>
        <Box at={[0, 0.2 + h / 2, 0]} size={[w, h, l]} r={bus ? 0.1 : 0.09}>{body}</Box>
        <Box at={[0, 0.24, 0]} size={[w + 0.025, 0.05, l + 0.03]} r={0.02}>{trim}</Box>
        {p.body === "car" && <><Ball at={[0, 0.5, -0.07]} r={[0.29, 0.27, 0.46]}><Glass /></Ball><Ball at={[0, 0.585, -0.07]} r={[0.265, 0.195, 0.36]}>{body}</Ball>{two((d) => <Box at={[d * 0.255, 0.56, -0.05]} size={[0.035, 0.24, 0.05]} r={0.012}>{body}</Box>)}</>}
        {bus && <>{two((d) => [-0.6, -0.3, 0, 0.3, 0.6].map((z) => <Box key={z} at={[d * (w / 2 + 0.002), 0.74, z]} size={[0.02, 0.24, 0.23]} r={0.008}><Glass /></Box>))}<Box at={[0, 0.72, l / 2]} size={[0.54, 0.32, 0.02]} r={0.008}><Glass /></Box><Box at={[0, 0.94, l / 2 + 0.005]} size={[0.4, 0.09, 0.03]}><Lit c="#ffb84a" power={1.2} /></Box><Box at={[0, 0.5, 0]} size={[w + 0.012, 0.07, l + 0.012]} r={0.02}>{trim}</Box></>}
        {truck && <><Box at={[0, 0.72, 0.58]} size={[w, 0.52, 0.5]} r={0.07}>{body}</Box><Box at={[0, 0.8, 0.835]} size={[0.54, 0.24, 0.02]} r={0.008}><Glass /></Box>{two((d) => <Box at={[d * (w / 2 + 0.002), 0.8, 0.6]} size={[0.02, 0.22, 0.26]} r={0.008}><Glass /></Box>)}<Box at={[0, 0.8, -0.3]} size={[w + 0.06, 0.58, 1.14]} r={0.02}><Wood color={p.accent} /></Box>{[-0.8, -0.3, 0.2].map((z) => <Box key={z} at={[0, 0.8, z]} size={[w + 0.09, 0.6, 0.05]}>{body}</Box>)}<Box at={[0, 1.03, 0.62]} size={[w + 0.05, 0.08, 0.5]} r={0.03}>{trim}</Box></>}
        {two((d) => <><Lamp at={[d * 0.22, 0.38, l / 2 + 0.005]} /><Lamp at={[d * 0.24, 0.38, -l / 2 - 0.005]} c="#ff3b28" /></>)}
        <Part at={[0, 0.34, l / 2 + 0.01]} grow={0.5}><Box size={[0.24, 0.09, 0.02]} r={0.008}><Iron /></Box></Part>
        <Box at={[0, 0.22, l / 2 + 0.03]} size={[w * 0.92, 0.06, 0.05]} r={0.02}><Steel /></Box>
      </Part>
    </group>
  );
}

const ONION: [number, number][] = [[0.8, 0], [0.86, 0.06], [1.06, 0.36], [1.05, 0.62], [0.82, 0.98], [0.42, 1.26], [0.12, 1.46], [0.03, 1.62], [0, 1.64]];
function Building({ p }: { p: Of<"building"> }) {
  const wall = <Stuff of="paint" tile={0.5} color={p.main} bump={0.5} map={null} roughness={0.75} />, roof = <Paint c={p.accent} shine={0.3} />, h = 0.42 * p.floors + 0.18, w = p.floors > 2 ? 0.7 : 0.95;
  const top = p.floors > 2 ? 1 : 1.05;
  const Tip = ({ at, r }: { at: V3; r: number }) => (p.roof === "dome" ? <group position={at} scale={r}><Turned profile={ONION}>{wall}</Turned><Rod at={[0, 1.75, 0]} r={0.035} l={0.42} sides={10}><Brass /></Rod></group> : p.roof === "point" ? <Cone at={[at[0], at[1] + r * 1.1, at[2]]} r={r * 1.3} h={r * 2.2}>{roof}</Cone> : null);
  return (
    <group scale={top}>
      <Box at={[0, 0.05, 0]} size={[p.towers ? 1.9 : w + 0.25, 0.1, p.towers ? 1.3 : 0.95]} r={0.015}>{wall}</Box>
      <Part grow={0.02} shake={0.006}>
        <Box at={[0, 0.1 + h / 2, 0]} size={[w, h, 0.72]} r={0.02}>{wall}</Box>
        {Array.from({ length: p.floors }, (_, f) => [-0.32, 0, 0.32].map((x) => { const door = f === 0 && x === 0, y = 0.36 + f * 0.42; return <group key={`${f}${x}`} position={[x * w, door ? 0.32 : y, 0.365]} scale={door ? 1.5 : 0.85}><Box at={[0, 0, 0]} size={[0.15, 0.2, 0.02]} r={0.004}><Lit c={door ? "#3a2412" : "#ffc87a"} power={door ? 0.4 : 1.1} /></Box><mesh position={[0, 0.1, 0]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.075, 0.075, 0.02, 24]} /><Lit c={door ? "#3a2412" : "#ffc87a"} power={door ? 0.4 : 1.1} /></mesh></group>; }))}
        <Box at={[0, 0.1 + h, 0]} size={[w + 0.06, 0.06, 0.78]} r={0.015}>{roof}</Box>
        {p.roof === "dome" ? <><Rod at={[0, h + 0.18, 0]} r={0.27} l={0.12} sides={40}>{wall}</Rod><Tip at={[0, h + 0.23, 0]} r={0.31} />{two((d) => <Tip at={[d * w * 0.36, h + 0.13, 0.12]} r={0.11} />)}</>
          : p.roof === "point" ? <mesh castShadow position={[0, h + 0.34, 0]} rotation={[0, Math.PI / 4, 0]} scale={[w * 0.8, 1, 0.64]}><coneGeometry args={[1, 0.48, 4]} />{roof}</mesh> : <Box at={[0.12, h + 0.2, 0]} size={[0.2, 0.18, 0.2]}>{wall}</Box>}
      </Part>
      {([[0.82, 0.5], [-0.82, 0.5], [0.82, -0.5], [-0.82, -0.5]] as const).slice(0, p.towers).map(([x, z]) => <group key={`${x}${z}`} position={[x, 0.1, z]}><Rod at={[0, h * 0.62, 0]} r={0.085} r2={0.065} l={h * 1.24} sides={24}>{wall}</Rod>{[0.45, 0.85, 1.24].map((k) => <Rod key={k} at={[0, h * k, 0]} r={0.1} l={0.035} sides={24}>{roof}</Rod>)}<Tip at={[0, h * 1.26, 0]} r={0.085} /></group>)}
    </group>
  );
}

const cards = new Map<string, ReturnType<typeof draw>>();
/** Painted on plywood and sawn out, like the flats of a toy theatre: a pale sawn edge, a dark back, and a stick to hold it. */
function Cutout({ emoji }: { emoji: string }) {
  const map = useMemo(() => {
    let t = cards.get(emoji);
    if (!t) cards.set(emoji, (t = draw(384, 384, (c) => {
      c.font = "270px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      // The sawn edge is the same outline, drawn a little larger all the way round.
      c.save(); c.shadowColor = "#e8cf9c"; c.shadowBlur = 0;
      for (let i = 0; i < 24; i += 1) { const a = (i / 24) * Math.PI * 2; c.shadowOffsetX = 1000 + Math.cos(a) * 11; c.shadowOffsetY = Math.sin(a) * 11; c.fillText(emoji, 192 - 1000, 204); }
      c.restore();
      c.fillText(emoji, 192, 204);
    })));
    return t;
  }, [emoji]);
  return (
    <group>
      <Rod at={[0, 0.3, -0.03]} r={0.022} l={0.6} sides={12}><Wood color="#8a6238" /></Rod><Rod at={[0, 0.02, 0]} r={0.24} l={0.04}><Wood color="#7a5233" /></Rod>
      <Part at={[0, 0.98, 0]} shake={0.09} lift={[0, 0.08, 0]} grow={0.06}>
        <group userData={LIVE}>{Array.from({ length: 6 }, (_, i) => <mesh key={i} castShadow={i === 0} position={[0, 0, i * -0.009]}><planeGeometry args={[1.25, 1.25]} /><meshStandardMaterial map={map} alphaTest={0.5} side={DoubleSide} color={i ? "#c79a62" : "#ffffff"} roughness={0.8} emissive="#ffffff" emissiveMap={map} emissiveIntensity={i ? 0 : 0.18} /></mesh>)}</group>
      </Part>
    </group>
  );
}

export const Planned = ({ plan }: { plan: ScenePlan }): React.ReactNode => (plan.type === "creature" ? <Creature p={plan} /> : plan.type === "vehicle" ? <Vehicle p={plan} /> : plan.type === "building" ? <Building p={plan} /> : <Cutout emoji={plan.emoji} />);
