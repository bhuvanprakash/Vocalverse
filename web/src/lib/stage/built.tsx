"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { Color, DoubleSide, type Group, type Mesh } from "three";
import type { LightingTheme } from "@/lib/types";
import type { Prop, World } from "@/lib/project/world";
import {
  Bench, Box, Brass, Bulb, ChaiStall, COLUMN, cottonGeometry, Ground, Iron, LampPost, Locomotive, PendantLamp, Rainfall, Rod, Shelter, Signal, Sky as NightSky, StationBell, StationClock, Steel, Stuff, Trunk, Turned, WARM, type V3,
} from "./props";
import { Autorickshaw, Houses, Shell, Window } from "./sets";
import { CaveMouth, GlassHall, Hall, Mansion, OpenLight, OpenSky, Peaks, Reef, RoomSides, ShowStage, Shrine, Skyline, Thing, Wood } from "./scenery";
import { THEME_PALETTES } from "./reveal";
import { lampGlow, placeSign, type BoardStyle } from "./textures";

/** Everything here is assembled from the station's props, surfaces and lights, so a new place costs no download and matches the rest of the theatre. */

const POT: [number, number][] = [[0, 0], [0.1, 0.01], [0.19, 0.1], [0.21, 0.19], [0.17, 0.29], [0.1, 0.33], [0.09, 0.36], [0.13, 0.39]];
const KETTLE: [number, number][] = [[0, 0], [0.13, 0], [0.17, 0.06], [0.16, 0.14], [0.09, 0.22], [0.02, 0.25], [0.02, 0.29], [0, 0.3]];
const PAN: [number, number][] = [[0, 0], [0.16, 0], [0.18, 0.14], [0.17, 0.14], [0.15, 0.015], [0, 0.012]];
const HULL: [number, number][] = [[0, 0], [0.24, 0.06], [0.42, 0.2], [0.5, 0.42], [0.47, 0.42], [0.38, 0.22], [0.2, 0.1], [0, 0.07]];

function Table({ long = 1.5, high = 0.62 }: { long?: number; high?: number }) {
  return (
    <group>
      <Box at={[0, high, 0]} size={[long, 0.06, 0.72]}><Wood /></Box>
      {[-1, 1].flatMap((x) => [-1, 1].map((z) => <Rod key={`${x}${z}`} at={[x * (long / 2 - 0.1), high / 2, z * 0.28]} r={0.035} r2={0.045} l={high} sides={12}><Wood color="#8b5f3e" /></Rod>))}
      <Turned at={[-0.35, high + 0.03, 0]} profile={KETTLE} scale={0.75}><Brass /></Turned>
      {[0.1, 0.27, 0.42].map((x, i) => <Rod key={x} at={[x, high + 0.07, i % 2 ? 0.1 : -0.05]} r={0.035} r2={0.045} l={0.09} sides={14}><Stuff of="plaster" color="#A9583A" /></Rod>)}
    </group>
  );
}

function Chair({ at, turn }: { at: V3; turn: number }) {
  return (
    <group position={at} rotation={[0, turn, 0]}>
      <Box at={[0, 0.36, 0]} size={[0.44, 0.05, 0.42]}><Wood color="#b07c50" /></Box>
      {[-1, 1].flatMap((x) => [-1, 1].map((z) => <Rod key={`${x}${z}`} at={[x * 0.18, z < 0 ? 0.46 : 0.18, z * 0.17]} r={0.02} l={z < 0 ? 0.92 : 0.36} sides={8}><Wood color="#8b5f3e" /></Rod>))}
      {[0.58, 0.72, 0.86].map((y) => <Box key={y} at={[0, y, -0.17]} size={[0.4, 0.07, 0.025]}><Wood color="#b07c50" /></Box>)}
    </group>
  );
}

const BOOKS = ["#7c2f28", "#3d4f56", "#C29A4C", "#4F7A72", "#6b4a6e", "#b8683f"];
function Shelf() {
  return (
    <group>
      {[-0.72, 0.72].map((x) => <Box key={x} at={[x, 1, 0]} size={[0.06, 2, 0.4]}><Wood color="#8b5f3e" /></Box>)}
      <Box at={[0, 1, -0.19]} size={[1.44, 2, 0.03]}><Wood color="#6d4a30" /></Box>
      {[0.08, 0.7, 1.32, 1.96].map((y) => <Box key={y} at={[0, y, 0]} size={[1.44, 0.05, 0.4]}><Wood /></Box>)}
      {[0, 1, 2].flatMap((row) => Array.from({ length: 6 }, (_, i) => {
        const at: V3 = [-0.55 + i * 0.22, 0.105 + row * 0.62, 0.03], c = BOOKS[(i + row * 2) % 6];
        return (i + row) % 3 === 0
          ? <group key={`${row}${i}`} position={at}><Rod at={[0, 0.11, 0]} r={0.075} l={0.22}><Stuff of="plaster" tile={2} color={c} /></Rod><Rod at={[0, 0.235, 0]} r={0.08} l={0.035}><Brass /></Rod></group>
          : <Box key={`${row}${i}`} at={[at[0], at[1] + 0.17, at[2]]} size={[0.11, 0.34 - (i % 2) * 0.05, 0.24]} turn={[0, 0, i % 4 === 1 ? 0.09 : 0]}><Stuff of="cloth" tile={2} color={c} /></Box>;
      }))}
    </group>
  );
}

