"use client";

import React, { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Color, DoubleSide, type Group } from "three";
import { Look, wetGround } from "./look";
import { Cables, City } from "./rooms";
import { Over, Small } from "./small";
import { Box, Brass, Bulb, Ground, Iron, JOINT, LampPost, Merged, PendantLamp, Curtain, Footlights, Rainfall, Rod, Sky, Stuff, Trunk, WARM } from "./props";
import { THEME_PALETTES } from "./reveal";
import { NightLight } from "./station";
import { lampGlow } from "./textures";
import type { LightingTheme } from "@/lib/types";

const FLOORS = [0];

/** `light` replaces the night, and `open` leaves the theatre curtains out. */
export function Shell({ lighting, still, set, sig, light, open, day, floors = FLOORS, view, aperture, children }: { lighting: LightingTheme; still: boolean; set: React.ReactNode; sig?: string; light?: React.ReactNode; open?: boolean; day?: boolean; floors?: number[]; view?: { aim: number }; aperture?: number; children: React.ReactNode }) {
  return (
    <>
      {light ?? <NightLight palette={THEME_PALETTES[lighting]} />}
      <Merged sig={sig}>
        {!open && <><Curtain /><Footlights /></>}
        {set}
      </Merged>
      {children}
      <OrbitControls makeDefault enablePan={false} minDistance={3} maxDistance={22} minPolarAngle={Math.PI / 6} maxPolarAngle={view ? 1.53 : Math.PI / 2.2} minAzimuthAngle={-Math.PI / 3} maxAzimuthAngle={Math.PI / 3} target={[0, view?.aim ?? 1.2, 0]} />
      <Look floors={floors} aperture={aperture} still={still} grade={day ? `#${new Color(THEME_PALETTES[lighting].key).lerp(new Color("#ffffff"), 0.8).getHexString()}` : THEME_PALETTES[lighting].key} />
    </>
  );
}

/** x, height, wall, is the wall bare brick */
const HOUSES: [number, number, string, boolean][] = [
  [-4.7, 2.7, "#B0715A", false], [-2.7, 3.5, "#6E8F88", false], [-0.6, 2.5, "#ffffff", true], [1.4, 3.2, "#C2A56C", false], [3.5, 2.7, "#A9707C", false], [5.5, 3.4, "#7B90A8", false],
];

export function Houses() {
  return (
    <>
      {HOUSES.map(([x, h, wall, brick], i) => (
        <group key={x} position={[x, 0, -3.35]}>
          <Box at={[0, h / 2, 0]} size={[1.98, h, 0.7]}><Stuff of={brick ? "brick" : "plaster"} tile={brick ? 0.6 : 0.42} color={wall} /></Box>
          <Box at={[0, h + 0.04, 0.05]} size={[2.1, 0.1, 0.9]}><Stuff of="plaster" tile={0.6} color="#a59a88" /></Box>
          {[1.6, 2.5].map((y) => y < h - 0.4 && [-0.45, 0.45].map((dx) => <Window key={`${y}${dx}`} at={[dx, y, 0.36]} lit={(i * 3 + (dx > 0 ? 1 : 0) + (y > 2 ? 2 : 0)) % 4 !== 1} />))}
          <Shop lit={i % 2 === 0} />
          <Rod at={[0.93, h / 2, 0.4]} r={0.03} l={h} sides={10}><Iron /></Rod>
        </group>
      ))}
    </>
  );
}

export function StreetSet({ lighting, rain, still, children }: { lighting: LightingTheme; rain: number; still: boolean; children: React.ReactNode }) {
  return (
    <Shell lighting={lighting} still={still} set={<>
      <Ground height={0} thick={0.7} size={[13.6, 8.2]} at={[0, 0]} color="#77757c" tile={0.3} />
      <Sky />
      <Box at={[0, 0.05, -2.75]} size={[13.6, 0.12, 0.7]}><Stuff of="plaster" tile={0.8} color="#7d7a78" /></Box>
      <Houses />
      <City night glow={1} wall="#8a7f86" from={-6.5} low /><Cables y={3.3} z={-2.4} />
      <group position={[-3.5, 0, -1.9]}><Small kind="bicycle" i={0} /></group><group position={[2, 0.1, -2.3]}><Small kind="fruit" i={0} /></group><group position={[-1.7, 0.1, -2.35]}><Small kind="cups" i={0} /></group><group position={[5.4, 0, 1]}><Small kind="papers" i={0} /></group><Over kind="puddles" open night />
      <LampPost at={[-4.7, 0, 0.5]} power={18} /><LampPost at={[5.7, 0, -2.3]} power={14} />
      <group position={[4.45, 0, -1.25]} rotation={[0, -0.55, 0]}><Autorickshaw /></group>
    </>}>
      <Rainfall amount={() => rain} still={still} />
      {children}
    </Shell>
  );
}

