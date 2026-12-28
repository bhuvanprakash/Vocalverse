"use client";

import React, { createContext, useContext, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { AdditiveBlending, DoubleSide, Shape, Vector2, type Group, type Mesh, type MeshStandardMaterial, type Sprite } from "three";
import { vocalEngine } from "@/lib/audio/engine";
import { lookOf, type Look } from "@/lib/project/looks";
import type { Performer } from "@/lib/project/schema";
import { Face, Headgear, HIDES } from "./headgear";
import { Ball, Clay, Fabric, Lit, Paint, Wood } from "./parts";
import { Box, Brass, ChaiStall, cottonGeometry, Iron, JOINT, LampPost, LIVE, Locomotive, Merged, Rod, StationBell, StationClock, Steel, Stuff, Trunk, Turned, type V3 } from "./props";
import { Thing } from "./scenery";
import { Autorickshaw } from "./sets";
import { Fire } from "./small";
import { Balloon, Butterfly, Kite } from "./flyers";
import { Bird, Loudspeaker, Newspaper } from "./speakers";
import { puff } from "./textures";

/*
 * Until the cast is revealed, everybody in the studio is the thing itself: a cooker that talks through its whistle, a fridge
 * that talks through its door. Models stand on y = 0 and face +z. Whatever moves, moves with the real sound of that voice.
 */

const FRONT: V3 = [Math.PI / 2, 0, 0], SIDE: V3 = [0, 0, Math.PI / 2];
const two = (f: (d: number) => React.ReactNode) => [-1, 1].map((d) => <React.Fragment key={d}>{f(d)}</React.Fragment>);

export const Voice = createContext<{ id: string; loud: () => number; still: boolean }>({ id: "", loud: () => 0, still: true });

/** A part that answers the voice: at full volume it has turned by `turn`, moved by `lift` and grown by `grow`. */
export function Part({ at = [0, 0, 0], turn = [0, 0, 0], rest = [0, 0, 0], lift = [0, 0, 0], shake = 0, grow = 0, children }: { at?: V3; turn?: V3; rest?: V3; lift?: V3; shake?: number; grow?: number; children: React.ReactNode }) {
  const g = useRef<Group>(null), v = useRef(0), { loud, still } = useContext(Voice);
  useFrame(({ clock }) => {
    if (!g.current) return;
    v.current += (loud() - v.current) * 0.42;
    const k = v.current, s = still ? 0 : Math.sin(clock.elapsedTime * 38) * k * shake;
    g.current.rotation.set(rest[0] + turn[0] * k + s * 0.6, rest[1] + turn[1] * k, rest[2] + turn[2] * k + s);
    g.current.position.set(at[0] + lift[0] * k, at[1] + lift[1] * k, at[2] + lift[2] * k);
    g.current.scale.setScalar(1 + grow * k);
  });
  return <group ref={g} userData={JOINT}>{children}</group>;
}
/** Something that turns all the time, faster while it talks. */
function Spin({ at, axis, idle, fast, children }: { at: V3; axis: "x" | "y" | "z"; idle: number; fast: number; children: React.ReactNode }) {
  const g = useRef<Group>(null), { loud, still } = useContext(Voice);
  useFrame((_, dt) => { if (g.current && !still) g.current.rotation[axis] += Math.min(dt, 0.1) * (idle + loud() * fast); });
  return <group ref={g} userData={JOINT} position={at}>{children}</group>;
}
/** What each voice lights up around it. One lamp serves them all, because a real lamp each would cost every surface on stage. */
export const GLOWS: Record<string, { color: string; power: number }> = {};
/** Parts that shine with the voice, and the colour they throw on the stage. */
function Glow({ color, rest = 0.3, power = 3, children }: { color: string; rest?: number; power?: number; children?: React.ReactNode }) {
  const g = useRef<Group>(null), v = useRef(rest), { id, loud } = useContext(Voice);
  useEffect(() => { GLOWS[id] = { color, power }; return () => { delete GLOWS[id]; }; }, [id, color, power]);
  useFrame(() => {
    v.current += (rest + loud() * power - v.current) * 0.35;
    g.current?.traverse((o) => { const m = (o as Mesh).material as MeshStandardMaterial | undefined; if (m?.emissive) m.emissiveIntensity = 0.5 + v.current; });
  });
  return <group ref={g} userData={LIVE}>{children}</group>;
}
/** A voice drawn as bars of light, for things with a screen or a dial. */
function Bars({ at, size, color, n = 9 }: { at: V3; size: [number, number]; color: string; n?: number }) {
  const g = useRef<Group>(null), { loud, still } = useContext(Voice);
  useFrame(({ clock }) => g.current?.children.forEach((b, i) => {
    const mid = 1 - Math.abs(i - (n - 1) / 2) / n, t = clock.elapsedTime;
    const want = 0.07 + loud() * mid * (still ? 1 : 0.55 + 0.45 * Math.sin(t * (13 + (i % 4) * 5) + i * 1.9));
    b.scale.y += (Math.min(1, want) - b.scale.y) * 0.5;
  }));
  return <group ref={g} position={at} userData={LIVE}>{Array.from({ length: n }, (_, i) => <mesh key={i} position={[((i + 0.5) / n - 0.5) * size[0], 0, 0]}><planeGeometry args={[(size[0] / n) * 0.6, size[1]]} /><meshBasicMaterial color={color} toneMapped={false} /></mesh>)}</group>;
}
/** Steam that comes out when it speaks. `idle` is what escapes in between. */
export function Vapour({ at, dir = [0, 1, 0], idle = 0.12, size = 0.36, color = "#f2ece4" }: { at: V3; dir?: V3; idle?: number; size?: number; color?: string }) {
  const puffs = useRef<(Sprite | null)[]>([]), { loud, still } = useContext(Voice), push = useRef(0);
  useFrame(({ clock }) => {
    push.current += (loud() - push.current) * 0.15;
    puffs.current.forEach((s, i) => {
      if (!s) return;
      const c = ((still ? 0 : clock.elapsedTime * 0.75) + i / 9) % 1, far = c * (0.45 + push.current * 0.7);
      s.position.set(at[0] + dir[0] * far + Math.sin(i * 7 + c * 4) * 0.04 * c, at[1] + dir[1] * far + c * c * 0.12, at[2] + dir[2] * far);
      s.scale.setScalar(size * (0.25 + c * (0.8 + push.current)));
      s.material.rotation = i * 1.9 + c;
      s.material.opacity = Math.min(1, c * 8) * (1 - c) ** 1.5 * (idle + push.current * 0.75);
    });
  });
  return <group userData={LIVE}>{Array.from({ length: 9 }, (_, i) => <sprite key={i} ref={(el) => { puffs.current[i] = el; }}><spriteMaterial map={puff()} color={color} transparent opacity={0} depthWrite={false} /></sprite>)}</group>;
}

/* ---------- what small things stand on ---------- */

/** A sail filled by the wind, cut as one piece of cloth. */
const SAIL = new Shape([[0, 0], [0.42, 0.02], [0.3, 0.3], [0.13, 0.56], [0, 0.72]].map(([x, y]) => new Vector2(x, y)));
const LEG: [number, number][] = [[0.014, 0], [0.024, 0.05], [0.018, 0.12], [0.028, 0.2], [0.02, 0.27], [0.026, 0.36], [0.026, 0.42]];
/** Already standing on something in the set, so it needs no stand of its own. */
const Perched = createContext(false);
function Stool({ children, scale = 1 }: { children: React.ReactNode; scale?: number }) {
  if (useContext(Perched)) return <group scale={scale}>{children}</group>;
  return (
    <group>
      {[0, 1, 2, 3].map((i) => <group key={i} rotation={[0, Math.PI / 4 + (i * Math.PI) / 2, 0]}><Turned at={[0.25, 0, 0]} turn={[0, 0, 0.13]} profile={LEG}><Wood color="#7a5233" /></Turned></group>)}
      {[0, 1].map((i) => <Rod key={i} at={[0, 0.16 + i * 0.03, 0]} r={0.011} l={0.42} turn={[0, Math.PI / 4 + (i * Math.PI) / 2, Math.PI / 2]} sides={10}><Wood color="#6b472c" /></Rod>)}
      <Rod at={[0, 0.435, 0]} r={0.29} l={0.04} sides={44}><Wood color="#9a6c44" tile={1.6} /></Rod>
      <mesh position={[0, 0.435, 0]} rotation={FRONT}><torusGeometry args={[0.288, 0.012, 10, 48]} /><Brass /></mesh>
      <group position={[0, 0.457, 0]} scale={scale}>{children}</group>
    </group>
  );
}
/** A gas ring on a tin box, lit. */
function Burner({ children }: { children: React.ReactNode }) {
  if (useContext(Perched)) return <group><Rod at={[0, 0.012, 0]} r={0.3} l={0.024} sides={40}><Iron /></Rod><group position={[0, 0.026, 0]}>{children}</group></group>;
  return (
    <group>
      <Box at={[0, 0.2, 0]} size={[0.74, 0.36, 0.58]} r={0.03}><Paint c="#8f3a2f" /></Box>
      <Box at={[0, 0.39, 0]} size={[0.78, 0.03, 0.62]}><Steel /></Box>
      {two((d) => <Rod at={[d * 0.2, 0.22, 0.3]} r={0.045} l={0.04} turn={FRONT}><Iron /></Rod>)}
      <Rod at={[0, 0.42, 0]} r={0.13} l={0.03}><Iron /></Rod>
      {[0, 1, 2, 3].map((i) => <group key={i} rotation={[0, (i * Math.PI) / 2, 0]}><Box at={[0.17, 0.45, 0]} size={[0.16, 0.025, 0.02]}><Iron /></Box></group>)}
      <Glow color="#5a8cff" rest={0.35} power={1.2}>
        {Array.from({ length: 16 }, (_, i) => <mesh key={i} position={[Math.cos(i * 0.3927) * 0.135, 0.445, Math.sin(i * 0.3927) * 0.135]}><coneGeometry args={[0.011, 0.045, 8]} /><meshStandardMaterial color="#020614" emissive="#4a86ff" transparent opacity={0.85} blending={AdditiveBlending} depthWrite={false} /></mesh>)}
      </Glow>
      <group position={[0, 0.465, 0]}>{children}</group>
    </group>
  );
}

/* ---------- things ---------- */

const POT: [number, number][] = [[0, 0], [0.24, 0], [0.275, 0.03], [0.28, 0.27], [0.292, 0.285], [0.292, 0.305], [0.27, 0.31]];
const LID: [number, number][] = [[0.285, 0], [0.28, 0.02], [0.23, 0.05], [0.11, 0.08], [0, 0.085]];
const Cooker = () => (
  <Burner>
    <Turned profile={POT}><Steel /></Turned>
    <Box at={[0.42, 0.25, 0]} size={[0.32, 0.05, 0.06]} r={0.02}><Paint c="#17171a" /></Box><Box at={[-0.33, 0.25, 0]} size={[0.12, 0.05, 0.07]} r={0.02}><Paint c="#17171a" /></Box>
    <Part at={[0, 0.305, 0]} lift={[0, 0.045, 0]} shake={0.05}>
      <Turned profile={LID}><Steel /></Turned>
      <Box at={[0.16, 0.085, 0]} size={[0.62, 0.032, 0.055]} r={0.014}><Paint c="#17171a" /></Box>
      <Ball at={[-0.13, 0.075, 0.07]} r={0.026}><Paint c="#a02a30" /></Ball>
      <Rod at={[0, 0.14, 0]} r={0.018} l={0.09}><Steel /></Rod>
      <Part at={[0, 0.18, 0]} lift={[0, 0.11, 0]} shake={0.3}><Rod at={[0, 0.045, 0]} r={0.045} l={0.09} sides={24}><Brass /></Rod><Rod at={[0, 0.1, 0]} r={0.028} l={0.03}><Brass /></Rod></Part>
    </Part>
    <Vapour at={[0, 0.58, 0]} idle={0.08} size={0.5} />
  </Burner>
);
const KETTLE: [number, number][] = [[0, 0], [0.19, 0], [0.25, 0.09], [0.225, 0.21], [0.13, 0.29], [0.11, 0.295]];
const KETTLE_LID: [number, number][] = [[0.125, 0], [0.12, 0.015], [0.07, 0.04], [0.02, 0.05], [0.028, 0.08], [0, 0.095]];
const Kettle = () => (
  <Burner>
    <Part shake={0.05}>
      <Turned profile={KETTLE}><Brass /></Turned>
      <Rod at={[0.28, 0.18, 0]} r={0.045} r2={0.022} l={0.27} turn={[0, 0, -0.75]}><Brass /></Rod>
      <mesh castShadow position={[0, 0.27, 0]}><torusGeometry args={[0.2, 0.014, 10, 32, Math.PI]} /><Iron /></mesh>
      <Part at={[0, 0.29, 0]} lift={[0, 0.09, 0]} turn={[0, 0, -0.5]} shake={0.12}><Turned profile={KETTLE_LID}><Brass /></Turned></Part>
    </Part>
    <Vapour at={[0.38, 0.3, 0]} dir={[0.5, 0.8, 0]} />
  </Burner>
);
const Pan = () => (
  <Burner>
    <Rod at={[0, 0.03, 0]} r={0.33} r2={0.37} l={0.05} sides={44}><Iron /></Rod><Rod at={[0.58, 0.07, 0]} r={0.024} l={0.46} turn={[0, 0, Math.PI / 2 - 0.14]}><Wood color="#5b3a24" /></Rod>
    <Part at={[-0.02, 0.06, 0]} lift={[0, 0.16, 0]} turn={[0.5, 0, 0.25]} shake={0.1}><Ball at={[0, 0.012, 0]} r={[0.25, 0.028, 0.25]}><Clay c="#e8c48c" /></Ball>{[[-0.1, 0.06], [0.08, -0.05], [0.03, 0.12]].map(([x, z]) => <Ball key={x} at={[x, 0.03, z]} r={[0.05, 0.012, 0.04]}><Clay c="#a8733c" /></Ball>)}</Part>
    <Vapour at={[0, 0.12, 0]} size={0.4} />
  </Burner>
);
const Fridge = () => (
  <group>
    <Box at={[0, 0.76, -0.24]} size={[0.8, 1.4, 0.05]}><Paint c="#6fa39d" /></Box>{two((d) => <Box at={[d * 0.385, 0.76, 0]} size={[0.05, 1.4, 0.52]}><Paint c="#7fb3ad" /></Box>)}
    {[0.07, 1.45].map((y) => <Box key={y} at={[0, y, 0]} size={[0.82, 0.07, 0.54]} r={0.03}><Paint c="#7fb3ad" /></Box>)}
    <Box at={[0, 0.76, -0.2]} size={[0.74, 1.32, 0.02]}><Paint c="#eef4f2" shine={0.1} /></Box>
    {[0.42, 0.78, 1.12].map((y) => <Box key={y} at={[0, y, 0]} size={[0.72, 0.015, 0.42]}><Steel /></Box>)}
    {([[-0.2, 0.52, "#c9432f"], [0.02, 0.5, "#e8c04a"], [0.2, 0.53, "#5f8f3f"], [-0.12, 0.88, "#f0e8d8"], [0.17, 0.86, "#b5652f"]] as const).map(([x, y, c]) => <Rod key={x} at={[x, y, 0.03]} r={0.07} l={0.17}><Clay c={c} /></Rod>)}
    <Glow color="#dff2ff" rest={0} power={6}><Ball at={[0, 1.36, 0]} r={0.035}><Lit c="#eaf6ff" /></Ball></Glow>
    <Part at={[-0.4, 0.05, 0.27]} turn={[0, -1.15, 0]}>
      <Box at={[0.4, 0.45, 0.04]} size={[0.8, 0.9, 0.08]} r={0.035}><Paint c="#86bcb5" /></Box><Box at={[0.4, 1.17, 0.04]} size={[0.8, 0.5, 0.08]} r={0.035}><Paint c="#86bcb5" /></Box>
      {[[0.72, 0.62, 0.34], [0.72, 1.1, 0.2]].map(([x, y, l]) => <Rod key={y} at={[x, y, 0.115]} r={0.016} l={l}><Steel /></Rod>)}
      {([[0.25, 1.22, "#e6d36a", 0.1], [0.42, 0.68, "#f2ece0", -0.08], [0.24, 0.6, "#e88a78", 0.14]] as const).map(([x, y, c, a]) => <Box key={y} at={[x, y, 0.083]} size={[0.13, 0.15, 0.006]} turn={[0, 0, a]}><Fabric c={c} /></Box>)}
    </Part>
  </group>
);
const Tv = () => (
  <Stool>
    <Box at={[0, 0.27, 0]} size={[0.74, 0.52, 0.36]} r={0.05}><Wood color="#8b5f3e" /></Box><Box at={[-0.08, 0.28, 0.17]} size={[0.5, 0.4, 0.04]} r={0.018}><Paint c="#1a1c20" /></Box>
    <Glow color="#8fd4e8" rest={0.5} power={2.5}><mesh position={[-0.08, 0.28, 0.192]}><planeGeometry args={[0.44, 0.34]} /><meshStandardMaterial color="#05100f" emissive="#16434f" /></mesh></Glow>
    <Bars at={[-0.08, 0.28, 0.198]} size={[0.36, 0.28]} color="#bff3ff" />
    {[0.38, 0.27].map((y) => <Rod key={y} at={[0.265, y, 0.19]} r={0.03} l={0.03} turn={FRONT}><Brass /></Rod>)}{[0.16, 0.13, 0.1].map((y) => <Box key={y} at={[0.265, y, 0.185]} size={[0.1, 0.01, 0.01]}><Iron /></Box>)}
    <Part at={[0, 0.53, 0]} shake={0.14}>{two((d) => <Rod at={[d * 0.11, 0.17, 0]} r={0.006} l={0.38} turn={[0, 0, d * -0.55]} sides={8}><Steel /></Rod>)}</Part>
  </Stool>
);
const Computer = () => (
  <Stool>
    <Box at={[0, 0.03, 0.02]} size={[0.6, 0.03, 0.4]}><Paint c="#5b616c" /></Box>{[0, 1, 2, 3].map((r) => Array.from({ length: 10 }, (_, k) => <Box key={`${r}${k}`} at={[-0.225 + k * 0.05, 0.05, 0.04 + r * 0.042]} size={[0.038, 0.014, 0.03]}><Paint c="#22252c" /></Box>))}
    <Part at={[0, 0.045, -0.16]} rest={[-0.24, 0, 0]} turn={[0.34, 0, 0]}><Box at={[0, 0.21, 0]} size={[0.6, 0.4, 0.028]}><Paint c="#22252c" /></Box><mesh position={[0, 0.21, 0.016]} userData={LIVE}><planeGeometry args={[0.54, 0.34]} /><Lit c="#0f5a48" power={0.8} /></mesh><Bars at={[0, 0.21, 0.02]} size={[0.44, 0.26]} color="#9dffdc" n={13} /></Part>
    <Glow color="#4fe0b4" rest={0.4} power={2} />
  </Stool>
);
const Phone = () => (
  <Stool scale={1.15}>
    <Turned profile={[[0, 0], [0.25, 0], [0.24, 0.05], [0.16, 0.14], [0.1, 0.17], [0, 0.18]]}><Paint c="#8f1f2c" /></Turned>
    <group position={[0, 0.105, 0.155]} rotation={[0.92, 0, 0]}><Rod r={0.095} l={0.02} sides={36}><Brass /></Rod>{Array.from({ length: 10 }, (_, i) => <Rod key={i} at={[Math.cos(i * 0.55) * 0.068, 0.008, Math.sin(i * 0.55) * 0.068]} r={0.013} l={0.012} sides={12}><Iron /></Rod>)}</group>
    {two((d) => <Rod at={[d * 0.08, 0.2, 0]} r={0.012} l={0.07}><Brass /></Rod>)}
    <Part at={[0, 0.25, 0]} lift={[0, 0.16, 0.03]} turn={[0.3, 0, 0.35]} shake={0.2}><Rod r={0.026} l={0.36} turn={SIDE}><Paint c="#8f1f2c" /></Rod>{two((d) => <Rod at={[d * 0.19, -0.03, 0]} r={0.07} r2={0.045} l={0.075} sides={28}><Paint c="#7d1a26" /></Rod>)}</Part>
  </Stool>
);
const Fan = () => (
  <group>
    <Turned profile={[[0, 0], [0.28, 0], [0.27, 0.03], [0.08, 0.07], [0.03, 0.12], [0, 0.12]]}><Iron /></Turned><Rod at={[0, 0.52, 0]} r={0.022} l={0.86}><Steel /></Rod><Rod at={[0, 1.0, -0.06]} r={0.09} r2={0.07} l={0.2} turn={FRONT}><Paint c="#4f8f8a" /></Rod>
    <Spin at={[0, 1.0, 0.09]} axis="z" idle={1.4} fast={34}>{[0, 1, 2].map((i) => <group key={i} rotation={[0, 0, i * 2.094]}><Ball at={[0, 0.2, 0]} r={[0.095, 0.17, 0.012]}><Paint c="#d9e4dc" /></Ball></group>)}<Ball at={[0, 0, 0.015]} r={[0.055, 0.055, 0.03]}><Brass /></Ball></Spin>
    {[0.03, 0.16].map((z) => <group key={z} position={[0, 1.0, z]}>{[0.13, 0.24, 0.36, 0.4].map((r) => <mesh key={r}><torusGeometry args={[r, 0.005, 6, 48]} /><Steel /></mesh>)}{Array.from({ length: 8 }, (_, i) => <Rod key={i} r={0.004} l={0.8} turn={[0, 0, i * 0.3927]} sides={6}><Steel /></Rod>)}</group>)}
  </group>
);
const Lamp = () => (
  <group>
    <Turned profile={[[0, 0], [0.24, 0], [0.22, 0.03], [0.06, 0.08], [0.03, 0.16], [0.045, 0.2], [0.022, 0.26], [0.02, 0.95], [0.05, 0.97], [0, 1]]}><Brass /></Turned>
    <Glow color="#ffcf8a" rest={0.9} power={7}><Ball at={[0, 1.13, 0]} r={[0.1, 0.13, 0.1]}><Lit c="#ffc876" /></Ball></Glow>
    <Part at={[0, 1.3, 0]} lift={[0, 0.05, 0]} shake={0.06}><mesh castShadow><cylinderGeometry args={[0.16, 0.36, 0.3, 40, 1, true]} /><Fabric c="#d8a05a" two /></mesh>{[[0.15, 0.16], [-0.15, 0.36]].map(([y, r]) => <mesh key={y} position={[0, y, 0]} rotation={FRONT}><torusGeometry args={[r, 0.009, 8, 44]} /><Brass /></mesh>)}</Part>
  </group>
);
const StreetLight = () => <group scale={0.62}><LampPost at={[0, 0, 0]} power={0} /><group position={[0, 2.5, 0]}><Glow color="#ffcf8a" rest={0.9} power={7}><Ball at={[0, 0, 0]} r={0.075}><Lit c="#ffc876" /></Ball></Glow></group></group>;
/** The witness is given a chair. */
const Pillow = () => <group><Chair /><Part at={[0, 0.56, 0]} rest={[-0.16, 0, 0.05]} turn={[0.2, 0, 0.12]} shake={0.05} grow={0.1}>
  <Box at={[0, 0.24, 0]} size={[0.62, 0.44, 0.2]} r={0.095}><Fabric c="#e9e4d6" /></Box>{two((d) => <Box at={[d * 0.21, 0.24, 0]} size={[0.035, 0.442, 0.204]} r={0.017}><Fabric c="#5f86a0" /></Box>)}
</Part></group>;
const Door = () => (
  <group>
    {two((d) => <Box at={[d * 0.43, 0.75, 0]} size={[0.1, 1.5, 0.16]}><Wood color="#5b3a26" /></Box>)}<Box at={[0, 1.55, 0]} size={[1.02, 0.13, 0.18]}><Wood color="#5b3a26" /></Box><Box at={[0, 0.02, 0]} size={[1.02, 0.04, 0.24]}><Wood color="#4a2f1f" /></Box>
    <Glow color="#ffb765" rest={0.1} power={6}><mesh position={[0, 0.76, -0.05]}><planeGeometry args={[0.78, 1.46]} /><Lit c="#ff9c48" /></mesh></Glow>
    <Part at={[-0.38, 0.04, 0.03]} turn={[0, -1.1, 0]}>
      <Box at={[0.38, 0.72, 0]} size={[0.76, 1.44, 0.05]}><Wood color="#4f7f78" /></Box>{[0.36, 1.04].map((y) => two((d) => <Box key={y} at={[0.38 + d * 0.17, y, 0.03]} size={[0.26, 0.5, 0.02]}><Wood color="#679a92" /></Box>))}
      <mesh castShadow position={[0.68, 0.74, 0.06]}><torusGeometry args={[0.05, 0.011, 10, 28]} /><Brass /></mesh><Ball at={[0.68, 0.8, 0.045]} r={0.022}><Brass /></Ball>
    </Part>
  </group>
);
const Book = () => (
  <Stool scale={1.25}>
    <group position={[0, 0.16, 0.02]} rotation={[0.62, 0, 0]}>
      <Box at={[0, 0, -0.045]} size={[0.05, 0.4, 0.03]}><Fabric c="#6a2430" /></Box>
      {two((d) => <Part at={[d * 0.02, 0, -0.03]} rest={[0, d * -0.16, 0]} turn={[0, d * -0.95, 0]}><Box at={[d * 0.15, 0, -0.012]} size={[0.3, 0.42, 0.018]}><Fabric c="#7d2b38" /></Box><Box at={[d * 0.14, 0, 0.02]} size={[0.27, 0.38, 0.045]}><Clay c="#efe6d0" /></Box>{Array.from({ length: 9 }, (_, i) => <Box key={i} at={[d * 0.14 - (i % 3) * 0.008, 0.14 - i * 0.034, 0.0435]} size={[0.2 - (i % 3) * 0.016, 0.006, 0.002]}><Clay c="#6b6152" /></Box>)}</Part>)}
    </group>
    <Glow color="#ffe3b0" rest={0.1} power={2.4} />
  </Stool>
);
const Suitcase = () => (
  <group>
    <Trunk at={[0, 0.17, 0]} size={[0.92, 0.34, 0.56]} color="#7c2f28" />
    <Box at={[0, 0.5, 0]} size={[0.74, 0.28, 0.44]} r={0.04}><Stuff of="cloth" tile={2} color="#8a5a34" /></Box>
    <Glow color="#ffb060" rest={0} power={4}><Box at={[0, 0.645, 0]} size={[0.66, 0.012, 0.36]}><Lit c="#ff9a45" /></Box></Glow>
    <Part at={[0, 0.65, -0.22]} turn={[-0.72, 0, 0]}><Box at={[0, 0.07, 0.22]} size={[0.74, 0.14, 0.44]} r={0.04}><Stuff of="cloth" tile={2} color="#96643c" /></Box>{two((d) => <Box at={[d * 0.24, 0.07, 0.22]} size={[0.05, 0.15, 0.46]}><Wood color="#4a2c1c" /></Box>)}{two((d) => <Box at={[d * 0.24, 0.01, 0.45]} size={[0.07, 0.07, 0.02]}><Brass /></Box>)}<mesh castShadow position={[0, 0.02, 0.46]} rotation={[0.3, 0, 0]}><torusGeometry args={[0.08, 0.013, 10, 24, Math.PI]} /><Wood color="#4a2c1c" /></mesh></Part>
  </group>
);
const Chair = () => (
  <Part turn={[-0.2, 0, 0]} shake={0.05}>
    {two((d) => <><Turned at={[d * 0.24, 0, 0.22]} profile={LEG}><Wood color="#7a5233" /></Turned><Box at={[d * 0.24, 0.55, -0.22]} size={[0.045, 1.1, 0.045]}><Wood color="#7a5233" /></Box></>)}
    <Box at={[0, 0.45, 0]} size={[0.58, 0.05, 0.54]}><Wood color="#9a6c44" /></Box><Box at={[0, 0.5, 0.01]} size={[0.52, 0.07, 0.48]} r={0.03}><Fabric c="#a8433a" /></Box>
    {[0.72, 0.88, 1.04].map((y) => <Box key={y} at={[0, y, -0.22]} size={[0.46, 0.08, 0.028]} r={0.01}><Wood color="#9a6c44" /></Box>)}
  </Part>
);
const Umbrella = () => (
  <group>
    <Rod at={[0, 0.7, 0]} r={0.014} l={1.3}><Steel /></Rod><mesh castShadow position={[0.05, 0.06, 0]} rotation={[0, 0, Math.PI]}><torusGeometry args={[0.05, 0.016, 10, 24, Math.PI]} /><Wood color="#6b472c" /></mesh>
    <Part at={[0, 1.12, 0]} lift={[0, 0.05, 0]} grow={0.3} shake={0.05}>{Array.from({ length: 8 }, (_, i) => <mesh key={i} castShadow><coneGeometry args={[0.62, 0.32, 3, 1, true, (i * Math.PI) / 4, Math.PI / 4]} /><Fabric c={i % 2 ? "#e9d8b0" : "#b23a34"} two /></mesh>)}<Rod at={[0, 0.2, 0]} r={0.012} l={0.1}><Brass /></Rod></Part>
  </group>
);
const Drum = () => (
  <group>
    {two((d) => <Rod at={[d * 0.22, 0.22, 0]} r={0.022} l={0.62} turn={[0, 0, d * 0.5]}><Wood color="#6b472c" /></Rod>)}{two((d) => <Rod at={[0, 0.22, d * 0.16]} r={0.018} l={0.5} turn={[d * -0.4, 0, 0]}><Wood color="#6b472c" /></Rod>)}
    <group position={[0, 0.66, 0]}>
      <Rod r={0.27} r2={0.27} l={0.7} turn={SIDE} sides={44}><Wood color="#b0552f" /></Rod>{two((d) => <mesh position={[d * 0.33, 0, 0]} rotation={[0, Math.PI / 2, 0]}><torusGeometry args={[0.275, 0.022, 12, 44]} /><Brass /></mesh>)}
      {Array.from({ length: 14 }, (_, i) => <group key={i} rotation={[i * 0.4488, 0, 0]}><Rod at={[0, 0.274, 0]} r={0.006} l={0.68} turn={[0, i % 2 ? 0.16 : -0.16, Math.PI / 2]} sides={6}><Fabric c="#efe2c4" /></Rod></group>)}
      {two((d) => <Part at={[d * 0.35, 0, 0]} lift={[d * 0.035, 0, 0]} grow={0.03}><Rod r={0.255} l={0.012} turn={SIDE} sides={40}><Clay c="#efe2c6" /></Rod><Rod r={0.09} l={0.018} turn={SIDE} sides={30}><Clay c="#2a211c" /></Rod></Part>)}
      {two((d) => <Part at={[d * 0.62, 0.34, 0.06]} rest={[0, 0, d * 0.75]} turn={[0, 0, d * 0.5]} shake={0.35}><Rod at={[0, -0.16, 0]} r={0.013} l={0.36}><Wood color="#d2a870" /></Rod><Ball at={[0, -0.34, 0]} r={0.026}><Wood color="#d2a870" /></Ball></Part>)}
    </group>
  </group>
);
const Radio = () => (
  <Stool scale={1.1}>
    <Box at={[0, 0.24, 0]} size={[0.68, 0.46, 0.28]} r={0.06}><Wood color="#7a4a2c" tile={1.6} /></Box><Box at={[0, 0.24, 0.135]} size={[0.6, 0.38, 0.02]} r={0.01}><Fabric c="#cbb68c" /></Box>
    {Array.from({ length: 11 }, (_, i) => <Box key={i} at={[-0.27 + i * 0.032, 0.24, 0.15]} size={[0.01, 0.34, 0.012]}><Brass /></Box>)}
    <Part at={[-0.11, 0.24, 0.12]} grow={0.12} lift={[0, 0, 0.02]}><Rod r={0.14} l={0.02} turn={FRONT} sides={36}><Clay c="#2a211c" /></Rod></Part>
    <Glow color="#ffbf62" rest={0.45} power={2.6}><mesh position={[0.18, 0.33, 0.15]}><planeGeometry args={[0.2, 0.11]} /><Lit c="#e08a2c" /></mesh></Glow><Bars at={[0.18, 0.33, 0.155]} size={[0.17, 0.09]} color="#fff0c4" n={7} />
    {two((d) => <Rod at={[0.18 + d * 0.06, 0.15, 0.16]} r={0.035} l={0.03} turn={FRONT}><Brass /></Rod>)}
  </Stool>
);
function Shoes() {
  const feet = useRef<(Group | null)[]>([]), { loud, still } = useContext(Voice), walk = useRef(0);
  useFrame((_, dt) => {
    walk.current += Math.min(dt, 0.1) * 9 * (loud() > 0.04 && !still ? 1 : 0);
    feet.current.forEach((f, i) => { if (!f) return; const s = Math.sin(walk.current + i * Math.PI); f.position.y = 0.36 + Math.max(0, s) * 0.17; f.rotation.x = -Math.max(0, s) * 0.45; });
  });
  return <group><Trunk at={[0, 0.17, 0]} size={[0.9, 0.34, 0.62]} color="#6d5a35" />{two((d) => <group ref={(el) => { feet.current[d < 0 ? 0 : 1] = el; }} userData={JOINT} position={[d * 0.17, 0.36, 0]} rotation={[0, d * 0.14, 0]}>
    <Box at={[0, 0.02, 0.02]} size={[0.18, 0.035, 0.5]} r={0.016}><Wood color="#3a261a" /></Box><Box at={[0, 0.02, -0.17]} size={[0.15, 0.07, 0.13]} r={0.014}><Wood color="#2a1a12" /></Box>
    <Ball at={[0, 0.075, 0.13]} r={[0.092, 0.07, 0.15]}><Paint c="#6a3a22" shine={0.15} /></Ball><Turned at={[0, 0.06, -0.12]} scale={[1, 1, 1.35]} profile={[[0.085, 0], [0.092, 0.06], [0.078, 0.17], [0.086, 0.2], [0.072, 0.2], [0.066, 0.1]]}><Stuff of="paint" color="#6a3a22" metalness={0.15} side={DoubleSide} /></Turned>
    {[0, 1, 2, 3].map((i) => <Rod key={i} at={[0, 0.14 + i * 0.025, 0.055 - i * 0.022]} r={0.008} l={0.1} turn={SIDE} sides={8}><Fabric c="#e9dcc0" /></Rod>)}
  </group>)}</group>;
}
const Gavel = () => (
  <Stool scale={1.25}>
    <Rod at={[0.02, 0.03, 0]} r={0.17} l={0.06} sides={40}><Wood color="#5b3420" /></Rod>
    <Part at={[0.3, 0.12, 0]} rest={[0, 0, 0.5]} turn={[0, 0, -0.62]} shake={0.12}><group position={[-0.28, 0.02, 0]}><Rod at={[0.17, 0, 0]} r={0.018} l={0.36} turn={SIDE}><Wood color="#7a4a2c" /></Rod><Rod r={0.075} l={0.24} sides={30}><Wood color="#7a4a2c" /></Rod>{two((d) => <Rod at={[0, d * 0.09, 0]} r={0.08} l={0.02} sides={30}><Brass /></Rod>)}</group></Part>
  </Stool>
);
const Flame = () => { const g = useRef<Group>(null), { loud } = useContext(Voice); useFrame(() => { if (g.current) { const s = 0.8 + loud() * 0.9; g.current.scale.y += (s - g.current.scale.y) * 0.3; g.current.scale.x += (0.9 + (s - 0.8) * 0.4 - g.current.scale.x) * 0.3; } }); return (
  <Stool><Turned profile={[[0, 0], [0.12, 0], [0.14, 0.03], [0.32, 0.13], [0.34, 0.17], [0.31, 0.17], [0.12, 0.08], [0, 0.07]]}><Stuff of="plaster" color="#b5603a" side={DoubleSide} /></Turned><group ref={g} position={[0, 0.1, 0]} userData={LIVE}><Fire at={[0, 0, 0]} s={0.62} /></group><Glow color="#ff9a3c" rest={1.2} power={6} /></Stool>
); };
const Bell = () => (
  <group>
    {two((d) => <Box at={[d * 0.46, 0.68, 0]} size={[0.08, 1.36, 0.1]}><Wood color="#7a5233" /></Box>)}{two((d) => <Box at={[d * 0.46, 0.03, 0]} size={[0.14, 0.06, 0.5]}><Wood color="#6b472c" /></Box>)}<Box at={[0, 1.38, 0]} size={[1.12, 0.09, 0.12]}><Wood color="#7a5233" /></Box>
    <Part at={[0, 1.32, 0]} turn={[0, 0, 0.3]} shake={0.16}><group position={[0, -0.72, 0]} scale={1.6}><StationBell /></group></Part>
  </group>
);
function Clock() {
  const hand = useRef<Mesh>(null), { loud, still } = useContext(Voice);
  useFrame((_, dt) => { if (hand.current && !still) hand.current.rotation.z -= Math.min(dt, 0.1) * (0.4 + loud() * 9); });
  return <group><Turned profile={[[0, 0], [0.22, 0], [0.2, 0.05], [0.07, 0.1], [0.05, 0.2], [0.035, 0.24], [0.032, 0.66], [0, 0.66]]}><Stuff of="paint" color="#1e2a25" metalness={0.5} /></Turned><Part at={[0, 0.98, 0]} shake={0.09} grow={0.07}><StationClock hand={hand} /></Part></group>;
}
const PUFFS: [number, number, number, number][] = [[-0.42, 0, 0, 0.24], [-0.16, 0.14, 0, 0.3], [0.18, 0.12, -0.02, 0.29], [0.44, 0, 0, 0.23], [0, -0.05, 0.14, 0.27], [-0.25, -0.07, 0.1, 0.2], [0.27, -0.07, 0.1, 0.21]];
/** Hangs on two strings, like everything that flies in a theatre. */
function Cloud({ storm }: { storm?: boolean }) {
  const g = useRef<Group>(null), rain = useRef<Group>(null), bolt = useRef<Group>(null), { loud, still } = useContext(Voice);
  const tufts = useMemo(() => [cottonGeometry(1), cottonGeometry(4), cottonGeometry(7)], []);
  useEffect(() => () => tufts.forEach((t) => t.dispose()), [tufts]);
  useFrame(({ clock }) => {
    const v = loud(), t = still ? 0 : clock.elapsedTime;
    if (g.current) { g.current.position.y = 1.15 + Math.sin(t * 1.1) * 0.03; g.current.scale.set(1 + v * 0.16, 1 - v * 0.14 + Math.sin(t * 24) * v * 0.04, 1 + v * 0.16); }
    rain.current?.children.forEach((d, i) => { const c = (t * (1.1 + (i % 5) * 0.12) + i * 0.618) % 1; d.position.set(-0.45 + ((i * 0.618) % 1) * 0.9, 0.98 - c * 0.96, -0.1 + ((i * 0.37) % 1) * 0.26); d.visible = i < 8 + v * 40; });
    if (bolt.current) bolt.current.visible = v > 0.16 && (still || Math.sin(t * 31) > -0.55);
  });
  return (
    <group userData={LIVE}>
      {two((d) => <mesh position={[d * 0.25, 2.6, 0]}><cylinderGeometry args={[0.004, 0.004, 2.6, 5]} /><meshStandardMaterial color="#8d7a5c" /></mesh>)}
      <group ref={g} position={[0, 1.15, 0]}>{PUFFS.map(([x, y, z, r], i) => <mesh key={i} castShadow geometry={tufts[i % 3]} position={[x, y, z]} scale={r} rotation={[i, i * 2, 0]}><Stuff of="cotton" tile={3} color={storm ? "#5b5f74" : "#c6cbd9"} sheen={1} sheenRoughness={0.6} sheenColor={storm ? "#7f86b0" : "#aebbe0"} /></mesh>)}</group>
      {storm
        ? <><group ref={bolt} position={[0.02, 0.62, 0.14]}>{([[0.05, 0.22, -0.4], [-0.03, 0.02, 0.75], [0.02, -0.2, -0.35]] as V3[]).map(([x, y, a]) => <mesh key={y} position={[x, y, 0]} rotation={[0, 0, a]}><coneGeometry args={[0.05, 0.32, 4]} /><meshBasicMaterial color="#fff2b0" toneMapped={false} /></mesh>)}</group><Glow color="#bcd0ff" rest={0} power={16} /></>
        : <group ref={rain}>{Array.from({ length: 48 }, (_, i) => <mesh key={i}><planeGeometry args={[0.007, 0.11]} /><meshBasicMaterial color="#dcebff" transparent opacity={0.55} depthWrite={false} side={DoubleSide} /></mesh>)}</group>}
    </group>
  );
}
function Engine({ scale = 0.62 }: { scale?: number }) {
  const door = useRef<Group>(null), front = useRef<Group>(null), rear = useRef<Group>(null), all = useRef<Group>(null), { loud, still } = useContext(Voice);
  useFrame(({ clock }) => {
    const v = loud();
    if (door.current) door.current.rotation.y += (Math.min(1, v * 1.5) * 0.95 - door.current.rotation.y) * 0.45;
    if (all.current && !still) all.current.rotation.x = Math.sin(clock.elapsedTime * 19) * v * 0.012;
  });
  return <group rotation={[0, scale < 1 ? -0.62 : 0, 0]} scale={scale}><group ref={all} userData={JOINT}><Locomotive front={front} rear={rear} door={door} /></group><Vapour at={[1.16, 1.62, 0]} dir={[-0.35, 1.1, 0]} idle={0.3} size={0.9} color="#c9c3c0" /><Glow color="#ff8a3c" rest={0} power={5} /></group>;
}
const Ghost = () => { const g = useRef<Group>(null), { loud, still } = useContext(Voice); useFrame(({ clock }) => { if (g.current && !still) { g.current.position.y = 0.16 + Math.sin(clock.elapsedTime * 1.3) * 0.06 + loud() * 0.12; g.current.rotation.z = Math.sin(clock.elapsedTime * 0.8) * 0.07; } }); return (
  <group ref={g} userData={JOINT}><Turned profile={[[0.4, 0], [0.36, 0.05], [0.33, 0.3], [0.27, 0.62], [0.25, 0.85], [0.19, 1.02], [0.09, 1.1], [0, 1.115]]}><Stuff of="cloth" tile={1.4} color="#eef0ea" side={DoubleSide} /></Turned>{Array.from({ length: 9 }, (_, i) => <Ball key={i} at={[Math.cos(i * 0.698) * 0.37, 0.03, Math.sin(i * 0.698) * 0.37]} r={[0.09, 0.07, 0.09]}><Fabric c="#eef0ea" /></Ball>)}{two((d) => <Ball at={[d * 0.085, 0.88, 0.222]} r={[0.035, 0.055, 0.02]}><Lit c="#000000" power={0} /></Ball>)}<Part at={[0, 0.73, 0.255]} grow={1.5}><Ball at={[0, 0, 0]} r={[0.035, 0.028, 0.02]}><Lit c="#000000" power={0} /></Ball></Part><Glow color="#bfe0ff" rest={0.5} power={2.4} /></group>
); };
const Robot = () => (
  <group>
    {two((d) => <><Rod at={[d * 0.14, 0.14, 0]} r={0.05} l={0.22}><Steel /></Rod><Box at={[d * 0.14, 0.035, 0.04]} size={[0.16, 0.07, 0.26]}><Iron /></Box></>)}<Box at={[0, 0.5, 0]} size={[0.56, 0.52, 0.38]} r={0.05}><Paint c="#7d98a4" shine={0.6} /></Box>{[[-0.13, "#e4414c"], [0, "#ffca58"], [0.13, "#54d6a5"]].map(([x, c]) => <Ball key={c} at={[Number(x), 0.42, 0.195]} r={0.03}><Lit c={String(c)} power={1.6} /></Ball>)}
    {two((d) => <Part at={[d * 0.31, 0.66, 0]} rest={[0, 0, d * 0.12]} turn={[0, 0, d * 1.1]} shake={0.1}><Rod at={[d * 0.02, -0.17, 0]} r={0.04} l={0.34}><Steel /></Rod><Ball at={[d * 0.02, -0.36, 0]} r={0.06}><Iron /></Ball></Part>)}
    <Part at={[0, 0.79, 0]} shake={0.05} lift={[0, 0.04, 0]}><Box at={[0, 0.2, 0]} size={[0.44, 0.36, 0.34]} r={0.05}><Paint c="#93aeb8" shine={0.6} /></Box>{two((d) => <Rod at={[d * 0.1, 0.26, 0.175]} r={0.055} l={0.03} turn={FRONT}><Lit c="#8ff0ff" power={2} /></Rod>)}<Box at={[0, 0.11, 0.17]} size={[0.28, 0.09, 0.02]}><Iron /></Box><Bars at={[0, 0.11, 0.184]} size={[0.25, 0.07]} color="#ffd27a" /><Rod at={[0, 0.44, 0]} r={0.008} l={0.14}><Steel /></Rod><Ball at={[0, 0.52, 0]} r={0.032}><Lit c="#ff5040" power={2} /></Ball></Part>
  </group>
);
const Saucer = () => (
  <Part at={[0, 0.72, 0]} lift={[0, 0.1, 0]} shake={0.08}><Turned profile={[[0, -0.12], [0.2, -0.11], [0.62, 0], [0.64, 0.02], [0.25, 0.12], [0, 0.13]]}><Steel /></Turned><mesh position={[0, 0.1, 0]} userData={LIVE}><sphereGeometry args={[0.24, 32, 16, 0, Math.PI * 2, 0, 1.6]} /><meshPhysicalMaterial color="#9ff5c0" transparent opacity={0.4} roughness={0.05} clearcoat={1} /></mesh>{Array.from({ length: 12 }, (_, i) => <Ball key={i} at={[Math.cos(i * 0.5236) * 0.56, -0.02, Math.sin(i * 0.5236) * 0.56]} r={0.026}><Lit c={i % 2 ? "#ffe07a" : "#7affc0"} power={2.4} /></Ball>)}<Glow color="#8affc0" rest={1} power={7} /></Part>
);
const MIC: [number, number][] = [[0, 0], [0.24, 0], [0.24, 0.025], [0.1, 0.05], [0.03, 0.09], [0.016, 0.14], [0.016, 0.96], [0, 0.96]];
/** Somebody who is only a voice: an old broadcast microphone wearing their scarf. */
const Microphone = ({ color }: { color: string }) => (
  <group>
    <Turned profile={MIC}><Iron /></Turned>
    <Part at={[0, 0.98, 0]} rest={[-0.12, 0, 0]} turn={[0.16, 0, 0]} shake={0.05} grow={0.06}>
      <mesh castShadow position={[0, 0.2, 0]}><capsuleGeometry args={[0.135, 0.17, 10, 32]} /><Stuff of="cloth" tile={3} color="#cfc7b4" metalness={0.9} roughness={0.35} bump={2} /></mesh>
      {[-0.13, -0.065, 0, 0.065, 0.13].map((y) => <mesh key={y} position={[0, 0.2 + y, 0]} rotation={FRONT}><torusGeometry args={[y ? 0.138 : 0.145, y ? 0.006 : 0.017, 10, 40]} /><Steel /></mesh>)}{[0, 1, 2, 3].map((i) => <Box key={i} at={[Math.sin(-0.6 + i * 0.4) * 0.139, 0.2, Math.cos(-0.6 + i * 0.4) * 0.139]} size={[0.012, 0.32, 0.012]}><Steel /></Box>)}
      <mesh castShadow position={[0, 0, 0]} rotation={FRONT}><torusGeometry args={[0.075, 0.042, 12, 28]} /><Stuff of="knit" tile={3} tileY={0.8} color={color} /></mesh>
    </Part>
    <Part at={[0.06, 0.94, 0.08]} rest={[0.08, 0, 0.06]} turn={[-0.5, 0, 0.2]} shake={0.14}><Box at={[0, -0.17, 0]} size={[0.09, 0.36, 0.025]} r={0.01}><Stuff of="knit" tile={5} color={color} /></Box></Part>
    <Glow color="#ffcf90" rest={0.1} power={2}><Ball at={[0, 1.18, 0.15]} r={0.014}><Lit c="#ff3a22" /></Ball></Glow>
  </group>
);
/** The hat of somebody who has not come on yet, on a hatter's block. */
const HatStand = ({ look, color }: { look: Look; color: string }) => (
  <group position={[0, useContext(Perched) ? -0.52 : 0, 0]}>
    <Turned profile={[[0, 0], [0.23, 0], [0.22, 0.03], [0.07, 0.07], [0.03, 0.13], [0.045, 0.2], [0.024, 0.28], [0.024, 0.72], [0.05, 0.76], [0, 0.78]]}><Wood color="#6b472c" /></Turned>
    <Ball at={[0, 0.9, 0]} r={[0.175, 0.19, 0.18]}><Wood color="#c79a68" tile={1.8} /></Ball>
    <mesh castShadow position={[0, 0.74, 0]} rotation={FRONT}><torusGeometry args={[0.08, 0.045, 12, 30]} /><Stuff of="knit" tile={3} tileY={0.8} color={color} /></mesh>
    <Part at={[0, 1.11, 0]} lift={[0, 0.16, 0]} turn={[-0.2, 0, 0.22]} shake={0.08}><Headgear look={look} /></Part>
  </group>
);
/** Four legs, a tail and a jaw that works. Ears, horns and noses come from the same cupboard as the costumes. */
function Beast({ look }: { look: Look }) {
  const c = HIDES[look] ?? "#8a8378", big = look === "elephant" ? 1.35 : look === "cow" ? 1.2 : 1, small = look === "mouse" || look === "frog" ? 0.75 : 1, fur = <Stuff of="knit" tile={5} color={c} />;
  return (
    <group rotation={[0, -0.42, 0]} scale={1.12 * small}>
      <Ball at={[0, 0.42, -0.08]} r={[0.2 * big, 0.2 * big, 0.34]}>{fur}</Ball><Ball at={[0, 0.4, 0.16]} r={[0.18 * big, 0.2 * big, 0.18]}>{fur}</Ball>
      {two((d) => [0.18, -0.28].map((z) => <group key={z}><Rod at={[d * 0.12 * big, 0.17, z]} r={0.05 * big} r2={0.066 * big} l={0.32}>{fur}</Rod><Ball at={[d * 0.12 * big, 0.03, z + 0.025]} r={[0.062 * big, 0.035, 0.08]}>{fur}</Ball></group>))}
      <Part at={[0, 0.5, -0.38]} rest={[-1.05, 0, 0]} turn={[0.5, 0, 0.7]} shake={0.45}><Rod at={[0, 0.14, -0.02]} r={0.034} r2={0.018} l={0.32} turn={[-0.25, 0, 0]}>{fur}</Rod></Part>
      <Part at={[0, 0.62, 0.24]} turn={[-0.24, 0, 0]} shake={0.04}>
        <group position={[0, 0.3, 0]}><Face look={look} /></group><Ball at={[0, 0.13, -0.01]} r={[0.212, 0.225, 0.2]}>{fur}</Ball>
        {two((d) => <><Ball at={[d * 0.08, 0.145, 0.165]} r={0.031}><meshPhysicalMaterial color="#120b07" roughness={0.06} clearcoat={1} /></Ball><Ball at={[d * 0.088, 0.156, 0.192]} r={0.008}><Lit c="#ffffff" power={1.2} /></Ball></>)}
        <Part at={[0, 0.0, 0.1]} turn={[0.62, 0, 0]}><Ball at={[0, -0.02, 0.07]} r={[0.07, 0.03, 0.085]}>{fur}</Ball><Ball at={[0, 0.0, 0.075]} r={[0.05, 0.014, 0.065]}><Clay c="#a8423e" /></Ball></Part>
      </Part>
    </group>
  );
}
const Fish = ({ free }: { free?: boolean }) => (
  <Part at={[0, 0.75, 0]} lift={[0, 0.08, 0]} shake={0.05}><group rotation={[0, -0.9, 0]}><Ball at={[0, 0, 0]} r={[0.17, 0.25, 0.42]}><Stuff of="knit" tile={7} color="#3f8fb0" metalness={0.5} roughness={0.35} /></Ball><Part at={[0, 0, -0.38]} turn={[0, 0.8, 0]} shake={0.3}><Ball at={[0, 0, -0.12]} r={[0.02, 0.22, 0.15]}><Fabric c="#e08a3c" /></Ball></Part><Ball at={[0, 0.25, -0.04]} r={[0.018, 0.12, 0.2]}><Fabric c="#e08a3c" /></Ball>{two((d) => <><Ball at={[d * 0.13, 0.06, 0.27]} r={0.045}><Clay c="#f4efe2" /></Ball><Ball at={[d * 0.155, 0.06, 0.29]} r={0.024}><Lit c="#000000" power={0} /></Ball></>)}<Part at={[0, -0.04, 0.4]} grow={1}><mesh><torusGeometry args={[0.045, 0.02, 10, 24]} /><Clay c="#c9685a" /></mesh></Part></group>{!free && <><Rod at={[0, -0.45, 0]} r={0.012} l={0.66}><Brass /></Rod><Rod at={[0, -0.74, 0]} r={0.2} l={0.03}><Wood /></Rod></>}</Part>
);

const POST: [number, number][] = [[0, 0], [0.2, 0], [0.19, 0.03], [0.05, 0.07], [0.022, 0.13], [0.034, 0.2], [0.016, 0.27], [0.016, 0.72], [0, 0.72]];
const CRATERS: V3[] = [[0.35, 0.5, 0.79], [-0.45, 0.2, 0.87], [0.1, -0.35, 0.93], [0.62, -0.1, 0.78], [-0.2, 0.75, 0.63], [-0.6, -0.45, 0.66], [0.42, -0.7, 0.58]];
/** The moon and the sun as an orrery has them: on a brass post. */
const Moon = () => (
  <group><Turned profile={POST}><Brass /></Turned>
    <Part at={[0, 0.98, 0]} turn={[0, 0.5, 0]} grow={0.08} shake={0.03}>
      <Ball at={[0, 0, 0]} r={0.27}><Stuff of="cotton" tile={2} color="#cfc9b8" emissive="#6d7488" emissiveIntensity={0.35} /></Ball>
      {CRATERS.map(([x, y, z], i) => <Ball key={i} at={[x * 0.262, y * 0.262, z * 0.262]} r={0.022 + ((i * 7) % 5) * 0.008}><Stuff of="cotton" color="#a8a294" emissive="#4d5264" emissiveIntensity={0.3} /></Ball>)}
    </Part><Glow color="#c8d6ff" rest={0.3} power={2.4} /></group>
);
const Sun = () => (
  <group><Turned profile={POST}><Brass /></Turned><group position={[0, 1, 0]}>
    <Glow color="#ffb347" rest={0.1} power={1.1}><Ball at={[0, 0, 0]} r={0.2}><Lit c="#e8862a" /></Ball></Glow>
    <Spin at={[0, 0, 0]} axis="z" idle={0.12} fast={2.4}>{Array.from({ length: 16 }, (_, i) => <group key={i} rotation={[0, 0, i * 0.3927]}><mesh castShadow position={[0, i % 2 ? 0.3 : 0.33, 0]} scale={[1, 1, 0.45]}><coneGeometry args={[0.036, i % 2 ? 0.14 : 0.22, 4]} /><Brass /></mesh></group>)}<mesh><torusGeometry args={[0.225, 0.018, 12, 56]} /><Brass /></mesh></Spin>
  </group></group>
);
const Boat = () => (
  <group>
    {two((d) => <Box at={[d * 0.3, 0.2, 0]} size={[0.06, 0.4, 0.36]}><Wood color="#6b472c" /></Box>)}<Box at={[0, 0.1, 0]} size={[0.6, 0.05, 0.08]}><Wood color="#6b472c" /></Box>
    <Part at={[0, 0.6, 0]} turn={[0.14, 0, 0.1]} shake={0.08}><group rotation={[0, 0.35, 0]}>
      <mesh castShadow scale={[0.62, 0.26, 0.22]}><sphereGeometry args={[1, 48, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} /><Stuff of="planks" tile={2} color="#9a5a38" side={DoubleSide} /></mesh>
      <mesh rotation={FRONT} scale={[0.62, 0.22, 0.22]}><torusGeometry args={[1, 0.045, 10, 56]} /><Paint c="#e6dcc2" /></mesh>{[-0.25, 0.22].map((x) => <Box key={x} at={[x, -0.05, 0]} size={[0.1, 0.02, 0.38]}><Wood /></Box>)}
      <Rod at={[-0.02, 0.36, 0]} r={0.013} l={0.9}><Wood color="#c39a6a" /></Rod><Rod at={[0.16, 0.06, 0]} r={0.009} l={0.38} turn={SIDE}><Wood color="#c39a6a" /></Rod>
      <Part at={[0, 0.08, 0]} turn={[0, 0.5, 0]}><mesh castShadow><shapeGeometry args={[SAIL]} /><Fabric c="#e9ddc0" two /></mesh></Part>
    </group></Part>
  </group>
);
/** The sea, in the glass bowl a theatre can afford. */
const Sea = () => (
  <Stool>
    <Rod at={[0, 0.02, 0]} r={0.16} l={0.04} sides={40}><Brass /></Rod>
    <Part at={[0, 0.3, 0]} shake={0.16} turn={[0.16, 0, 0]}><mesh scale={[0.262, 0.25, 0.262]} userData={LIVE}><sphereGeometry args={[1, 40, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} /><meshPhysicalMaterial color="#1f7f9c" roughness={0.12} clearcoat={1} emissive="#0c4c66" emissiveIntensity={0.5} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} userData={LIVE}><circleGeometry args={[0.262, 48]} /><meshPhysicalMaterial color="#3aa3b8" roughness={0.08} clearcoat={1} emissive="#0f5f74" emissiveIntensity={0.5} /></mesh>
      {Array.from({ length: 15 }, (_, i) => <Ball key={i} at={[Math.cos(i * 2.4) * 0.066 * Math.sqrt(i), 0.006, Math.sin(i * 2.4) * 0.066 * Math.sqrt(i)]} r={[0.03, 0.016, 0.024]}><Stuff of="cotton" color="#f1f8fa" /></Ball>)}
      <group position={[0.04, 0.05, 0.03]} scale={0.16}><mesh scale={[0.62, 0.26, 0.22]}><sphereGeometry args={[1, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} /><Paint c="#c4392f" /></mesh><mesh position={[0, 0.05, 0]}><shapeGeometry args={[SAIL]} /><Fabric c="#f4ecd6" two /></mesh></group></Part>
    <mesh position={[0, 0.3, 0]} userData={LIVE}><sphereGeometry args={[0.285, 44, 28, 0, Math.PI * 2, 0.55]} /><meshPhysicalMaterial color="#dff4f7" transparent opacity={0.16} roughness={0.03} clearcoat={1} side={DoubleSide} depthWrite={false} /></mesh>
    <mesh position={[0, 0.543, 0]} rotation={FRONT}><torusGeometry args={[0.149, 0.009, 10, 44]} /><Brass /></mesh>
  </Stool>
);
const Mosquito = () => (
  <Stool scale={1.2}><Part at={[0, 0.28, 0]} lift={[0, 0.1, 0]} shake={0.1}><group rotation={[0, -0.75, 0]}>
    <Ball at={[0, 0.03, 0]} r={[0.075, 0.08, 0.1]}><Clay c="#3c3a30" /></Ball><Ball at={[0, 0.03, 0.13]} r={0.058}><Clay c="#2b2a24" /></Ball>
    {Array.from({ length: 6 }, (_, i) => <Ball key={i} at={[0, 0.01 - i * 0.022, -0.1 - i * 0.055]} r={[0.056 - i * 0.004, 0.056 - i * 0.004, 0.042]}><Clay c={i % 2 ? "#d8cfb4" : "#33302a"} /></Ball>)}
    {two((d) => <><Ball at={[d * 0.036, 0.045, 0.158]} r={0.034}><Paint c="#8f2a24" shine={0.4} /></Ball><Rod at={[d * 0.035, 0.12, 0.19]} r={0.003} l={0.13} turn={[0.7, 0, d * -0.4]} sides={6}><Iron /></Rod></>)}
    <Rod at={[0, -0.04, 0.24]} r={0.004} r2={0.009} l={0.2} turn={[-0.95, 0, 0]} sides={8}><Iron /></Rod>
    {two((d) => [0.07, 0, -0.07].map((z) => <group key={z}><Rod at={[d * 0.12, 0.03, z * 1.8]} r={0.006} l={0.19} turn={[0, 0, d * -0.95]} sides={6}><Iron /></Rod><Rod at={[d * 0.215, -0.1, z * 2.2]} r={0.004} l={0.34} turn={[0, 0, d * 0.12]} sides={6}><Iron /></Rod></group>))}
    {two((d) => <Part at={[d * 0.04, 0.1, -0.02]} rest={[0.25, d * 0.5, d * 0.35]} shake={0.8}><mesh position={[d * 0.09, 0.01, -0.2]} scale={[0.075, 0.004, 0.23]} userData={LIVE}><sphereGeometry args={[1, 24, 14]} /><meshPhysicalMaterial transparent opacity={0.42} color="#dcecf2" roughness={0.08} iridescence={1} depthWrite={false} /></mesh></Part>)}
  </group></Part></Stool>
);

const MADE: Partial<Record<Look, () => React.ReactNode>> = {
  cooker: Cooker, kettle: Kettle, pan: Pan, fridge: Fridge, tv: Tv, computer: Computer, phone: Phone, fan: Fan, bulb: Lamp, streetlight: StreetLight, pillow: Pillow, door: Door, book: Book, bag: Suitcase, chair: Chair, umbrella: Umbrella, drum: Drum, speaker: Radio, shoe: Shoes,
  moon: Moon, sun: Sun, boat: Boat, wave: Sea, insect: Mosquito, gavel: Gavel, fire: Flame, ghost: Ghost, robot: Robot, alien: Saucer, fish: () => <Fish />,
  auto: () => <Part shake={0.025}><group rotation={[0, -0.8, 0]} scale={0.78}><Autorickshaw lamp={false} /></group><Glow color="#ffe3a8" rest={0.2} power={5} /></Part>,
  snowman: () => <Part shake={0.04} grow={0.05}><group scale={0.72}><Thing kind="snowman" i={0} /></group></Part>,
};
const PEOPLE = new Set<Look>(["king", "judge", "police", "doctor", "chef", "farmer", "pirate", "bride", "wizard", "teacher", "clown", "postman", "astronaut"]);
const FEATHERS: Partial<Record<Look, { back: string; neck: string; beak: string; comb?: boolean }>> = { bird: { back: "#30343f", neck: "#23262e", beak: "#3a3532" }, parrot: { back: "#3f9a45", neck: "#4fae3f", beak: "#c4392f" }, rooster: { back: "#a84a22", neck: "#d98a34", beak: "#e0a92e", comb: true } };

const none = () => {}, always = () => true, shut = () => 0;
function Model({ a, rails }: { a: Performer; rails: boolean }): React.ReactNode {
  const { id, still, loud } = useContext(Voice), look = a.body ? null : lookOf(a);
  switch (a.body) {
    case "train": return <Engine scale={rails ? 1 : 0.62} />;
    case "chai": return <group scale={0.74}><ChaiStall talk={loud} /></group>;
    case "bell": return <Bell />;
    case "clock": return <Clock />;
    case "steps": return <Shoes />;
    case "rain": return <Cloud />;
    case "thunder": return <Cloud storm />;
    case "announcer": return <group scale={0.86}><Loudspeaker who={id} at={[0, 0, 0]} still={still} open={shut} onSelect={none} /></group>;
    case "wind": return <group><Trunk at={[0, 0.17, 0]} size={[0.8, 0.34, 0.6]} color="#3d4f56" /><Newspaper who={id} rest={[0, 0.36, 0]} fly={[0, 0.72, 0.1]} still={still} closed={always} speaking={() => loud() > 0.02} onSelect={none} /></group>;
    case "pigeon": return <group><Trunk at={[0, 0.17, 0]} size={[0.72, 0.34, 0.5]} color="#7c2f28" /><Trunk at={[0.02, 0.47, 0]} size={[0.52, 0.24, 0.36]} turn={0.2} color="#3d4f56" /><Bird who={id} at={[0, 0.6, 0.02]} size={1.45} still={still} closed={always} onSelect={none} /></group>;
  }
  return look ? <LookModel look={look} color={a.color} /> : <Microphone color={a.color} />;
}
/** Anything there is a model of. `free` leaves out the stand it would rest on. */
export function LookModel({ look, color, free }: { look: Look; color: string; free?: boolean }): React.ReactNode {
  const { id, still } = useContext(Voice), perched = useContext(Perched);
  if (look === "fish" && (free || perched)) return <Fish free />;
  if (look === "butterfly") return free ? <Butterfly color={color} /> : <Stool><group position={[0, 0.28, 0]}><Butterfly color={color} /></group></Stool>;
  if (look === "balloon") return <Balloon color={color} />;
  if (look === "kite") return <group position={[0, 1.1, 0]}><Kite color={color} /></group>;
  if (FEATHERS[look]) return <Stool><Bird who={id} at={[0, 0, 0]} size={1.7} coat={FEATHERS[look]} still={still} closed={always} onSelect={none} /></Stool>;
  if (MADE[look]) return MADE[look]!();
  if (PEOPLE.has(look)) return <HatStand look={look} color={color} />;
  if (HIDES[look]) return <Beast look={look} />;
  if (free) return <group position={[0, 0.5, 0]} scale={1.75}><Part shake={0.07} grow={0.12}><Headgear look={look} /></Part></group>;
  return <Stool scale={1.75}><Part shake={0.07} lift={[0, 0.06, 0]} grow={0.12}><Headgear look={look} /></Part></Stool>;
}

/** How a mood stands: how far it sinks, how much it trembles, how far it leans back. */
const MOOD: Record<string, [number, number, number]> = { sad: [0.05, 0, -0.07], tired: [0.06, 0, -0.08], scared: [0.03, 0.02, 0.07], nervous: [0, 0.014, 0.03], angry: [-0.03, 0.012, -0.08], proud: [-0.05, 0, 0.06], shy: [0.05, 0, 0.05] };

/** One performer as the thing they are. `out` is how far their person has come out, 0 to 1. */
export function Living({ a, at, phase, still, selected, speaking, rails = false, walk, face, out, onSelect, onDragStart }: { /** Which way to look now. */ face?: () => number;  a: Performer; at: V3; phase: number; still: boolean; selected: boolean; speaking: boolean; /** The train keeps to the railway. */ rails?: boolean; walk: () => number | null; out: () => number; onSelect: (id: string) => void; onDragStart: (id: string) => void }) {
  const root = useRef<Group>(null), body = useRef<Group>(null), halo = useRef<Mesh>(null), placed = useRef(false), hidden = useRef(false);
  const mute = useRef(a.mute);
  mute.current = a.mute;
  const voice = useMemo(() => ({ id: a.id, still, loud: () => (mute.current ? 0 : Math.min(1, vocalEngine.levels[a.id] ?? 0)) }), [a.id, still]);
  useFrame(({ clock }, dt) => {
    const g = root.current, b = body.current;
    if (!g || !b) return;
    const k = out(), t = still ? 0 : clock.elapsedTime + phase, v = voice.loud(), glide = placed.current ? 1 - Math.exp(-Math.min(dt, 0.1) * 9) : 1;
    placed.current = true;
    // Only its surfaces go: taking a lamp away would make every material on stage compile again in the middle of the reveal.
    if (k >= 0.98 !== hidden.current) { hidden.current = k >= 0.98; b.traverse((o) => { if ((o as Mesh).isMesh || (o as Sprite).isSprite) o.visible = !hidden.current; }); }
    const gap = (walk() ?? at[0]) - g.position.x, step = Math.min(1, Math.abs(gap) * 7);
    g.position.x += gap * glide;
    g.rotation.y += ((rails ? 0 : face?.() ?? a.turn) - g.rotation.y) * (still ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 4));
    g.position.z += (at[2] - g.position.z) * glide;
    // Whoever walks, hops.
    g.position.y = at[1] + (still ? 0 : Math.abs(Math.sin(t * 8)) * 0.07 * step);
    const [sink, tremble, lean] = MOOD[a.emotion] ?? [0, 0, 0];
    // It breathes, it bounces on its own syllables, and in the reveal it is lifted off like a hat.
    const up = Math.min(1, k / 0.55), gone = k < 0.45 ? 1 - k * 0.9 : Math.max(0.001, (0.98 - k) * 1.12);
    b.position.set(Math.sin(t * 43) * tremble, (still ? 0 : v * 0.045) + up * up * (3 - 2 * up) * 1.15, 0);
    b.rotation.set(-lean, k * Math.PI * 1.5, still ? 0 : Math.sin(t * 1.3) * 0.008);
    b.scale.set(gone * (1 - v * 0.025 + sink * 0.5), gone * (1 - sink + v * 0.05 + (still ? 0 : Math.sin(t * 1.9) * 0.006)), gone * (1 - v * 0.025 + sink * 0.5));
    if (halo.current) {
      halo.current.visible = k < 0.05 && (selected || speaking);
      halo.current.scale.setScalar(speaking ? 1 + v * 0.22 : 1);
    }
  });
  return (
    <group ref={root} onClick={(e) => { e.stopPropagation(); onSelect(a.id); }} onPointerDown={(e) => { e.stopPropagation(); onSelect(a.id); onDragStart(a.id); }}>
      <mesh ref={halo} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={false}><ringGeometry args={[0.62, 0.68, 56]} /><meshBasicMaterial color={selected && !speaking ? "#FFCA58" : "#54D6A5"} transparent opacity={0.8} /></mesh>
      <group ref={body}><group scale={rails ? 1 : a.size}><Perched.Provider value={a.up > 0}><Voice.Provider value={voice}><Merged sig={[a.body, a.name, a.object, a.color, a.size, a.up > 0, rails].join()}><Model a={a} rails={rails} /></Merged></Voice.Provider></Perched.Provider></group></group>
    </group>
  );
}

/** The puff each person arrives in. */
export function Burst({ at, out }: { at: V3; out: () => number }) {
  const g = useRef<Group>(null);
  useFrame(() => g.current?.children.forEach((c, i) => {
    const s = c as Sprite, k = out(), a = i * 0.785;
    s.visible = k > 0.02 && k < 0.98;
    s.position.set(at[0] + Math.cos(a) * (0.15 + k * 0.75), at[1] + 0.15 + k * 0.5 + (i % 3) * 0.12, at[2] + 0.25 + Math.sin(a) * (0.1 + k * 0.4));
    s.scale.setScalar(0.3 + k * 1.1);
    s.material.opacity = Math.sin(Math.min(1, k * 1.05) * Math.PI) * 0.5;
  }));
  return <group ref={g}>{Array.from({ length: 8 }, (_, i) => <sprite key={i} visible={false}><spriteMaterial map={puff()} color="#ffe9cc" rotation={i} transparent opacity={0} depthWrite={false} /></sprite>)}</group>;
}