function Stove() {
  return (
    <group>
      <Box at={[0, 0.42, 0]} size={[1.9, 0.84, 0.78]}><Stuff of="brick" tile={0.7} color="#d8c3b4" /></Box>
      <Box at={[0, 0.87, 0.02]} size={[2, 0.07, 0.88]}><Stuff of="iron" tile={0.9} color="#e6e2da" metalness={0.9} roughness={0.7} /></Box>
      <mesh position={[0, 0.36, 0.396]}><planeGeometry args={[0.6, 0.42]} /><meshBasicMaterial map={lampGlow()} /></mesh>
      {[-0.55, 0.05].map((x) => (
        <group key={x} position={[x, 0.9, 0.05]}>
          <Rod at={[0, 0.04, 0]} r={0.2} l={0.07}><Iron /></Rod>
          <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.13, 0.185, 28]} /><meshStandardMaterial color="#100" emissive="#ff5a1c" emissiveIntensity={4} /></mesh>
        </group>
      ))}
      <Turned at={[-0.55, 0.99, 0.05]} profile={KETTLE} scale={1.15}><Steel /></Turned>
      <Turned at={[0.05, 0.99, 0.05]} profile={PAN} scale={1.2}><Iron /></Turned>
      <Rod at={[0.4, 1.1, 0.12]} r={0.022} l={0.42} turn={[0, 0, Math.PI / 2 - 0.12]} sides={10}><Wood color="#4c3323" /></Rod>
      {[0.55, 0.72, 0.87].map((x, i) => <Rod key={x} at={[x, 1 + i * 0.02, -0.2]} r={0.065} l={0.2 + i * 0.04}><Stuff of="plaster" tile={2} color={BOOKS[i + 2]} /></Rod>)}
      <pointLight position={[0, 1.2, 0.6]} color="#ff8a3c" intensity={3} distance={3} decay={2} />
    </group>
  );
}

/** A tall bench to be judged from, with a gavel. */
function Desk() {
  return (
    <group>
      <Box at={[0, 0.12, 0]} size={[2.7, 0.24, 1]}><Wood color="#7a5236" /></Box>
      <Box at={[0, 0.78, 0.1]} size={[2.2, 1.1, 0.6]}><Wood color="#8f5f3c" tile={0.8} /></Box>
      {[-0.7, 0, 0.7].map((x) => <Box key={x} at={[x, 0.78, 0.415]} size={[0.56, 0.8, 0.04]}><Wood color="#a5744d" /></Box>)}
      <Box at={[0, 1.36, 0.1]} size={[2.4, 0.07, 0.74]}><Wood color="#a5744d" /></Box>
      <Box at={[0, 1.6, -0.36]} size={[0.8, 1.7, 0.1]} r={0.04}><Stuff of="cloth" tile={2} color="#7c2f28" /></Box>
      <Rod at={[0.6, 1.42, 0.2]} r={0.09} l={0.05}><Wood color="#5b3a24" /></Rod>
      <Rod at={[0.6, 1.51, 0.2]} r={0.045} l={0.16} turn={[0, 0, Math.PI / 2]}><Wood color="#7a5236" /></Rod>
      <Rod at={[0.6, 1.51, 0.36]} r={0.014} l={0.3} turn={[Math.PI / 2, 0, 0]} sides={8}><Wood color="#7a5236" /></Rod>
      <Turned at={[-0.6, 1.4, 0.15]} profile={KETTLE} scale={0.5}><Brass /></Turned>
    </group>
  );
}