export function Window({ at, lit, sky }: { at: [number, number, number]; lit: boolean; sky?: string }) {
  return (
    <group position={at}>
      <mesh><planeGeometry args={[0.4, 0.56]} />{sky ? <meshBasicMaterial color={sky} /> : <meshBasicMaterial map={lampGlow()} color={lit ? "#d8c0a8" : "#14161f"} />}</mesh>
      <mesh position={[0, 0, 0.012]}><planeGeometry args={[0.4, 0.56]} /><meshPhysicalMaterial transparent opacity={0.2} roughness={0.05} color="#9fb4d8" /></mesh>
      {[-0.2, 0, 0.2].map((x) => <Box key={x} at={[x, 0, 0.025]} size={[0.03, 0.6, 0.03]}><Stuff of="planks" color="#4c4038" /></Box>)}
      {[-0.29, 0.1, 0.29].map((y) => <Box key={y} at={[0, y, 0.025]} size={[0.43, 0.03, 0.03]}><Stuff of="planks" color="#4c4038" /></Box>)}
      {[-0.31, 0.31].map((x) => <Box key={x} at={[x, 0, 0.05]} size={[0.2, 0.58, 0.02]} turn={[0, x > 0 ? -0.35 : 0.35, 0]}><Stuff of="planks" tile={2.4} color="#5d7a70" /></Box>)}
      <Box at={[0, -0.33, 0.06]} size={[0.56, 0.05, 0.14]}><Stuff of="plaster" color="#a59a88" /></Box>
    </group>
  );
}

/** Ground floor: a lit doorway, or a closed rolling shutter. */
function Shop({ lit }: { lit: boolean }) {
  return (
    <group position={[0, 0.1, 0.36]}>
      {lit ? (
        <>
          <mesh position={[0, 0.48, 0]}><planeGeometry args={[1.3, 0.95]} /><meshBasicMaterial map={lampGlow()} /></mesh>
          {[-0.4, 0, 0.42].map((x, i) => <Rod key={x} at={[x, 0.12 + i * 0.03, 0.09]} r={0.1} l={0.24 + i * 0.06}><Stuff of="cloth" color={["#a88a5a", "#7c5a3c", "#8f8a72"][i]} /></Rod>)}
          <pointLight position={[0, 0.7, 0.5]} color={WARM} intensity={2.6} distance={3} decay={2} />
        </>
      ) : Array.from({ length: 12 }, (_, i) => <Rod key={i} at={[0, 0.05 + i * 0.08, 0]} r={0.042} l={1.3} turn={[0, 0, Math.PI / 2]} sides={10}><Stuff of="iron" tile={1.2} color="#d4cfc8" metalness={0.75} /></Rod>)}
      <Box at={[0, 1.06, 0.24]} size={[1.6, 0.025, 0.6]} turn={[0.28, 0, 0]}><Stuff of="iron" tile={0.9} color={lit ? "#d98a72" : "#c9c4bc"} metalness={0.6} /></Box>
    </group>
  );
}

export function Autorickshaw({ lamp = true }: { lamp?: boolean }) {
  const yellow = <Stuff of="paint" color="#D9A520" clearcoat={0.4} />, green = <Stuff of="paint" color="#2E6B40" clearcoat={0.4} />;
  return (
    <group>
      <Box at={[-0.1, 0.5, 0]} size={[1.25, 0.42, 0.88]} r={0.1}>{green}</Box>
      <Box at={[0.62, 0.56, 0]} size={[0.34, 0.5, 0.6]} r={0.12}>{yellow}</Box>
      <Box at={[-0.06, 1.26, 0]} size={[1.36, 0.12, 0.96]} r={0.06}>{yellow}</Box>
      <Box at={[-0.68, 0.96, 0]} size={[0.07, 0.6, 0.9]} r={0.03}>{yellow}</Box>
      {[0.42, -0.42].map((z) => <Rod key={z} at={[0.52, 1, z * 0.86]} r={0.018} l={0.56} turn={[0, 0, 0.2]} sides={8}><Iron /></Rod>)}
      <mesh position={[0.56, 1.02, 0]} rotation={[0, Math.PI / 2, 0]}><planeGeometry args={[0.72, 0.42]} /><meshPhysicalMaterial transparent opacity={0.22} roughness={0.04} clearcoat={1} color="#b8cbe6" side={DoubleSide} /></mesh>
      <Box at={[-0.42, 0.78, 0]} size={[0.4, 0.14, 0.78]} r={0.05}><Stuff of="cloth" color="#5b2620" /></Box>
      <Rod at={[0.81, 0.62, 0]} r={0.085} l={0.05} turn={[0, 0, Math.PI / 2]}><Brass /></Rod>
      <mesh position={[0.84, 0.62, 0]} rotation={[0, Math.PI / 2, 0]}><circleGeometry args={[0.07, 24]} /><meshStandardMaterial color="#201208" emissive="#ffd9a0" emissiveIntensity={6} /></mesh>
      {lamp && <pointLight position={[1.15, 0.6, 0]} color="#ffd9a0" intensity={2} distance={2.6} decay={2} />}
      {[[-0.5, 0.42], [-0.5, -0.42], [0.62, 0]].map(([x, z]) => (
        <group key={`${x}${z}`} position={[x, 0.19, z]}>
          <mesh castShadow><torusGeometry args={[0.14, 0.05, 14, 32]} /><meshStandardMaterial color="#17171a" roughness={0.8} /></mesh>
          <Rod r={0.1} l={0.05} turn={[Math.PI / 2, 0, 0]}><Iron /></Rod>
        </group>
      ))}
    </group>
  );
}

