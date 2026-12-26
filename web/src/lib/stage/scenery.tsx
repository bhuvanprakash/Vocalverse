"use client";

import React, { useEffect, useMemo } from "react";
import { Environment, Lightformer } from "@react-three/drei";
import { Color, DoubleSide } from "three";
import type { World } from "@/lib/project/world";
import { Box, Brass, Bulb, cottonGeometry, Iron, Rod, Steel, Stuff, Turned, type V3 } from "./props";
import type { ThemePalette } from "./reveal";
import { lampGlow, skyCloth } from "./textures";

/* Everything a built set can hold besides the station's own props. Drawn from the same few surfaces, so it all batches together and downloads nothing. */

export const Wood = ({ color = "#a5744d", tile = 1.1 }: { color?: string; tile?: number }) => <Stuff of="planks" tile={tile} color={color} />;
const Clay = ({ c, two }: { c: string; two?: boolean }) => <Stuff of="plaster" tile={1.6} color={c} side={two ? DoubleSide : undefined} />;
const Paint = ({ c, shine = 0.35 }: { c: string; shine?: number }) => <Stuff of="paint" tile={0.8} color={c} metalness={shine} />;
const Fabric = ({ c, two }: { c: string; two?: boolean }) => <Stuff of="cloth" tile={2} color={c} side={two ? DoubleSide : undefined} />;
const Lit = ({ c, power = 2 }: { c: string; power?: number }) => <meshStandardMaterial color="#0a0806" emissive={c} emissiveIntensity={power} />;
const Ball = ({ at, r, children }: { at: V3; r: number | V3; children: React.ReactNode }) => <mesh castShadow receiveShadow position={at} scale={r}><sphereGeometry args={[1, 24, 18]} />{children}</mesh>;
const Cone = ({ at, r, h, sides = 24, turn, children }: { at: V3; r: number; h: number; sides?: number; turn?: V3; children: React.ReactNode }) => <mesh castShadow receiveShadow position={at} rotation={turn}><coneGeometry args={[r, h, sides]} />{children}</mesh>;
const SIDE: V3 = [0, 0, Math.PI / 2], FRONT: V3 = [Math.PI / 2, 0, 0];

/* ---------- sky and light ---------- */

type Sky = World["sky"] | "water";
/** top, middle and horizon of the sky; the light over everything; the sun or moon and how strong it is. */
const SKIES: Record<Exclude<Sky, "night">, { sky: [string, string, string]; ground: string; fill: number; sun: string; power: number; from: V3 }> = {
  dawn: { sky: ["#5f7fae", "#e9b7a2", "#f6d9b0"], ground: "#8a6a58", fill: 1.05, sun: "#ffc592", power: 2.3, from: [-7, 4.5, 6] },
  day: { sky: ["#3f86c4", "#8fc1e2", "#dbeaf0"], ground: "#8d8262", fill: 1.35, sun: "#fff0d2", power: 2.9, from: [5, 9, 8] },
  sunset: { sky: ["#3b3568", "#c8605a", "#f5a856"], ground: "#6a4636", fill: 0.8, sun: "#ff9d58", power: 2.7, from: [7, 3.8, 5] },
  storm: { sky: ["#232c38", "#4a5a68", "#7d8b90"], ground: "#3b3f42", fill: 0.75, sun: "#b9cbe0", power: 1.2, from: [-4, 8, 6] },
  water: { sky: ["#3f9fae", "#1d6a85", "#0c3850"], ground: "#0e4552", fill: 1.15, sun: "#a6f0ea", power: 2, from: [1, 10, 5] },
};

/** Daylight for a built set. The mood chosen for the scene still tints the sun, and horror still turns it down. */
export function OpenLight({ sky, palette, indoors }: { sky: Exclude<Sky, "night">; palette: ThemePalette; indoors: boolean }) {
  const { sky: [top, , low], ground, fill, sun, power, from } = SKIES[sky];
  const key = useMemo(() => `#${new Color(sun).lerp(new Color(palette.key), 0.22).getHexString()}`, [sun, palette.key]);
  const k = (indoors ? 1.35 : 1.15) * (palette.keyIntensity < 1.6 ? 0.5 : 1);
  return (
    <>
      <color attach="background" args={[indoors ? "#17131a" : low]} />
      <fog attach="fog" args={[low, indoors ? 30 : 15, indoors ? 70 : 46]} />
      <Environment key={sky} resolution={128} frames={1} environmentIntensity={0.5 * k}>
        <color attach="background" args={[top]} />
        <Lightformer form="rect" intensity={2.4} position={[0, 7, 2]} rotation={FRONT} scale={[12, 6, 1]} color={low} />
        <Lightformer form="rect" intensity={4} position={[from[0], 3, 5]} rotation={[0, from[0] > 0 ? -0.9 : 0.9, 0]} scale={[2, 4, 1]} color={sun} />
      </Environment>
      <hemisphereLight args={[low, ground, fill * k]} />
      <directionalLight castShadow position={from} color={key} intensity={power * k} shadow-mapSize={[2048, 2048]} shadow-normalBias={0.03} shadow-radius={5} shadow-camera-left={-8} shadow-camera-right={8} shadow-camera-top={7} shadow-camera-bottom={-5} shadow-camera-far={28} />
      <directionalLight position={[-1, 1.6, 9]} color="#fff0dc" intensity={0.75 * k} />
      <spotLight position={[1.3, 6.8, 4.2]} angle={0.55} penumbra={0.9} color={palette.spot} intensity={palette.spotIntensity * (indoors ? 1.1 : 0.5)} />
    </>
  );
}

export function OpenSky({ sky }: { sky: Exclude<Sky, "night"> }) {
  const cloth = useMemo(() => skyCloth(SKIES[sky].sky, sky), [sky]);
  useEffect(() => () => cloth.dispose(), [cloth]);
  return <mesh position={[0, 5.4, -9]}><planeGeometry args={[64, 18]} /><meshBasicMaterial map={cloth} fog={false} /></mesh>;
}

/* ---------- backdrops ---------- */

function useRock(seed: number) {
  const rock = useMemo(() => cottonGeometry(seed), [seed]);
  useEffect(() => () => rock.dispose(), [rock]);
  return rock;
}

export function Peaks({ color }: { color: string }) {
  return <>{([[-6.6, 3, 4.6], [-3, 3.6, 6], [1.1, 3.2, 4.9], [4.6, 3.9, 6.6], [8.4, 3, 4.4]] as const).map(([x, r, h], i) => (
    <group key={x} position={[x, -0.9, -6.2 - (i % 2) * 1.1]} rotation={[0, i * 0.7, 0]}>
      <Cone at={[0, h / 2, 0]} r={r} h={h} sides={7}><Stuff of="cotton" tile={5} color={color} roughness={1} flatShading /></Cone>
      <Cone at={[0, h * 0.835, 0]} r={r * 0.345} h={h * 0.342} sides={7}><Stuff of="cotton" tile={3} color="#f1f5f8" roughness={0.9} flatShading /></Cone>
    </group>
  ))}</>;
}

/** Tower blocks, lit by floor, one row behind another. */
export function Skyline({ night, wall }: { night: boolean; wall: string }) {
  const towers = [[-7.4, 3.6], [-5.6, 5], [-4, 3.1], [-2.2, 5.6], [-0.5, 3.8], [1.2, 4.7], [2.9, 3.2], [4.5, 5.4], [6.2, 3.9], [7.8, 4.8]] as const;
  const tints = [wall, "#7f8c99", "#a58f7c", "#6d7b86"];
  return <>{towers.map(([x, h], i) => (
    <group key={x} position={[x, 0, -4.9 - (i % 3) * 0.9]}>
      <Box at={[0, h / 2, 0]} size={[1.45, h, 1]}><Clay c={tints[i % 4]} /></Box>
      <Box at={[0.3, h + 0.16, 0]} size={[0.42, 0.32, 0.4]}><Clay c="#6b6a68" /></Box>
      {Array.from({ length: Math.floor((h - 0.7) / 0.46) }, (_, r) => [-0.46, 0, 0.46].map((dx, c) => {
        const on = (i * 5 + r * 3 + c * 7) % (night ? 3 : 7) === 0;
        return <mesh key={`${r}${c}`} position={[dx, 0.6 + r * 0.46, 0.506]}><planeGeometry args={[0.29, 0.27]} />{on ? <Lit c="#ffcf85" power={0.9} /> : <meshStandardMaterial color={night ? "#141a26" : "#4d6678"} metalness={0.4} roughness={0.25} />}</mesh>;
      }))}
    </group>
  ))}</>;
}