function Bed() {
  return (
    <group>
      <Box at={[0, 0.3, 0]} size={[2.1, 0.12, 1]}><Wood color="#8b5f3e" /></Box>
      <Box at={[-1.03, 0.55, 0]} size={[0.08, 0.95, 1.04]}><Wood color="#7a5236" /></Box>
      <Box at={[1.03, 0.4, 0]} size={[0.08, 0.6, 1.04]}><Wood color="#7a5236" /></Box>
      <Box at={[0, 0.45, 0]} size={[1.98, 0.2, 0.94]} r={0.07}><Stuff of="cloth" tile={2} color="#e6ddcc" /></Box>
      <Box at={[0.3, 0.52, 0]} size={[1.3, 0.12, 1.02]} r={0.05}><Stuff of="knit" tile={1.4} color="#9d5a4c" /></Box>
      <Box at={[-0.72, 0.6, 0]} size={[0.4, 0.15, 0.66]} r={0.07}><Stuff of="cloth" tile={2} color="#f4eee0" /></Box>
    </group>
  );
}

function Throne() {
  return (
    <group>
      {[0, 1].map((i) => <Box key={i} at={[0, 0.09 + i * 0.16, 0]} size={[2.1 - i * 0.5, 0.16, 1.2 - i * 0.2]}><Stuff of="cloth" tile={1.5} color="#7A0F1C" /></Box>)}
      <Box at={[0, 0.6, 0]} size={[0.95, 0.42, 0.7]} r={0.05}><Brass /></Box>
      <Box at={[0, 0.84, 0.05]} size={[0.75, 0.12, 0.56]} r={0.05}><Stuff of="cloth" tile={2} color="#9c2333" /></Box>
      <Box at={[0, 1.35, -0.3]} size={[0.95, 1.2, 0.12]} r={0.05}><Brass /></Box>
      <Box at={[0, 1.35, -0.23]} size={[0.7, 0.95, 0.06]} r={0.02}><Stuff of="cloth" tile={2} color="#9c2333" /></Box>
      {[-0.44, 0.44].map((x) => <group key={x}><Box at={[x, 0.98, 0]} size={[0.12, 0.12, 0.7]} r={0.04}><Brass /></Box><mesh castShadow position={[x, 2.02, -0.3]}><sphereGeometry args={[0.09, 20, 14]} /><Brass /></mesh></group>)}
      <mesh castShadow position={[0, 2.08, -0.3]}><sphereGeometry args={[0.13, 20, 14]} /><Brass /></mesh>
    </group>
  );
}

function Blackboard() {
  return (
    <group>
      <Box at={[0, 1.45, 0]} size={[2.5, 1.35, 0.08]}><Wood color="#a5744d" /></Box>
      <Box at={[0, 1.45, 0.04]} size={[2.3, 1.15, 0.04]}><Stuff of="paint" tile={0.6} color="#24443a" /></Box>
      {[[-0.6, 1.75, 0.8], [-0.45, 1.55, 1.1], [-0.7, 1.35, 0.6], [0.6, 1.7, 0.5], [0.6, 1.2, 0.7]].map(([x, y, l], i) => <mesh key={i} position={[x, y, 0.064]} rotation={[0, 0, (i % 2 ? 1 : -1) * 0.015]}><planeGeometry args={[l, 0.025]} /><meshBasicMaterial color="#b9c4b6" /></mesh>)}
      <mesh position={[0.6, 1.45, 0.064]}><ringGeometry args={[0.13, 0.15, 28]} /><meshBasicMaterial color="#b9c4b6" /></mesh>
      {[-1.05, 1.05].map((x) => <Rod key={x} at={[x, 0.75, -0.08]} r={0.03} l={1.5} sides={10}><Wood color="#8b5f3e" /></Rod>)}
      <Box at={[0, 0.76, 0.1]} size={[2.3, 0.04, 0.12]}><Wood /></Box>
    </group>
  );
}

/** Dials and lit screens, from the locomotive's brass and the arches' glow. */
function Screens() {
  return (
    <group>
      <Box at={[0, 0.4, 0]} size={[2.1, 0.8, 0.6]} r={0.05}><Stuff of="iron" tile={0.9} color="#8f9aa8" metalness={0.7} /></Box>
      <Box at={[0, 0.88, 0.12]} size={[2.1, 0.08, 0.6]} turn={[0.35, 0, 0]}><Stuff of="paint" color="#2b323c" metalness={0.4} /></Box>
      {[-0.68, 0, 0.68].map((x, i) => (
        <group key={x} position={[x, 1.32, -0.12]}>
          <Box size={[0.62, 0.52, 0.12]} r={0.04}><Stuff of="paint" color="#2b323c" metalness={0.4} /></Box>
          <mesh position={[0, 0, 0.065]}><planeGeometry args={[0.52, 0.41]} /><meshStandardMaterial color="#04100e" emissive={["#2f9c80", "#c98a3a", "#5a6fd0"][i]} emissiveIntensity={0.55} /></mesh>
          {[0.1, 0.02, -0.06, -0.13].map((y, k) => <mesh key={y} position={[-0.05 - (k % 2) * 0.05, y, 0.068]}><planeGeometry args={[0.32 - (k % 3) * 0.07, 0.02]} /><meshBasicMaterial color="#e8f4e6" /></mesh>)}
        </group>
      ))}
      {Array.from({ length: 9 }, (_, i) => <Bulb key={i} at={[-0.8 + i * 0.2, 0.95, 0.24]} size={0.022} power={4} color={["#54D6A5", "#FFCA58", "#E4414C"][i % 3]} />)}
    </group>
  );
}