const BOARDS = wetGround(0);
/** Three painted canvas flats on a plank stage, held up from behind like the real thing. */
export function TheatreSet({ lighting, still, children }: { lighting: LightingTheme; still: boolean; children: React.ReactNode }) {
  const lamps = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (lamps.current && !still) lamps.current.children.forEach((c, i) => { c.rotation.z = Math.sin(clock.getElapsedTime() * 0.8 + i) * 0.04; });
  });
  return (
    <Shell lighting={lighting} still={still} set={<>
      <Box at={[0, -0.35, 0]} size={[13.6, 0.7, 8.2]}><Stuff of="planks" tile={0.34} color="#c89a70" onBeforeCompile={BOARDS} customProgramCacheKey={() => "wet0"} /></Box>
      <Box at={[0, 2.6, -4]} size={[14, 6, 0.2]}><Stuff of="brick" tile={0.42} color="#c2b0a6" /></Box>
      <Over kind="bulbs" open={false} night /><group position={[-5.4, 0, -2.9]}><Small kind="ladder" i={0} /></group><group position={[5.2, 0, -0.9]}><Small kind="ropes" i={0} /></group><group position={[-5.3, 0, -0.7]}><Small kind="books" i={0} /></group><group position={[-1.8, 0, -2.6]}><Small kind="papers" i={1} /></group><group position={[1.8, 0, -2.6]}><Small kind="lantern" i={1} /></group><group position={[5.3, 0, 1.2]}><Small kind="radio" i={1} /></group>
      {[-1, 1].map((d) => <pointLight key={d} position={[d * 3.4, 3.4, 1.4]} color={d < 0 ? "#ffc27a" : "#ffb0a0"} intensity={22} distance={10} decay={2} />)}
      {([[-3.6, "#A6543F"], [0, "#C29A4C"], [3.6, "#4F7A72"]] as const).map(([x, c]) => (
        <group key={x} position={[x, 0, -3.3]} rotation={[0, x * -0.035, 0]}>
          {[-1.22, 1.22].map((dx) => <Box key={dx} at={[dx, 1.45, 0]} size={[0.56, 2.9, 0.07]}><Stuff of="cloth" tile={3} color={c} /></Box>)}
          <Box at={[0, 2.62, 0]} size={[2, 0.56, 0.07]}><Stuff of="cloth" tile={3} color={c} /></Box>
          <mesh position={[0, 1.17, -0.02]}><planeGeometry args={[1.95, 2.34]} /><meshBasicMaterial map={lampGlow()} color="#8a6a58" /></mesh>
          {[-0.95, 0.95].map((dx) => <Box key={dx} at={[dx, 1.17, 0.05]} size={[0.08, 2.34, 0.06]}><Stuff of="planks" color="#d6b98a" /></Box>)}
          <Box at={[0, 2.36, 0.05]} size={[2, 0.08, 0.06]}><Stuff of="planks" color="#d6b98a" /></Box>
          <Rod at={[1.35, 1, -0.3]} r={0.03} l={2.2} turn={[0.28, 0, 0]} sides={8}><Stuff of="planks" color="#9b7a56" /></Rod>
        </group>
      ))}
      <group ref={lamps}>{[-3.8, -1.3, 1.3, 3.8].map((x) => <group key={x} userData={JOINT} position={[x, 4.7, 0.2]}><group position={[0, -0.8, 0]}><PendantLamp at={[0, 0, 0]} power={20} /></group></group>)}</group>
      <Trunk at={[-4.9, 0.26, -2]} size={[0.75, 0.5, 0.5]} turn={0.3} color="#7c2f28" />
      <Trunk at={[-4.8, 0.66, -2]} size={[0.5, 0.3, 0.36]} turn={-0.2} color="#6d5a35" />
      <Trunk at={[4.8, 0.29, -2]} size={[0.8, 0.56, 0.52]} turn={-0.35} color="#3f3a5c" />
      <group position={[4.2, 0, -2.3]}><Rod at={[0, 0.7, 0]} r={0.02} l={1.4}><Brass /></Rod><Bulb at={[0, 1.44, 0]} size={0.06} /></group>
    </>}>
      {children}
    </Shell>
  );
}