export function CaveMouth({ color }: { color: string }) {
  const rock = useRock(31);
  const lumps: [number, number, number, number][] = [[-6.6, 0.6, -2, 2.1], [-6.3, 3, -2.6, 1.9], [-4.4, 4.9, -3, 1.9], [-1.6, 5.6, -3.2, 1.9], [1.4, 5.6, -3.2, 2], [4.3, 5, -3, 1.9], [6.4, 3, -2.6, 2], [6.7, 0.6, -2, 2.1], [-3.4, 1.4, -5.6, 2.7], [0.4, 1.8, -6.2, 3], [3.9, 1.4, -5.6, 2.7]];
  return (
    <>
      <Box at={[0, 2.5, -8]} size={[26, 9, 0.2]}><Clay c="#17120f" /></Box>
      {lumps.map(([x, y, z, s], i) => <mesh key={i} castShadow receiveShadow geometry={rock} position={[x, y, z]} rotation={[i, i * 1.7, 0]} scale={[s, s * 0.95, s * 0.8]}><Stuff of="cotton" tile={3} color={color} roughness={1} /></mesh>)}
      {[-3.6, -2.2, -0.6, 0.9, 2.6, 3.9].map((x, i) => <Cone key={x} at={[x, 3.95 - (i % 2) * 0.2, -2.9]} r={0.16 + (i % 3) * 0.05} h={0.9 + (i % 3) * 0.3} turn={[Math.PI, 0, 0]} sides={9}><Stuff of="cotton" tile={2} color={color} roughness={1} /></Cone>)}
    </>
  );
}

export function Reef() {
  const rock = useRock(17);
  return (
    <>
      {([[-6, 0.2, -5, 2.4, "#3c6670"], [-1, -0.3, -6, 2.6, "#33606c"], [4.6, 0.4, -5.2, 2.7, "#3f6c70"]] as const).map(([x, y, z, s, c]) => <mesh key={x} receiveShadow geometry={rock} position={[x, y, z]} scale={[s, s * 0.8, s * 0.7]}><Stuff of="cotton" tile={3} color={c} roughness={1} /></mesh>)}
      {Array.from({ length: 16 }, (_, i) => { const x = -6.6 + i * 0.88, h = 1.1 + ((i * 7) % 5) * 0.32; return <mesh key={i} castShadow position={[x, h / 2, -3.5 - (i % 3) * 0.4]} rotation={[0.06 * (i % 3), i, 0.12 * ((i % 5) - 2)]} scale={[0.09, h / 2, 0.025]}><sphereGeometry args={[1, 10, 14]} /><Fabric c={["#3f8f5c", "#58a06a", "#2f7a58"][i % 3]} two /></mesh>; })}
      {Array.from({ length: 22 }, (_, i) => <mesh key={i} position={[((i * 37) % 120) / 10 - 6, 0.6 + ((i * 53) % 34) / 10, -2.6 + ((i * 29) % 20) / 10]}><sphereGeometry args={[0.03 + (i % 3) * 0.018, 12, 10]} /><meshPhysicalMaterial transparent opacity={0.35} roughness={0.05} color="#d8fbff" /></mesh>)}
      {([[-3.4, 2.6, "#f08a3c"], [-2.7, 2.9, "#f08a3c"], [3, 3.1, "#f2cf4a"], [3.7, 2.8, "#f2cf4a"], [0.4, 3.5, "#7fb8e8"]] as const).map(([x, y, c]) => <group key={x} position={[x, y, -3.1]}><Ball at={[0, 0, 0]} r={[0.2, 0.12, 0.05]}><Paint c={c} /></Ball><Cone at={[-0.25, 0, 0]} r={0.1} h={0.16} turn={[0, 0, -Math.PI / 2]} sides={4}><Paint c={c} /></Cone></group>)}
    </>
  );
}

export function GlassHall() {
  return (
    <>
      {[-6, -3, 0, 3, 6].map((x) => <Rod key={x} at={[x, 2.2, -3.6]} r={0.07} l={4.4}><Steel /></Rod>)}
      {[0.06, 2.4, 4.35].map((y) => <Rod key={y} at={[0, y, -3.6]} r={0.045} l={13.6} turn={SIDE}><Steel /></Rod>)}
      <mesh position={[0, 2.2, -3.64]}><planeGeometry args={[13.6, 4.4]} /><meshPhysicalMaterial transparent opacity={0.1} roughness={0.03} clearcoat={1} color="#cfe6f2" /></mesh>
      <Box at={[0, -0.1, -7]} size={[40, 0.1, 6]}><Stuff of="plaster" tile={0.3} color="#74777a" /></Box>
    </>
  );
}

/** A lit stage of its own: hanging cloth behind, a truss of coloured lamps above. */
export function ShowStage({ color }: { color: string }) {
  return (
    <>
      <Box at={[0, 2.6, -4.3]} size={[15, 6, 0.1]}><Clay c="#1b1720" /></Box>
      {Array.from({ length: 27 }, (_, i) => <Rod key={i} at={[-6.5 + i * 0.5, 2.1, -3.8 + (i % 2) * 0.1]} r={0.29} l={4.2} sides={10}><Fabric c={color} /></Rod>)}
      <Rod at={[0, 4.35, -2.4]} r={0.05} l={13} turn={SIDE}><Iron /></Rod>
      {["#ff6a5a", "#ffc95a", "#5ad6b0", "#8f78ff", "#5ad6b0", "#ffc95a", "#ff6a5a"].map((c, i) => <group key={i} position={[-4.8 + i * 1.6, 4.1, -2.4]} rotation={[-0.5, 0, 0]}><Rod r={0.16} r2={0.11} l={0.3}><Paint c="#22242a" /></Rod><mesh position={[0, -0.16, 0]} rotation={FRONT}><circleGeometry args={[0.13, 20]} /><meshBasicMaterial color={c} side={DoubleSide} /></mesh></group>)}
      {[["#ff7a66", -3.4], ["#8f78ff", 3.4]].map(([c, x]) => <pointLight key={x} position={[x as number, 3.4, -1.6]} color={c as string} intensity={9} distance={7} decay={2} />)}
    </>
  );
}

/** Two short side walls and a beam overhead, instead of theatre curtains. */
export function RoomSides({ wall, brick }: { wall: string; brick: boolean }) {
  return (
    <>
      {[-1, 1].map((d) => (
        <group key={d}>
          <Box at={[d * 6.75, 2.1, -1.8]} size={[0.2, 4.2, 3.9]}><Stuff of={brick ? "brick" : "plaster"} tile={brick ? 0.42 : 0.3} color={wall} /></Box>
          <Box at={[d * 6.63, 0.09, -1.8]} size={[0.06, 0.18, 3.8]}><Wood color="#6d4a30" /></Box>
          <Box at={[d * 6.72, 2.1, 0.18]} size={[0.3, 4.3, 0.16]}><Wood color="#7a5438" /></Box>
        </group>
      ))}
      {[-3, -1.4, 0.18].map((z) => <Box key={z} at={[0, 4.25, z]} size={[13.8, 0.16, 0.2]}><Wood color="#7a5438" tile={0.5} /></Box>)}
    </>
  );
}