function Tree({ seed, green }: { seed: number; green: string }) {
  const crown = useMemo(() => cottonGeometry(seed), [seed]);
  useEffect(() => () => crown.dispose(), [crown]);
  return (
    <group>
      <Rod at={[0, 0.95, 0]} r={0.09} r2={0.19} l={1.9}><Wood color="#6b4b34" tile={1.6} /></Rod>
      <Rod at={[0.22, 1.7, 0]} r={0.04} r2={0.07} l={0.8} turn={[0, 0, -0.7]} sides={10}><Wood color="#6b4b34" /></Rod>
      {([[0, 2.45, 0, 0.72], [0.55, 2.15, 0.1, 0.5], [-0.5, 2.2, -0.05, 0.52]] as const).map(([x, y, z, s]) => <mesh key={x} castShadow receiveShadow geometry={crown} position={[x, y, z]} rotation={[x, seed + x, 0]} scale={s}><Stuff of="cotton" tile={2} color={green} /></mesh>)}
    </group>
  );
}

function Plants() {
  const leaf = <Stuff of="cloth" tile={3} color="#5c8a4c" side={DoubleSide} />;
  return (
    <group>
      {[[-0.28, 0, 1], [0.3, 0.12, 0.75]].map(([x, z, s]) => (
        <group key={x} position={[x, 0, z]} scale={s}>
          <Turned profile={POT} scale={1.1}><Stuff of="plaster" color="#A9583A" side={DoubleSide} /></Turned>
          {Array.from({ length: 11 }, (_, i) => <group key={i} position={[0, 0.4, 0]} rotation={[0, i * 2.4, 0]}><mesh castShadow position={[0.12 + (i % 3) * 0.05, 0.26, 0]} rotation={[0, 0, -0.35 - (i % 4) * 0.17]} scale={[0.07, 0.36, 0.02]}><sphereGeometry args={[1, 12, 10]} />{leaf}</mesh></group>)}
        </group>
      ))}
    </group>
  );
}