/** A high public hall: fluted columns, round-headed niches, long banners. */
export function Hall({ color, cloth }: { color: string; cloth: string }) {
  const stone = `#${new Color(color).lerp(new Color("#e8dfcc"), 0.55).getHexString()}`;
  return (
    <>
      <Box at={[0, 2.2, -4]} size={[14.6, 4.6, 0.2]}><Clay c={color} /></Box>
      <Box at={[0, 0.45, -3.86]} size={[14.4, 0.9, 0.12]}><Clay c={stone} /></Box>
      {[-6.2, -3.7, -1.25, 1.25, 3.7, 6.2].map((x) => (
        <group key={x} position={[x, 0, -3.45]}>
          <Box at={[0, 0.14, 0]} size={[0.74, 0.28, 0.74]}><Clay c={stone} /></Box>
          <Rod at={[0, 2, 0]} r={0.24} r2={0.2} l={3.5} sides={24}><Clay c={stone} /></Rod>
          {Array.from({ length: 9 }, (_, i) => <Rod key={i} at={[Math.cos(i * 0.39) * 0.225, 2, Math.sin(i * 0.39) * 0.225]} r={0.028} l={3.4} sides={6}><Clay c={stone} /></Rod>)}
          <Rod at={[0, 3.78, 0]} r={0.23} r2={0.38} l={0.22} sides={24}><Brass /></Rod>
          <Box at={[0, 3.95, 0]} size={[0.82, 0.14, 0.82]}><Clay c={stone} /></Box>
        </group>
      ))}
      <Box at={[0, 4.18, -3.5]} size={[14.6, 0.34, 0.8]}><Clay c={stone} /></Box>
      {[-4.95, -2.47, 0, 2.47, 4.95].map((x, i) => i % 2 ? (
        <group key={x} position={[x, 0, -3.8]}>
          <Box at={[0, 2.5, 0]} size={[0.95, 2.3, 0.04]}><Fabric c={cloth} /></Box><Cone at={[0, 1.2, 0]} r={0.55} h={0.4} sides={4} turn={[Math.PI, Math.PI / 4, 0]}><Fabric c={cloth} /></Cone>
          <Rod at={[0, 3.68, 0.02]} r={0.03} l={1.15} turn={SIDE}><Brass /></Rod><Rod at={[0, 2.6, 0.03]} r={0.26} l={0.02} turn={FRONT} sides={8}><Brass /></Rod>
        </group>
      ) : (
        <group key={x} position={[x, 0, -3.84]}>
          <Box at={[0, 1.75, 0]} size={[1.15, 1.7, 0.04]}><Clay c="#2b2430" /></Box><Rod at={[0, 2.6, 0]} r={0.575} l={0.04} turn={FRONT} sides={36}><Clay c="#2b2430" /></Rod>
          <mesh position={[0, 2.6, 0.03]}><torusGeometry args={[0.6, 0.05, 10, 36, Math.PI]} /><Brass /></mesh>
          <Rod at={[0, 1.12, 0.18]} r={0.24} l={0.36}><Clay c={stone} /></Rod><Turned at={[0, 1.3, 0.18]} profile={[[0.1, 0], [0.22, 0.2], [0.24, 0.42], [0.12, 0.62], [0.17, 0.74], [0, 0.74]]}><Brass /></Turned>
        </group>
      ))}
    </>
  );
}

/** Stepped temple towers against the open sky. */
export function Shrine({ color }: { color: string }) {
  const tower = (x: number, z: number, s: number) => (
    <group key={x} position={[x, 0, z]} scale={s}>
      <Box at={[0, 0.9, 0]} size={[2.5, 1.8, 1.6]}><Clay c={color} /></Box>
      {Array.from({ length: 7 }, (_, i) => <React.Fragment key={i}><Box at={[0, 2 + i * 0.42, 0]} size={[2.3 - i * 0.29, 0.34, 1.5 - i * 0.17]}><Clay c={i % 2 ? "#c9874f" : color} /></Box>{Array.from({ length: 7 - i }, (_, k) => <Ball key={k} at={[(k - (6 - i) / 2) * 0.3, 2.22 + i * 0.42, 0.72 - i * 0.085]} r={[0.1, 0.15, 0.08]}><Clay c={["#d6a13c", "#b8574a", "#4f8a84"][(k + i) % 3]} /></Ball>)}</React.Fragment>)}
      <Turned at={[0, 4.75, 0]} profile={[[0.1, 0], [0.24, 0.14], [0.2, 0.3], [0.07, 0.4], [0.1, 0.48], [0, 0.72]]}><Brass /></Turned>
      <Box at={[0, 0.75, 0.82]} size={[0.95, 1.5, 0.04]}><Clay c="#2a1712" /></Box><Bulb at={[0, 0.9, 0.95]} size={0.09} power={7} />
      {[-0.62, 0.62].map((d) => <Rod key={d} at={[d, 0.85, 0.85]} r={0.1} l={1.7}><Clay c="#d9b98a" /></Rod>)}
    </group>
  );
  return <>{tower(0, -4.7, 1)}{tower(-4.6, -5.3, 0.72)}{tower(4.6, -5.3, 0.72)}<Box at={[0, 0.5, -5.6]} size={[20, 1, 0.3]}><Stuff of="planks" tile={0.4} color="#b98a66" /></Box><pointLight position={[0, 1.4, -2.9]} color="#ffae5c" intensity={10} distance={6} decay={2} /></>;
}

/** A crooked house on a hill with somebody still awake in it. */
export function Mansion() {
  const dark = "#4a4658", roof = "#2b2836";
  const block = (x: number, w: number, h: number, lean: number, lit: number) => (
    <group key={x} position={[x, 0, -4.7]} rotation={[0, 0, lean]}>
      <Box at={[0, h / 2, 0]} size={[w, h, 1.4]}><Wood color={dark} tile={0.8} /></Box>
      <Cone at={[0, h + 0.75, 0]} r={w * 0.86} h={1.6} sides={4} turn={[0, Math.PI / 4, 0]}><Wood color={roof} /></Cone>
      {Array.from({ length: Math.floor(h / 1.25) }, (_, r) => [-0.26, 0.26].map((d, c) => (
        <group key={`${r}${c}`} position={[d * w, 0.9 + r * 1.2, 0.72]}>
          <mesh><planeGeometry args={[0.4, 0.66]} /><Lit c={(r + c) % 3 === lit ? "#ffb04e" : "#1c2230"} power={(r + c) % 3 === lit ? 1.3 : 0.6} /></mesh>
          <Box size={[0.05, 0.66, 0.04]}><Wood color={roof} /></Box><Box size={[0.4, 0.05, 0.04]}><Wood color={roof} /></Box>
          <Box at={[-0.3, 0, 0]} size={[0.16, 0.7, 0.03]} turn={[0, 0, 0.12 * (c ? 1 : -1)]}><Wood color="#3a3444" /></Box>
        </group>
      )))}
    </group>
  );
  const branch = (x: number, flip: number) => <group key={x} position={[x, 0, -3.3]} scale={[flip, 1, 1]}>{([[0, 1.1, 2.3, 0, 0.11], [0.35, 2.35, 1.3, -0.7, 0.06], [-0.3, 2.2, 1.1, 0.75, 0.055], [0.75, 2.95, 0.7, -1.2, 0.03], [0.1, 2.75, 0.9, 0.12, 0.04], [-0.65, 2.75, 0.6, 0.2, 0.03]] as const).map(([bx, y, l, a, r], i) => <Rod key={i} at={[bx, y, 0]} r={r} r2={r * 0.5} l={l} turn={[0, 0, a]} sides={9}><Wood color="#3a3038" /></Rod>)}</group>;
  return <>{block(-2.6, 2.3, 3, 0.03, 1)}{block(0, 3.2, 2.5, 0, 0)}{block(2.7, 1.9, 3.9, -0.05, 2)}{branch(-5.6, 1)}{branch(5.7, -1)}<Box at={[0, 0.75, -3.95]} size={[0.9, 1.5, 0.08]}><Wood color="#5b3040" /></Box></>;
}

/* ---------- props ---------- */

const JARS = ["#A9583A", "#d6a13c", "#4F7A72", "#e2d7c0", "#7c2f28"];
const BARREL: [number, number][] = [[0, 0], [0.24, 0], [0.31, 0.2], [0.33, 0.4], [0.31, 0.6], [0.24, 0.8], [0.2, 0.8], [0, 0.77]];
const BASIN: [number, number][] = [[0, 0], [0.9, 0], [1.05, 0.12], [1.1, 0.36], [1, 0.36], [0.94, 0.2], [0, 0.18]];

const Wheel = ({ at, r }: { at: V3; r: number }) => <mesh castShadow position={at}><torusGeometry args={[r, r * 0.35, 12, 28]} /><Paint c="#1c1c20" /></mesh>;
const Flame = ({ at, s = 1 }: { at: V3; s?: number }) => <group position={at} scale={s}><mesh position={[0, 0.02, 0]} scale={[0.5, 1, 0.5]}><sphereGeometry args={[0.05, 12, 10]} /><Lit c="#ffb347" power={7} /></mesh></group>;
function Coral({ i }: { i: number }) {
  const c = ["#e0705c", "#d89a4a", "#b87ac4"][i % 3];
  return <group>{Array.from({ length: 9 }, (_, k) => { const a = k * 2.4 + i, l = 0.5 + (k % 4) * 0.2; return <group key={k} position={[Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12]} rotation={[Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4]}><Rod at={[0, l / 2, 0]} r={0.075} r2={0.045} l={l} sides={10}><Stuff of="cotton" tile={2} color={c} /></Rod><Ball at={[0, l, 0]} r={0.07}><Stuff of="cotton" tile={2} color={c} /></Ball></group>; })}</group>;
}
function Palm() {
  return (
    <group>
      {[0, 1, 2, 3, 4].map((i) => <Rod key={i} at={[i * i * 0.022, 0.28 + i * 0.52, 0]} r={0.12 - i * 0.012} r2={0.1 - i * 0.012} l={0.58} turn={[0, 0, -i * 0.05]} sides={12}><Wood color="#8a6a48" tile={2} /></Rod>)}
      {Array.from({ length: 9 }, (_, i) => <group key={i} position={[0.36, 2.66, 0]} rotation={[0, i * 0.7, 0]}>{[0, 1, 2].map((k) => <mesh key={k} castShadow position={[0.3 + k * 0.4, 0.1 - k * k * 0.12, 0]} rotation={[0, 0, -0.1 - k * 0.42]} scale={[0.27, 0.02, 0.13 - k * 0.03]}><sphereGeometry args={[1, 12, 8]} /><Fabric c={i % 2 ? "#4f8a48" : "#5f9a50"} two /></mesh>)}</group>)}
      {[0, 2, 4].map((a) => <Ball key={a} at={[0.36 + Math.cos(a) * 0.13, 2.5, Math.sin(a) * 0.13]} r={0.1}><Wood color="#6b4b34" /></Ball>)}
    </group>
  );
}