function Boat() {
  return (
    <group rotation={[0, 0.35, 0.05]}>
      <Turned at={[0, 0.02, 0]} profile={HULL} scale={[2.3, 1.1, 1]}><Stuff of="planks" tile={1.2} color="#8c5a3c" side={DoubleSide} /></Turned>
      <mesh castShadow position={[0, 0.48, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[2.3, 1, 1]}><torusGeometry args={[0.485, 0.028, 10, 48]} /><Stuff of="paint" color="#3f7f86" /></mesh>
      {[-0.4, 0.35].map((x) => <Box key={x} at={[x, 0.4, 0]} size={[0.18, 0.04, 0.86]}><Wood /></Box>)}
      <Rod at={[0.1, 0.62, 0.3]} r={0.02} l={1.9} turn={[0.2, 0, 1.35]} sides={8}><Wood color="#c39a6a" /></Rod>
    </group>
  );
}

const STONE = "#8b8680";
function Rocks({ seed }: { seed: number }) {
  const rock = useMemo(() => cottonGeometry(seed + 9), [seed]);
  useEffect(() => () => rock.dispose(), [rock]);
  return <group>{([[-0.4, 0.22, 0, 0.42], [0.32, 0.32, -0.12, 0.58], [0.05, 0.1, 0.42, 0.22]] as const).map(([x, y, z, s]) => <mesh key={x} castShadow receiveShadow geometry={rock} position={[x, y, z]} rotation={[seed, x * 5, 0]} scale={[s, s * 0.8, s]}><Stuff of="cotton" tile={3} color={STONE} roughness={1} /></mesh>)}</group>;
}

function Flags({ z }: { z: number }) {
  return (
    <group position={[0, 3.55, z]}>
      {Array.from({ length: 23 }, (_, i) => {
        const x = -5.5 + i * 0.5, y = Math.abs(((x + 5.5) % 2.75) - 1.375) * 0.2;
        return <mesh key={i} position={[x, y, 0]} rotation={[0.1 * (i % 3), 0, Math.PI]}><circleGeometry args={[0.19, 3, Math.PI / 6]} /><Stuff of="cloth" tile={3} color={["#E4414C", "#FFCA58", "#54A68A", "#9B78FF"][i % 4]} side={DoubleSide} /></mesh>;
      })}
    </group>
  );
}

/** Things that stand against the back of the stage, most important first; the rest frame the sides or hang. */
const BACK: Prop[] = [
  "mandap", "throne", "desk", "blackboard", "stove", "machine", "cell", "counter", "mast", "drums", "tv", "bath", "fountain", "rocket", "screens", "bed", "sofa", "hut", "train", "stall", "canopy", "fridge", "sink", "tent", "chest", "portraits",
  "shelf", "table", "mirror", "weights", "graves", "bench", "chairs", "hay", "crates", "barrels", "trunks", "pots", "rocks",
];
const HUNG: Prop[] = ["clock", "flags", "moon", "plane"];
/** x, z and turn of each place, best first. Which arrangement a story gets comes from its own words. */
const ARRANGED: [number, number, number][][] = [
  [[0, -2.65, 0], [-2.7, -2.65, 0.19], [2.7, -2.65, -0.19], [-4.9, -2.5, 0.34], [4.9, -2.5, -0.34], [-5.7, -0.7, 1.2], [5.7, -0.7, -1.2]],
  [[-3.3, -2.5, 0.35], [-0.4, -2.8, 0.05], [2.2, -2.75, -0.1], [4.7, -2.3, -0.5], [-5.7, -0.8, 1.15], [5.7, -0.4, -1.2], [-5.6, 1.1, 1.3]],
  [[3.3, -2.5, -0.35], [0.4, -2.8, -0.05], [-2.2, -2.75, 0.1], [-4.7, -2.3, 0.5], [5.7, -0.8, -1.15], [-5.7, -0.4, 1.2], [5.6, 1.1, -1.3]],
  [[0, -2.9, 0], [-2.9, -2.6, 0.3], [2.9, -2.6, -0.3], [-5.1, -1.6, 0.85], [5.1, -1.6, -0.85], [-5.8, 0.4, 1.35], [5.8, 0.4, -1.35]],
];
const SIDE: [number, number][][] = [[[-5.3, 1.1], [5.3, 1.1], [-5.6, -1.4], [5.6, -1.4]], [[5.5, 1.4], [-5.6, 2.4], [5.8, -1.5], [-5.9, -2.2]], [[-5.5, 1.4], [5.6, 2.4], [-5.8, -1.5], [5.9, -2.2]], [[-5.4, 1.8], [5.4, 1.8], [-1.5, -3.1], [1.5, -3.1]]];

function Piece({ kind, i }: { kind: Prop; i: number }) {
  const hand = useRef<Mesh>(null), lamp = useRef<Mesh>(null), front = useRef<Group>(null), rear = useRef<Group>(null);
  switch (kind) {
    case "stove": return <Stove />;
    case "shelf": return <Shelf />;
    case "table": return <Table />;
    case "chairs": return <><Chair at={[-0.35, 0, 0]} turn={0.35} /><Chair at={[0.4, 0, 0.1]} turn={-0.4} /></>;
    case "desk": return <Desk />;
    case "bed": return <Bed />;
    case "throne": return <Throne />;
    case "blackboard": return <Blackboard />;
    case "screens": return <Screens />;
    case "stall": return <ChaiStall />;
    case "canopy": return <group position={[-1.7 * 0.75, -0.21, 0]} scale={0.75}><Shelter /></group>;
    case "bench": return <group scale={1.25}><Bench /></group>;
    case "trunks": return <><Trunk at={[-0.1, 0.25, 0]} size={[0.8, 0.5, 0.5]} turn={0.2} color="#7c2f28" /><Trunk at={[-0.05, 0.65, 0]} size={[0.55, 0.3, 0.36]} turn={-0.15} color="#6d5a35" /><Trunk at={[0.62, 0.19, 0.2]} size={[0.5, 0.36, 0.34]} turn={-0.4} color="#3d4f56" /></>;
    case "pots": return <>{([[-0.35, 0, 1.3], [0.25, 0.1, 1], [0, 0.42, 0.7]] as const).map(([x, z, s]) => <Turned key={x} at={[x, 0, z]} profile={POT} scale={s}><Stuff of="plaster" tile={1.4} color={s === 1 ? "#8C4A2A" : "#A9583A"} side={DoubleSide} /></Turned>)}<Turned at={[-0.35, 0.5, 0]} profile={POT} scale={0.85}><Brass /></Turned></>;
    case "rocks": return <Rocks seed={i} />;
    case "train": return <group position={[0, 0.1, 0]} scale={0.9}><Locomotive front={front} rear={rear} /></group>;
    case "lamp": return <LampPost at={[0, 0, 0]} power={12} />;
    case "tree": return <Tree seed={i + 2} green={i % 2 ? "#5f7f45" : "#6f8f4c"} />;
    case "plants": return <Plants />;
    case "pillar": return <group scale={[1.9, 1.62, 1.9]}><Turned profile={COLUMN}><Stuff of="plaster" color="#d2bd98" /></Turned></group>;
    case "bell": return <group>{[-0.45, 0.45].map((x) => <Rod key={x} at={[x, 0.95, 0]} r={0.05} l={1.9} sides={12}><Wood color="#7a5236" /></Rod>)}<Box at={[0, 1.9, 0]} size={[1.2, 0.1, 0.14]}><Wood color="#8f5f3c" /></Box><group position={[0, 1.2, 0]} scale={1.5}><StationBell /></group></group>;
    case "signal": return <group scale={0.95}><Signal lamp={lamp} /></group>;
    case "auto": return <group rotation={[0, i % 2 ? -0.7 : 0.7 + Math.PI / 2, 0]}><Autorickshaw /></group>;
    case "boat": return <Boat />;
    case "clock": return <group position={[3.1, 2.75, -3.05]} scale={1.15}><StationClock hand={hand} /></group>;
    case "flags": return <Flags z={-2.75} />;
    case "moon": return <group position={[-3.3, 3.1, -7.6]}><mesh><circleGeometry args={[0.75, 48]} /><meshBasicMaterial color="#f1e6c8" fog={false} /></mesh></group>;
    default: return <Thing kind={kind} i={i} />;
  }
}

function Hills({ color }: { color: string }) {
  return <>{([[-5, -1.4, -6, 4.6, 2.7], [1.2, -1.9, -7, 5.5, 3.6], [6.6, -1.2, -5.8, 3.8, 2.6]] as const).map(([x, y, z, w, h]) => <mesh key={x} receiveShadow position={[x, y, z]} scale={[w, h, 1.6]}><sphereGeometry args={[1, 56, 36]} /><Stuff of="cotton" tile={7} color={color} roughness={1} /></mesh>)}</>;
}

function Backdrop({ of, wall, sky }: { of: World["backdrop"]; wall: string; sky: World["sky"] }) {
  const Sky = () => (sky === "night" ? <NightSky /> : <OpenSky sky={sky} />);
  switch (of) {
    case "peaks": return <>{Sky()}<Peaks color={wall} /></>;
    case "skyline": return <>{Sky()}<Skyline night={sky === "night"} wall={wall} /></>;
    case "cave": return <CaveMouth color={wall} />;
    case "reef": return <><OpenSky sky="water" /><Reef /></>;
    case "glass": return <>{Sky()}<GlassHall /></>;
    case "stage": return <ShowStage color={wall} />;
    case "arches": return <><Hall color={wall} cloth={`#${new Color(wall).offsetHSL(0.45, 0.25, -0.22).getHexString()}`} /><RoomSides wall={wall} brick={false} /></>;
    case "shrine": return <>{Sky()}<Shrine color={wall} /></>;
    case "mansion": return <>{Sky()}<Mansion /></>;
    case "houses": return <>{Sky()}<Houses /></>;
    case "hills": return <>{Sky()}<Hills color={wall} /></>;
    case "trees": return <>{Sky()}<Hills color="#40563a" />{[-5.8, -3.5, -1.3, 1.1, 3.3, 5.7].map((x, i) => <group key={x} position={[x, 0, -3.5 - (i % 2) * 0.5]} scale={1.15 + (i % 3) * 0.12}><Tree seed={i % 3} green={["#4c6b3b", "#3f5f3c", "#5b7a42"][i % 3]} /></group>)}</>;
    case "sea": return <>{Sky()}<Box at={[0, -0.08, -6]} size={[50, 0.1, 5.6]}><Stuff of="cotton" tile={0.5} tileY={0.9} color="#2c5f74" metalness={0.55} roughness={0.35} bump={0.5} /></Box><Box at={[0, 0, -3.25]} size={[46, 0.03, 0.14]}><Stuff of="cotton" color="#dfe9e6" /></Box></>;
    case "space": return (
      <>
        {Sky()}
        <mesh position={[2.9, 2.7, -7]}><sphereGeometry args={[1.5, 56, 40]} /><Stuff of="cotton" tile={2} color="#c07a56" emissive="#5a2f22" emissiveIntensity={0.5} /></mesh>
        <mesh position={[2.9, 2.7, -7]} rotation={[1.25, 0.3, 0]}><ringGeometry args={[1.9, 2.5, 72]} /><meshBasicMaterial color="#a98b6c" transparent opacity={0.55} side={DoubleSide} /></mesh>
        <Box at={[0, 0.35, -3.6]} size={[13.6, 0.7, 0.4]}><Stuff of="iron" tile={0.6} color={wall} metalness={0.7} /></Box>
        {[-6, -2, 2, 6].map((x) => <Box key={x} at={[x, 2, -3.6]} size={[0.26, 4, 0.36]} r={0.05}><Stuff of="iron" tile={0.7} color={wall} metalness={0.7} /></Box>)}
      </>
    );
    default: {
      const plain = of === "room";
      return (
        <>
          <Box at={[0, 2.1, -3.75]} size={[13.8, 4.2, 0.2]}><Stuff of={plain ? "plaster" : "brick"} tile={plain ? 0.3 : 0.42} color={wall} /></Box>
          {plain && <Box at={[0, 0.55, -3.62]} size={[13.6, 1.1, 0.08]}><Wood color="#8a6244" tile={0.5} /></Box>}
          <Box at={[0, plain ? 1.12 : 0.1, -3.59]} size={[13.6, plain ? 0.07 : 0.2, 0.14]}><Wood color="#6d4a30" /></Box>
          {(plain ? [-4.1, -1.35, 1.35, 4.1] : [-4.1, 4.1]).map((x) => <group key={x} position={[x, 2.05, -3.63]} scale={1.75}><Window at={[0, 0, 0]} lit={x === 1.35} sky={PANE[sky]} /></group>)}
          <RoomSides wall={wall} brick={!plain} />
          {[-3.3, 0, 3.3].map((x) => <group key={x} position={[x, 3.8, -0.9]}><PendantLamp at={[0, 0, 0]} power={sky === "day" ? 5 : 12} /></group>)}
        </>
      );
    }
  }
}

/** Daylight behind a window. */
const PANE: Partial<Record<World["sky"], string>> = { day: "#cfe6f2", dawn: "#f3c8a8", sunset: "#ef9a5c", storm: "#6d7d88" };

function Floor({ of, wide, shore, wall }: { of: World["floor"]; wide: boolean; shore: boolean; wall: string }) {
  // Out of doors the ground runs on past the picture instead of ending at a stage edge.
  const size: V3 = wide ? [46, 0.7, shore ? 11 : 18] : [13.6, 0.7, 8.2];
  const slab = (child: React.ReactNode) => <Box at={[0, -0.35, shore ? 2.2 : 0]} size={size}>{child}</Box>;
  const dark = `#${new Color(wall).multiplyScalar(0.32).getHexString()}`;
  switch (of) {
    case "stone": return <Ground height={0} thick={0.7} size={[size[0], size[2]]} at={[0, 0]} color="#a09aa0" />;
    case "snow": return slab(<Stuff of="cotton" tile={0.7} color="#eef4f8" roughness={0.95} />);
    case "earth": return slab(<Stuff of="cotton" tile={0.4} color="#a87c50" roughness={1} />);
    case "carpet": return slab(<Stuff of="knit" tile={1.3} color={wall} />);
    case "deck": return slab(<Stuff of="planks" tile={0.3} color="#a88058" />);
    case "wood": return slab(<Stuff of="planks" tile={0.34} color="#b98a63" clearcoat={0.3} clearcoatRoughness={0.45} />);
    case "grass": return slab(<Stuff of="knit" tile={0.9} color="#5d7a3f" bump={1.4} />);
    case "sand": return slab(<Stuff of="cotton" tile={1.1} color="#c79f68" roughness={1} />);
    case "metal": return <>{slab(<Stuff of="iron" tile={0.35} color="#b4bcc6" metalness={0.25} />)}{[-4.5, -1.5, 1.5, 4.5].map((x) => <Box key={x} at={[x, 0.005, 0]} size={[0.06, 0.02, 8.1]}><Iron /></Box>)}</>;
    case "tile": return (
      <>
        {slab(<Stuff of="paint" tile={0.4} map={null} color="#b9ad96" clearcoat={0.5} clearcoatRoughness={0.3} />)}
        {Array.from({ length: 80 }, (_, i) => {
          const row = Math.floor(i / 8), col = (i % 8) * 2 + (row % 2);
          return <mesh key={i} receiveShadow position={[-6.375 + col * 0.85, 0.004, -3.69 + row * 0.82]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[0.83, 0.8]} /><Stuff of="paint" tile={0.3} map={null} color={dark} clearcoat={0.5} clearcoatRoughness={0.3} /></mesh>;
        })}
      </>
    );
  }
}

const BOARD: Record<string, BoardStyle> = {
  classroom: "chalk", kitchen: "chalk", restaurant: "chalk", cinema: "marquee", concert: "neon", fair: "marquee", wedding: "marquee", stadium: "steel", airport: "steel", hospital: "steel", office: "steel", space: "neon", lab: "neon", gym: "neon", city: "steel", "police station": "steel",
  palace: "stone", temple: "stone", museum: "stone", courtroom: "stone", cave: "stone", desert: "stone", "haunted house": "wood",
};
/** Indoors the name hangs from the beam; outdoors it stands on two posts at the side. */
function Name({ world, open }: { world: World; open: boolean }) {
  const style = BOARD[world.place] ?? "wood";
  const sign = useMemo(() => placeSign(world.name, style), [world.name, style]);
  useEffect(() => () => sign.dispose(), [sign]);
  const left = world.layout % 2 ? 1 : -1;
  return (
    <group position={open ? [left * 4.1, 1.62, -1.75] : [0, 3.55, -2.3]} rotation={[0, open ? left * -0.3 : 0, 0]} scale={open ? 0.72 : 0.95}>
      <Box size={[2.62, 0.78, 0.07]} r={0.015}><Wood color="#5b3f29" /></Box>
      <mesh position={[0, 0, 0.037]}><planeGeometry args={[2.5, 0.68]} /><meshStandardMaterial map={sign} roughness={0.75} emissive="#ffffff" emissiveMap={sign} emissiveIntensity={style === "neon" ? 0.8 : 0.22} /></mesh>
      {open ? [-0.95, 0.95].map((x) => <Rod key={x} at={[x, -1.1, -0.06]} r={0.05} l={2.4} sides={10}><Wood color="#6d4a30" /></Rod>) : [-0.95, 0.95].map((x) => <Rod key={x} at={[x, 0.52, 0]} r={0.012} l={0.4} sides={6}><Iron /></Rod>)}
    </group>
  );
}

const OUTDOORS = new Set<World["backdrop"]>(["houses", "hills", "trees", "sea", "peaks", "skyline", "cave", "reef", "shrine", "mansion"]);

/** Puts a world together: its floor, what is behind it, its things in their places, its hour of the day and its name. */
export function BuiltSet({ world, lighting, rain, still, children }: { world: World; lighting: LightingTheme; rain: number; still: boolean; children: React.ReactNode }) {
  const slots = ARRANGED[world.layout], edges = SIDE[world.layout];
  // Nobody hangs a picture on the sky.
  const back = world.props.filter((k) => BACK.includes(k) && !(k === "portraits" && OUTDOORS.has(world.backdrop))).sort((a, b) => BACK.indexOf(a) - BACK.indexOf(b)).slice(0, slots.length);
  const side = world.props.filter((k) => !BACK.includes(k) && !HUNG.includes(k)).slice(0, edges.length);
  const hung = world.props.filter((k, i, all) => HUNG.includes(k) && all.indexOf(k) === i);
  const open = OUTDOORS.has(world.backdrop), sig = JSON.stringify(world), palette = THEME_PALETTES[lighting];
  const sky = world.backdrop === "reef" ? "water" : world.backdrop === "cave" || world.backdrop === "stage" || world.backdrop === "space" ? "night" : world.sky;
  return (
    <Shell lighting={lighting} still={still} sig={sig} open day={sky !== "night"} light={sky === "night" ? undefined : <OpenLight key={sky} sky={sky} palette={palette} indoors={!open && world.backdrop !== "glass"} />} set={
      <React.Fragment key={sig}>
        <Floor of={world.floor} wide={open} shore={world.backdrop === "sea"} wall={world.wall} />
        <Backdrop of={world.backdrop} wall={world.wall} sky={world.sky} />
        <Name world={world} open={open} />
        {back.map((k, i) => <group key={i} position={[slots[i][0], 0, slots[i][1]]} rotation={[0, slots[i][2], 0]}><Piece kind={k} i={i} /></group>)}
        {side.map((k, i) => <group key={i} position={[edges[i][0], 0, edges[i][1]]}><Piece kind={k} i={i} /></group>)}
        {hung.map((k, i) => <Piece key={k} kind={k} i={i} />)}
        {open && sky === "night" && !side.includes("lamp") && <pointLight position={[0, 3, 1.6]} color={WARM} intensity={11} distance={8} decay={2} />}
      </React.Fragment>
    }>
      {open && world.backdrop !== "reef" && world.backdrop !== "cave" && <Rainfall amount={() => (world.sky === "storm" ? Math.max(rain, 0.8) : rain)} still={still} />}
      {children}
    </Shell>
  );
}