/** Things that hang on a wall or stand at the edge, by name. `i` only varies them. */
export function Thing({ kind, i }: { kind: string; i: number }): React.ReactNode {
  switch (kind) {
    case "fridge": return (
      <group>
        <Box at={[0, 0.98, 0]} size={[0.92, 1.92, 0.74]} r={0.09}><Paint c={i % 2 ? "#c7675a" : "#7fb3ad"} /></Box>
        <Box at={[0, 1.36, 0.375]} size={[0.86, 0.02, 0.02]}><Iron /></Box>
        {[1.62, 0.95].map((y) => <Rod key={y} at={[-0.34, y, 0.41]} r={0.018} l={y > 1.5 ? 0.24 : 0.5}><Steel /></Rod>)}
        {([[0.12, 1.1, "#e6d36a"], [0.28, 0.9, "#f2ece0"], [0.05, 0.82, "#e88a78"]] as const).map(([x, y, c]) => <Box key={x} at={[x, y, 0.375]} size={[0.14, 0.16, 0.008]} turn={[0, 0, x - 0.1]}><Fabric c={c} /></Box>)}
        <Box at={[0, 2, 0]} size={[0.5, 0.12, 0.4]}><Wood /></Box>
      </group>
    );
    case "sink": return (
      <group>
        <Box at={[0, 0.42, 0]} size={[1.5, 0.84, 0.66]}><Wood color="#6f8f88" /></Box>
        {[-0.37, 0.37].map((x) => <React.Fragment key={x}><Box at={[x, 0.42, 0.335]} size={[0.66, 0.68, 0.03]}><Wood color="#86a69e" /></Box><Ball at={[x * 0.35, 0.5, 0.37]} r={0.025}><Brass /></Ball></React.Fragment>)}
        <Box at={[0, 0.88, 0]} size={[1.6, 0.07, 0.74]}><Clay c="#d9d2c4" /></Box>
        <Box at={[0.2, 0.92, 0.04]} size={[0.7, 0.03, 0.46]}><Steel /></Box>
        <Rod at={[0.2, 1.1, -0.24]} r={0.022} l={0.36}><Steel /></Rod><Rod at={[0.2, 1.27, -0.13]} r={0.02} l={0.24} turn={FRONT}><Steel /></Rod>
        {[0, 1, 2, 3].map((k) => <Rod key={k} at={[-0.45 + k * 0.03, 1.03, 0]} r={0.17} l={0.014} turn={[0, 0, 1.3 - k * 0.05]} sides={28}><Clay c="#efe9dc" /></Rod>)}
        <Box at={[0, 1.95, -0.2]} size={[1.5, 0.05, 0.28]}><Wood /></Box>
        {JARS.map((c, k) => <group key={c} position={[-0.55 + k * 0.27, 1.97, -0.2]}><Rod at={[0, 0.13, 0]} r={0.09} l={0.26}><Clay c={c} /></Rod><Rod at={[0, 0.28, 0]} r={0.095} l={0.04}><Brass /></Rod></group>)}
      </group>
    );
    case "sofa": return (
      <group>
        <Box at={[0, 0.3, 0]} size={[2, 0.36, 0.86]} r={0.08}><Fabric c="#8c4a42" /></Box>
        <Box at={[0, 0.74, -0.32]} size={[2, 0.72, 0.26]} r={0.1}><Fabric c="#8c4a42" /></Box>
        {[-1, 1].map((d) => <React.Fragment key={d}><Box at={[d * 0.98, 0.5, 0]} size={[0.24, 0.6, 0.88]} r={0.1}><Fabric c="#7a3c36" /></Box><Box at={[d * 0.44, 0.52, 0.06]} size={[0.84, 0.18, 0.7]} r={0.07}><Fabric c="#a55a4e" /></Box><Box at={[d * 0.62, 0.76, -0.08]} size={[0.38, 0.36, 0.14]} r={0.06} turn={[-0.2, 0, d * 0.2]}><Stuff of="knit" tile={2} color={d > 0 ? "#d6a13c" : "#4F7A72"} /></Box></React.Fragment>)}
      </group>
    );
    case "tv": return (
      <group>
        <Box at={[0, 0.28, 0]} size={[1.4, 0.5, 0.5]}><Wood color="#7a5236" /></Box>
        <Box at={[0, 0.98, 0]} size={[1.16, 0.86, 0.46]} r={0.07}><Wood color="#9a6c44" /></Box>
        <Box at={[-0.13, 1, 0.22]} size={[0.8, 0.66, 0.05]} r={0.02}><Paint c="#17181c" /></Box>
        <mesh position={[-0.13, 1, 0.25]}><planeGeometry args={[0.7, 0.54]} /><Lit c="#8fc4d8" power={0.9} /></mesh>
        {[-0.24, -0.1, 0.06].map((x, k) => <mesh key={x} position={[x, 0.98 + (k % 2) * 0.08, 0.253]}><circleGeometry args={[0.09, 20]} /><Lit c={["#e88a5a", "#f2d06a", "#6ac09a"][k]} power={1.2} /></mesh>)}
        {[1.14, 0.96].map((y) => <Rod key={y} at={[0.43, y, 0.25]} r={0.055} l={0.05} turn={FRONT}><Brass /></Rod>)}
        {[-0.35, 0.35].map((a) => <Rod key={a} at={[a * 0.6, 1.68, 0]} r={0.008} l={0.6} turn={[0, 0, -a * 1.4]} sides={6}><Steel /></Rod>)}
      </group>
    );
    case "bath": return (
      <group>
        <Turned at={[0, 0.16, 0]} profile={BASIN} scale={[1.05, 1.5, 0.56]}><Stuff of="plaster" tile={0.6} color="#f1ede4" side={DoubleSide} clearcoat={0.7} /></Turned>
        <Box at={[0, 0.55, 0]} size={[1.86, 0.04, 0.9]} r={0.02}><Paint c="#8fc6d2" shine={0.5} /></Box>
        {Array.from({ length: 12 }, (_, k) => <Ball key={k} at={[-0.8 + (k % 6) * 0.26, 0.6, k < 6 ? -0.15 : 0.16]} r={0.1 + (k % 3) * 0.03}><Stuff of="cotton" tile={2} color="#ffffff" /></Ball>)}
        <Rod at={[1.02, 1, -0.1]} r={0.025} l={1.9}><Steel /></Rod><Rod at={[0.86, 1.94, -0.1]} r={0.02} l={0.34} turn={SIDE}><Steel /></Rod><Turned at={[0.7, 1.82, -0.1]} profile={[[0.13, 0], [0.12, 0.03], [0.03, 0.1], [0, 0.11]]}><Steel /></Turned>
        <group position={[-0.5, 0.66, 0.12]}><Ball at={[0, 0.05, 0]} r={[0.12, 0.08, 0.08]}><Paint c="#f2c53a" /></Ball><Ball at={[0.09, 0.15, 0]} r={0.06}><Paint c="#f2c53a" /></Ball><Cone at={[0.17, 0.15, 0]} r={0.025} h={0.06} turn={[0, 0, -Math.PI / 2]}><Paint c="#e0702c" /></Cone></group>
      </group>
    );
    case "mirror": return (
      <group>
        <Box at={[0, 1.1, 0]} size={[0.95, 2, 0.09]} r={0.04} turn={[-0.06, 0, 0]}><Brass /></Box>
        <Box at={[0, 1.1, 0.045]} size={[0.8, 1.84, 0.03]} turn={[-0.06, 0, 0]}><meshStandardMaterial color="#c9d6de" metalness={1} roughness={0.08} /></Box>
        {[-0.4, 0.4].map((x) => <Rod key={x} at={[x, 0.5, -0.2]} r={0.025} l={1.1} turn={[0.3, 0, 0]}><Wood /></Rod>)}
      </group>
    );
    case "barrels": return <>{([[-0.38, 0, 0], [0.36, 0, 0.08], [0, 0.8, 0.02]] as V3[]).map((at, k) => <group key={k} position={at}><Turned profile={BARREL}><Wood color={k === 1 ? "#8a5a38" : "#9c6a44"} /></Turned>{[0.13, 0.4, 0.67].map((y) => <mesh key={y} castShadow position={[0, y, 0]} rotation={FRONT}><torusGeometry args={[y === 0.4 ? 0.332 : 0.296, 0.014, 8, 36]} /><Iron /></mesh>)}</group>)}</>;
    case "crates": return <>{([[-0.4, 0.3, 0, 0.6], [0.36, 0.27, 0.06, 0.54], [-0.14, 0.82, 0, 0.44]] as const).map(([x, y, z, s], k) => <group key={k} position={[x, y, z]} rotation={[0, k * 0.4 - 0.2, 0]}><Box size={[s, s, s]}><Wood color="#a87a4c" /></Box>{[-1, 1].flatMap((a) => [<Box key={`h${a}`} at={[0, a * s * 0.43, s / 2]} size={[s, s * 0.13, 0.03]}><Wood color="#c49660" /></Box>, <Box key={`v${a}`} at={[a * s * 0.43, 0, s / 2]} size={[s * 0.13, s, 0.03]}><Wood color="#c49660" /></Box>])}</group>)}</>;
    case "campfire": return (
      <group>
        {Array.from({ length: 9 }, (_, k) => <Ball key={k} at={[Math.cos(k * 0.7) * 0.46, 0.06, Math.sin(k * 0.7) * 0.46]} r={[0.13, 0.1, 0.12]}><Stuff of="cotton" color="#7d7a76" roughness={1} /></Ball>)}
        {[0, 1, 2, 3].map((k) => <Rod key={k} at={[Math.cos(k * 1.57) * 0.12, 0.2, Math.sin(k * 1.57) * 0.12]} r={0.05} l={0.6} turn={[Math.sin(k * 1.57) * -0.7, 0, Math.cos(k * 1.57) * 0.7]} sides={9}><Wood color="#4c3323" /></Rod>)}
        {([[0, 0.42, 0.15, 0.5], [0.1, 0.32, 0.1, 0.32], [-0.1, 0.34, 0.1, 0.36]] as const).map(([x, y, r, h], k) => <Cone key={k} at={[x, y, 0]} r={r} h={h} sides={10}><Lit c={["#ff7a24", "#ffc04a", "#ff9a34"][k]} power={3.4} /></Cone>)}
        <pointLight position={[0, 0.8, 0.3]} color="#ff8f3c" intensity={9} distance={5.5} decay={2} />
      </group>
    );
    case "tent": return (
      <group>
        {[-1, 1].map((d) => <Box key={d} at={[d * 0.5, 0.72, 0]} size={[0.05, 1.75, 1.5]} turn={[0, 0, d * 0.6]}><Fabric c={i % 2 ? "#4f7f86" : "#c77b3c"} two /></Box>)}
        <mesh position={[0, 0.62, 0.55]} rotation={[0, 0, Math.PI / 2]}><circleGeometry args={[0.72, 3]} /><meshStandardMaterial color="#1b1410" side={DoubleSide} /></mesh>
        <Rod at={[0, 1.44, 0]} r={0.025} l={1.7} turn={FRONT}><Wood /></Rod><Bulb at={[0, 1.05, 0.6]} size={0.05} power={6} />
      </group>
    );
    case "hut": return (
      <group>
        <Rod at={[0, 0.62, 0]} r={0.98} l={1.24} sides={28}><Clay c="#c08c5c" /></Rod>
        <Rod at={[0, 0.12, 0]} r={1} l={0.24} sides={28}><Clay c="#8a4a30" /></Rod>
        <Cone at={[0, 1.72, 0]} r={1.38} h={1.12} sides={22}><Stuff of="knit" tile={3} color="#b8924e" bump={2} /></Cone>
        <Box at={[0, 0.5, 0.95]} size={[0.5, 1, 0.1]}><Wood color="#5b3a24" /></Box>
        <mesh position={[0.52, 0.76, 0.84]} rotation={[0, 0.55, 0]}><planeGeometry args={[0.28, 0.28]} /><meshBasicMaterial map={lampGlow()} /></mesh>
        {[-0.5, -0.35, -0.2].map((x) => <Ball key={x} at={[x - 0.1, 0.3, 0.95 - (0.5 + x) * -0.02]} r={[0.05, 0.05, 0.02]}><Clay c="#f1e6d0" /></Ball>)}
      </group>
    );
    case "cactus": return <group>{([[0, 0.7, 1.4, 0.19], [-0.36, 0.86, 0.6, 0.11], [0.36, 1.08, 0.6, 0.11]] as const).map(([x, y, l, r]) => <mesh key={x} castShadow position={[x, y, 0]}><capsuleGeometry args={[r, l - r, 8, 14]} /><Stuff of="knit" tile={3} color="#5b8a55" bump={1.6} /></mesh>)}{[[-0.2, 0.62], [0.2, 0.84]].map(([x, y]) => <Rod key={x} at={[x, y, 0]} r={0.1} l={0.34} turn={SIDE}><Stuff of="knit" tile={3} color="#5b8a55" /></Rod>)}<Ball at={[0, 1.5, 0]} r={0.08}><Fabric c="#e0607a" /></Ball></group>;
    case "palm": return <Palm />;
    case "umbrella": return <group rotation={[0, 0, 0.12]}><Rod at={[0, 1.05, 0]} r={0.03} l={2.1}><Wood color="#d8c6a0" /></Rod>{Array.from({ length: 10 }, (_, k) => <mesh key={k} castShadow position={[0, 1.95, 0]}><coneGeometry args={[1.15, 0.5, 3, 1, true, k * 0.6283, 0.6283]} /><Fabric c={k % 2 ? "#f3ead6" : "#d8574a"} two /></mesh>)}<Box at={[0.7, 0.16, 0.3]} size={[0.5, 0.06, 1.2]} turn={[0.12, 0.3, 0]}><Fabric c="#4f9aa0" /></Box></group>;
    case "fountain": return (
      <group>
        <Turned profile={BASIN}><Clay c="#cfc4b0" two /></Turned><Rod at={[0, 0.24, 0]} r={0.94} l={0.03} sides={36}><Paint c="#6fb4c4" shine={0.6} /></Rod>
        <Rod at={[0, 0.62, 0]} r={0.12} r2={0.09} l={0.8}><Clay c="#cfc4b0" /></Rod><Turned at={[0, 1, 0]} profile={BASIN} scale={0.46}><Clay c="#cfc4b0" two /></Turned><Rod at={[0, 1.3, 0]} r={0.05} l={0.36}><Clay c="#cfc4b0" /></Rod>
        {Array.from({ length: 10 }, (_, k) => <mesh key={k} position={[Math.cos(k * 0.628) * 0.24, 1.42, Math.sin(k * 0.628) * 0.24]} rotation={[0, -k * 0.628, 0]}><torusGeometry args={[0.24, 0.014, 6, 16, Math.PI]} /><meshPhysicalMaterial transparent opacity={0.5} color="#d9f3fa" roughness={0.05} /></mesh>)}
      </group>
    );
    case "graves": return <>{([[-0.6, 0.1, -0.1, 0.9], [0.15, 0, 0.07, 1.1], [0.8, 0.2, -0.05, 0.75]] as const).map(([x, z, a, h]) => <group key={x} position={[x, 0, z]} rotation={[0, 0, a]}><Box at={[0, h * 0.36, 0]} size={[0.52, h * 0.72, 0.14]}><Clay c="#8b9088" /></Box><Rod at={[0, h * 0.72, 0]} r={0.26} l={0.14} turn={FRONT} sides={28}><Clay c="#8b9088" /></Rod><Box at={[0, h * 0.66, 0.08]} size={[0.3, 0.03, 0.02]}><Iron /></Box><Box at={[0, h * 0.55, 0.08]} size={[0.22, 0.03, 0.02]}><Iron /></Box></group>)}</>;
    case "candles": return <group>{([[-0.3, 0.9], [0, 1.25], [0.3, 1]] as const).map(([x, h]) => <group key={x} position={[x, 0, Math.abs(x)]}><Rod at={[0, 0.03, 0]} r={0.16} l={0.05}><Iron /></Rod><Rod at={[0, h / 2, 0]} r={0.02} l={h}><Iron /></Rod><Rod at={[0, h + 0.01, 0]} r={0.09} l={0.02}><Brass /></Rod><Rod at={[0, h + 0.14, 0]} r={0.045} l={0.24}><Clay c="#efe4cc" /></Rod><Flame at={[0, h + 0.32, 0]} s={1.4} /></group>)}<pointLight position={[0, 1.6, 0.3]} color="#ffac52" intensity={5} distance={4.5} decay={2} /></group>;
    case "coral": return <Coral i={i} />;
    case "chest": return (
      <group>
        <Box at={[0, 0.3, 0]} size={[1.1, 0.56, 0.66]}><Wood color="#80502e" /></Box><Rod at={[0, 0.78, -0.28]} r={0.33} l={1.1} turn={[-0.9, 0, Math.PI / 2]} sides={24}><Wood color="#80502e" /></Rod>
        {[-0.4, 0, 0.4].map((x) => <Box key={x} at={[x, 0.3, 0]} size={[0.07, 0.58, 0.69]}><Brass /></Box>)}
        {Array.from({ length: 18 }, (_, k) => <Rod key={k} at={[-0.42 + (k % 6) * 0.17, 0.6 + (k % 3) * 0.03, 0.02 + Math.floor(k / 6) * 0.11]} r={0.08} l={0.02} turn={[k, 0, k * 1.3]} sides={16}><Brass /></Rod>)}
      </group>
    );
    case "postbox": return <group><Rod at={[0, 0.08, 0]} r={0.36} l={0.16}><Paint c="#1c1a1c" /></Rod><Rod at={[0, 0.78, 0]} r={0.3} l={1.3} sides={32}><Paint c="#b8261f" /></Rod><Rod at={[0, 1.47, 0]} r={0.36} l={0.08} sides={32}><Paint c="#b8261f" /></Rod><Turned at={[0, 1.5, 0]} profile={[[0.33, 0], [0.24, 0.12], [0.08, 0.18], [0, 0.2]]}><Paint c="#b8261f" /></Turned><Box at={[0, 1.18, 0.29]} size={[0.34, 0.06, 0.06]}><Paint c="#17090a" /></Box><Box at={[0, 0.8, 0.29]} size={[0.24, 0.3, 0.03]}><Clay c="#efe6d2" /></Box></group>;
    case "cell": return <group><Box at={[0, 1.2, -0.35]} size={[2.1, 2.4, 0.06]}><Clay c="#3a3733" /></Box>{Array.from({ length: 11 }, (_, k) => <Rod key={k} at={[-1 + k * 0.2, 1.2, 0.2]} r={0.025} l={2.35} sides={10}><Iron /></Rod>)}{[0.05, 1.2, 2.38].map((y) => <Box key={y} at={[0, y, 0.2]} size={[2.16, 0.08, 0.08]}><Iron /></Box>)}<Box at={[0.42, 1.1, 0.27]} size={[0.16, 0.22, 0.08]}><Brass /></Box><Box at={[-0.2, 0.38, -0.1]} size={[1.4, 0.07, 0.4]}><Wood /></Box></group>;
    case "speakers": return <>{[0, 1].map((k) => <group key={k} position={[0, 0.55 + k * 1.02, 0]}><Box size={[0.86, 1, 0.62]} r={0.04}><Paint c="#22232a" /></Box>{([[-0.16, 0.27], [0.27, 0.13]] as const).map(([y, r]) => <group key={y} position={[0, y, 0.32]}><mesh><torusGeometry args={[r, 0.025, 10, 32]} /><Steel /></mesh><mesh><circleGeometry args={[r, 32]} /><meshStandardMaterial color="#101014" roughness={0.6} /></mesh><Ball at={[0, 0, 0.01]} r={[r * 0.35, r * 0.35, 0.04]}><Paint c="#3a3b44" /></Ball></group>)}</group>)}</>;
    case "drums": return <group>{([[0, 0.42, 0.1, 0.42, 0.46, 1], [-0.6, 0.62, 0.05, 0.22, 0.26, 0], [0.6, 0.62, 0.05, 0.22, 0.26, 0], [-0.24, 1.02, -0.12, 0.17, 0.2, 0], [0.24, 1.02, -0.12, 0.17, 0.2, 0]] as const).map(([x, y, z, r, l, up], k) => <group key={k} position={[x, y, z]} rotation={up ? FRONT : [0.35, 0, 0]}><Rod r={r} l={l} sides={32}><Paint c="#a02a30" /></Rod><Rod at={[0, l / 2, 0]} r={r * 0.97} l={0.02} sides={32}><Clay c="#f0e8d8" /></Rod>{[-1, 1].map((d) => <mesh key={d} position={[0, (d * l) / 2, 0]} rotation={FRONT}><torusGeometry args={[r, 0.016, 8, 32]} /><Steel /></mesh>)}</group>)}{[-0.95, 0.95].map((x) => <group key={x}><Rod at={[x, 0.65, -0.1]} r={0.014} l={1.3}><Steel /></Rod><Turned at={[x, 1.3, -0.1]} turn={[0.2, 0, x * 0.15]} profile={[[0.3, 0], [0.08, 0.03], [0.04, 0.06], [0, 0.06]]}><Brass /></Turned></group>)}</group>;
    case "mast": return (
      <group>
        <Rod at={[0, 2.1, 0]} r={0.12} r2={0.08} l={4.2}><Wood color="#7a5438" /></Rod>
        {([[3.35, 2.1, 1.05], [1.95, 2.9, 1.35]] as const).map(([y, w, h]) => <group key={y} position={[0, y, 0.1]}><Rod at={[0, h / 2, 0]} r={0.045} l={w + 0.3} turn={SIDE}><Wood /></Rod><mesh castShadow receiveShadow position={[0, 0, -0.42]} rotation={[0, -0.72, 0]}><cylinderGeometry args={[w * 0.75, w * 0.8, h, 24, 1, true, 0, 1.44]} /><Fabric c="#efe3c8" two /></mesh></group>)}
        <mesh castShadow position={[0.36, 4.12, 0]}><planeGeometry args={[0.62, 0.38]} /><Fabric c="#1b1a1e" two /></mesh><Ball at={[0.36, 4.15, 0.02]} r={[0.08, 0.08, 0.01]}><Clay c="#f1ede4" /></Ball>
        {[-1, 1].map((d) => <Rod key={d} at={[d * 0.95, 1.9, 0]} r={0.012} l={4.2} turn={[0, 0, d * 0.45]} sides={6}><Wood color="#c9b48a" /></Rod>)}
      </group>
    );
    case "plane": return (
      <group position={[0, 1.15, -3.4]} rotation={[0, -0.35, 0]} scale={1.25}>
        <mesh castShadow rotation={SIDE}><capsuleGeometry args={[0.52, 4.6, 14, 32]} /><Paint c="#eef1f2" /></mesh>
        <Box at={[0, -0.02, 0]} size={[4.9, 0.1, 1.07]} r={0.04}><Paint c="#c4392f" /></Box>
        {Array.from({ length: 11 }, (_, k) => <mesh key={k} position={[-2 + k * 0.38, 0.17, 0.5]} rotation={[-0.3, 0, 0]}><circleGeometry args={[0.075, 16]} /><meshStandardMaterial color="#243544" roughness={0.1} metalness={0.6} /></mesh>)}
        <Box at={[0.2, -0.14, 0.95]} size={[0.9, 0.07, 2]} turn={[0.05, -0.4, 0]}><Paint c="#d5dadd" /></Box><Box at={[-2.6, 0.75, 0]} size={[0.6, 1.1, 0.07]} turn={[0, 0, 0.45]}><Paint c="#c4392f" /></Box>
        <Rod at={[0.35, -0.42, 1.1]} r={0.2} l={0.6} turn={SIDE}><Steel /></Rod>{[1.7, -0.7].map((x) => <Wheel key={x} at={[x, -0.78, 0.2]} r={0.13} />)}
      </group>
    );
    case "machine": return (
      <group>
        <Box at={[0, 0.5, 0]} size={[2.2, 1, 0.8]} r={0.05}><Paint c="#4f6f70" /></Box><Rod at={[-0.62, 1.38, 0]} r={0.36} l={0.8}><Paint c="#a8612f" /></Rod><Turned at={[-0.62, 1.78, 0]} profile={[[0.36, 0], [0.26, 0.16], [0.08, 0.24], [0, 0.25]]}><Brass /></Turned>
        {([[0.18, 0.62, 0.3, 12], [0.7, 0.72, 0.2, 9], [0.62, 0.32, 0.17, 8]] as const).map(([x, y, r, n]) => <group key={x} position={[x, y, 0.45]}><Rod r={r} l={0.08} turn={FRONT} sides={28}><Brass /></Rod>{Array.from({ length: n }, (_, k) => <Box key={k} at={[Math.cos((k / n) * 6.283) * r, Math.sin((k / n) * 6.283) * r, 0]} size={[0.09, 0.09, 0.08]} turn={[0, 0, (k / n) * 6.283]}><Brass /></Box>)}<Rod at={[0, 0, 0.05]} r={r * 0.3} l={0.05} turn={FRONT}><Iron /></Rod></group>)}
        {[-0.85, -0.6].map((x) => <group key={x} position={[x, 0.68, 0.42]}><Rod r={0.1} l={0.04} turn={FRONT}><Clay c="#efe6d2" /></Rod><Box at={[0.02, 0.02, 0.03]} size={[0.09, 0.012, 0.01]} turn={[0, 0, 0.7]}><Paint c="#a02a30" /></Box></group>)}
        <Rod at={[0.6, 1.5, -0.1]} r={0.08} l={1}><Iron /></Rod><Rod at={[0.1, 1.95, -0.1]} r={0.08} l={1.1} turn={SIDE}><Iron /></Rod>{[0, 1, 2].map((k) => <Bulb key={k} at={[0.86 + k * 0.1, 1.06, 0.25]} size={0.035} power={4} color={["#54D6A5", "#FFCA58", "#E4414C"][k]} />)}
      </group>
    );
    case "portraits": return <group position={[0, 0.5, -0.72]}>{([[-0.62, 1.5, 0.75, 1], [0.35, 1.7, 0.6, 0.8], [0.42, 0.85, 0.7, 0.55]] as const).map(([x, y, w, h], k) => <group key={k} position={[x, y, 0]} rotation={[0, 0, k === 1 ? 0.06 : 0]}><Box size={[w + 0.14, h + 0.14, 0.07]}><Brass /></Box><Box at={[0, 0, 0.03]} size={[w, h, 0.03]}><Fabric c={["#3d4f56", "#5b2f30", "#4a4a30"][k]} /></Box><Ball at={[0, h * 0.1, 0.05]} r={[h * 0.15, h * 0.19, 0.02]}><Clay c="#b98660" /></Ball><Ball at={[0, -h * 0.28, 0.05]} r={[h * 0.3, h * 0.2, 0.02]}><Fabric c={["#8c2f38", "#d6a13c", "#4F7A72"][k]} /></Ball></group>)}</group>;
    case "snowman": return <group>{([[0.38, 0.48], [1, 0.34], [1.46, 0.24]] as const).map(([y, r]) => <Ball key={y} at={[0, y, 0]} r={r}><Stuff of="cotton" tile={2} color="#f6fafc" /></Ball>)}{[-0.08, 0.08].map((x) => <Ball key={x} at={[x, 1.52, 0.21]} r={0.028}><Paint c="#141414" /></Ball>)}<Cone at={[0, 1.45, 0.32]} r={0.04} h={0.24} turn={FRONT}><Paint c="#e07a2c" /></Cone><mesh castShadow position={[0, 1.25, 0]} rotation={FRONT}><torusGeometry args={[0.24, 0.06, 12, 30]} /><Stuff of="knit" tile={3} color="#c4392f" /></mesh><Rod at={[0, 1.68, 0]} r={0.27} l={0.03}><Paint c="#1c1a20" /></Rod><Rod at={[0, 1.82, 0]} r={0.17} l={0.28}><Paint c="#1c1a20" /></Rod>{[-1, 1].map((d) => <Rod key={d} at={[d * 0.55, 1.12, 0]} r={0.018} l={0.6} turn={[0, 0, d * -1.1]} sides={7}><Wood color="#4c3323" /></Rod>)}</group>;
    case "hay": return <>{([[-0.42, 0.36, 0], [0.5, 0.36, 0.05], [0.05, 1.02, 0]] as V3[]).map((at, k) => <group key={k} position={at} rotation={[0, k * 0.3, 0]}><Rod r={0.36} l={0.8} turn={k === 1 ? FRONT : SIDE} sides={28}><Stuff of="knit" tile={3} color="#d0a84e" bump={1.8} /></Rod></group>)}</>;
    case "fence": return <group>{[-0.9, -0.3, 0.3, 0.9].map((x, k) => <Box key={x} at={[x, 0.45, 0]} size={[0.11, 0.9 + (k % 2) * 0.08, 0.07]}><Wood color="#c9a878" /></Box>)}{[0.3, 0.66].map((y) => <Box key={y} at={[0, y, 0.05]} size={[2.1, 0.09, 0.04]} turn={[0, 0, y > 0.5 ? 0.02 : -0.015]}><Wood color="#b8946a" /></Box>)}</group>;
    case "weights": return <group><Box at={[0, 0.42, 0]} size={[1.7, 0.08, 0.42]}><Iron /></Box><Box at={[0, 0.85, -0.12]} size={[1.7, 0.08, 0.42]}><Iron /></Box>{[-0.8, 0.8].map((x) => <Box key={x} at={[x, 0.5, -0.05]} size={[0.08, 1, 0.5]}><Paint c="#c4392f" /></Box>)}{[0.56, 0.99].flatMap((y, r) => [-0.5, 0, 0.5].map((x) => <group key={`${y}${x}`} position={[x, y, r ? -0.12 : 0]}><Rod r={0.025} l={0.34} turn={SIDE}><Steel /></Rod>{[-0.14, 0.14].map((d) => <Rod key={d} at={[d, 0, 0]} r={0.11 - r * 0.02} l={0.1} turn={SIDE} sides={10}><Paint c="#26272e" /></Rod>)}</group>))}</group>;
    case "counter": return <group><Box at={[0, 0.55, 0]} size={[2.3, 1.1, 0.62]}><Wood color="#94633f" tile={0.7} /></Box><Box at={[0, 1.13, 0]} size={[2.45, 0.07, 0.76]}><Clay c="#d9cdb8" /></Box>{[-0.72, 0, 0.72].map((x) => <Box key={x} at={[x, 0.56, 0.32]} size={[0.6, 0.76, 0.03]}><Wood color="#ad7a50" /></Box>)}<Turned at={[0.7, 1.17, 0.08]} profile={[[0.14, 0], [0.13, 0.03], [0.1, 0.09], [0.03, 0.12], [0, 0.125]]}><Brass /></Turned><Box at={[-0.6, 1.3, -0.05]} size={[0.5, 0.3, 0.34]} r={0.03}><Paint c="#6d7f74" /></Box><Box at={[-0.6, 1.5, -0.12]} size={[0.34, 0.16, 0.06]}><Paint c="#26272e" /></Box>{[0.02, 0.06, 0.1].map((y, k) => <Box key={y} at={[0.1, 1.17 + y, 0.05]} size={[0.34, 0.03, 0.24]} turn={[0, k * 0.2, 0]}><Fabric c={["#efe6d2", "#d8b98a", "#c96a58"][k]} /></Box>)}</group>;
    case "wickets": return <group>{[-0.16, 0, 0.16].map((x) => <Rod key={x} at={[x, 0.55, 0]} r={0.03} l={1.1}><Wood color="#e6cf9c" /></Rod>)}{[-0.08, 0.08].map((x) => <Rod key={x} at={[x, 1.12, 0]} r={0.018} l={0.15} turn={SIDE}><Wood color="#c4392f" /></Rod>)}<Box at={[0.62, 0.48, 0.05]} size={[0.17, 0.66, 0.06]} turn={[0, 0, -0.35]}><Wood color="#dcbc82" /></Box><Rod at={[0.79, 0.95, 0.05]} r={0.025} l={0.34} turn={[0, 0, -0.35]}><Fabric c="#26272e" /></Rod><Ball at={[-0.5, 0.08, 0.2]} r={0.08}><Paint c="#a5262a" /></Ball></group>;
    case "mandap": return (
      <group>
        <Box at={[0, 0.1, 0]} size={[2.9, 0.2, 1.7]}><Fabric c="#a51f34" /></Box>
        {[-1.25, 1.25].flatMap((x) => [-0.65, 0.65].map((z) => <group key={`${x}${z}`} position={[x, 0, z]}><Rod at={[0, 1.35, 0]} r={0.07} l={2.3}><Brass /></Rod>{Array.from({ length: 9 }, (_, k) => <Ball key={k} at={[Math.cos(k * 1.5) * 0.09, 0.35 + k * 0.25, Math.sin(k * 1.5) * 0.09]} r={0.085}><Stuff of="cotton" color={k % 2 ? "#e88a2c" : "#f0c23c"} /></Ball>)}</group>))}
        <mesh castShadow position={[0, 2.5, 0]} scale={[1.45, 0.85, 0.85]}><sphereGeometry args={[1, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2]} /><Fabric c="#c4304a" two /></mesh><Turned at={[0, 3.32, 0]} profile={[[0.05, 0], [0.13, 0.1], [0.04, 0.2], [0, 0.34]]}><Brass /></Turned>
        {Array.from({ length: 15 }, (_, k) => <Ball key={k} at={[-1.25 + k * 0.179, 2.42 - Math.sin((k / 14) * Math.PI * 3) ** 2 * 0.25, 0.72]} r={0.08}><Stuff of="cotton" color={k % 2 ? "#e88a2c" : "#f0c23c"} /></Ball>)}
        <Rod at={[0, 0.3, 0.1]} r={0.24} r2={0.32} l={0.2}><Brass /></Rod><Cone at={[0, 0.58, 0.1]} r={0.13} h={0.4}><Lit c="#ff8a30" power={3} /></Cone><pointLight position={[0, 1.2, 0.9]} color="#ffa04c" intensity={7} distance={5} decay={2} />
      </group>
    );
    case "rocket": return <group><Turned at={[0, 0.45, 0]} profile={[[0, 0], [0.3, 0], [0.42, 0.5], [0.42, 1.3], [0.3, 1.9], [0.12, 2.3], [0, 2.42]]}><Paint c="#e9e6df" /></Turned><Turned at={[0, 2.34, 0]} profile={[[0.304, 0], [0.12, 0.415], [0, 0.535]]}><Paint c="#d0402f" /></Turned>{[0, 2.094, 4.189].map((a) => <group key={a} rotation={[0, a, 0]}><Box at={[0.5, 0.55, 0]} size={[0.36, 0.9, 0.06]} turn={[0, 0, 0.3]}><Paint c="#d0402f" /></Box></group>)}<group position={[0, 1.65, 0.4]}><Rod r={0.17} l={0.06} turn={FRONT}><Brass /></Rod><mesh position={[0, 0, 0.035]}><circleGeometry args={[0.13, 24]} /><Lit c="#7fd0e8" power={0.8} /></mesh></group><Rod at={[0, 0.35, 0]} r={0.26} r2={0.18} l={0.24}><Iron /></Rod></group>;
    default: return null;
  }
}
