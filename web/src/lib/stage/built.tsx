"use client";

import React, { useContext, useEffect, useMemo, useRef } from "react";
import { Color, DoubleSide, type Group, type Mesh } from "three";
import type { LightingTheme } from "@/lib/types";
import type { ScenePlace } from "@/lib/director/scene";
import { worldFor, type Place, type Prop, type World } from "@/lib/project/world";
import { hash } from "./paint";
import { Clay, Fabric, Wood } from "./parts";
import {
  Bench, Box, Brass, Bulb, ChaiStall, COLUMN, Iron, LampPost, Locomotive, Merged, Rainfall, Rod, Shelter, Signal, StationBell, StationClock, Steel, Stuff, Trunk, Turned, type V3,
} from "./props";
import { Boulder, Drift, Grass, groundAt, Heavens, Land, Mist, Orbit, Range, Scatter, Sea, Skyless, Wind, Woods, type Lie, type Planted, type Species } from "./nature";
import { BigWheel, Cables, City, Rail, RoofEdge, Room, Rubble, Rug, Stands, styleOf } from "./rooms";
import { Autorickshaw, Houses, Shell } from "./sets";
import { Bridge, CaveMouth, GlassHall, Hall, heavenOf, Mansion, OpenLight, Reef, ShowStage, Shrine, Thing, Unlit, type Sky } from "./scenery";
import { Over, OVERHEAD, Small } from "./small";
import { Behind } from "./country";
import { wetGround } from "./look";
import { THEME_PALETTES } from "./reveal";
import { draw, lampGlow, once, placeSign, type BoardStyle } from "./textures";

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
const MEDICINE = ["#e9e6de", "#7fae9c", "#8a5a2c", "#d8c9a4", "#5f86a0"], GOODS = ["#c4392f", "#e0a92e", "#2f7f6a", "#e8dcc0", "#b8683f", "#3d6f9a"];
/** Books at home, tins and sacks in a shop, bottles on a ward, files at the station. */
function Shelf({ place, seed }: { place: Place; seed: number }) {
  const of = place === "shop" || place === "restaurant" || place === "kitchen" || place === "market" ? "goods" : place === "hospital" || place === "lab" || place === "bathroom" ? "bottles" : place === "police station" || place === "office" || place === "post office" || place === "courtroom" ? "files" : "books";
  return (
    <group>
      {[-0.72, 0.72].map((x) => <Box key={x} at={[x, 1, 0]} size={[0.06, 2, 0.4]}><Wood color="#8b5f3e" /></Box>)}
      <Box at={[0, 1, -0.19]} size={[1.44, 2, 0.03]}><Wood color="#6d4a30" /></Box><Box at={[0, 2.03, 0.01]} size={[1.6, 0.07, 0.48]}><Wood color="#7a5236" /></Box>
      {[0.08, 0.56, 1.04, 1.52].map((y) => <Box key={y} at={[0, y, 0]} size={[1.44, 0.04, 0.4]}><Wood /></Box>)}
      {[0, 1, 2, 3].flatMap((row) => {
        const out: React.ReactNode[] = [];
        for (let x = -0.64, i = 0; x < 0.6; i += 1) {
          const k = hash(i, row * 7 + seed), y = 0.1 + row * 0.48, key = `${row}${i}`;
          if (of === "books" || of === "files") {
            if (k > 0.93) { x += 0.14; continue; }
            const w = of === "files" ? 0.075 + k * 0.03 : 0.035 + k * 0.05, h = of === "files" ? 0.34 : 0.24 + hash(i, row + 3) * 0.13;
            out.push(<Box key={key} at={[x + w / 2, y + h / 2, 0.02 + k * 0.03]} size={[w * 0.94, h, 0.25]} r={0.006} turn={[0, 0, hash(i, row + 9) > 0.88 ? 0.14 : 0]}><Fabric c={of === "files" ? ["#8a7a5a", "#6d6a5e", "#a08a62", "#5b3a34"][Math.floor(k * 4)] : BOOKS[Math.floor(k * 6)]} /></Box>);
            x += w;
          } else {
            const w = 0.09 + k * 0.08, h = 0.13 + hash(i, row + 3) * 0.17, c = (of === "bottles" ? MEDICINE : GOODS)[Math.floor(k * 5)];
            out.push(k > 0.55 && of === "goods" ? <Box key={key} at={[x + w / 2, y + h / 2, 0.03]} size={[w, h, 0.2]}><Stuff of="paint" color={c} /></Box> : <group key={key} position={[x + w / 2, y, 0.03]}><Rod at={[0, h / 2, 0]} r={w * 0.44} l={h}><Stuff of="paint" color={c} /></Rod><Rod at={[0, h + 0.015, 0]} r={w * (of === "bottles" ? 0.24 : 0.46)} l={0.035}>{of === "bottles" ? <Clay c="#e8e2d2" /> : <Steel />}</Rod><Rod at={[0, h * 0.45, 0]} r={w * 0.446} l={h * 0.42}><Clay c="#efe6d0" /></Rod></group>);
            x += w + 0.02;
          }
        }
        return out;
      })}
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

function Bed({ tint }: { tint?: string }) {
  return (
    <group>
      <Box at={[0, 0.3, 0]} size={[2.1, 0.12, 1]}><Wood color="#8b5f3e" /></Box>
      <Box at={[-1.03, 0.55, 0]} size={[0.08, 0.95, 1.04]}><Wood color="#7a5236" /></Box>
      <Box at={[1.03, 0.4, 0]} size={[0.08, 0.6, 1.04]}><Wood color="#7a5236" /></Box>
      <Box at={[0, 0.45, 0]} size={[1.98, 0.2, 0.94]} r={0.07}><Stuff of="cloth" tile={2} color="#e6ddcc" /></Box>
      <Box at={[0.3, 0.52, 0]} size={[1.3, 0.12, 1.02]} r={0.05}><Stuff of="knit" tile={1.4} color={tint ?? "#9d5a4c"} /></Box>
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

function Plants({ seed }: { seed: number }) {
  const spots = [[-0.34, 0, 1], [0.34, 0.12, 0.76], [0.02, 0.44, 0.55]] as const, items = useMemo<Planted[]>(() => spots.map(([x, z, s], i) => ({ kind: "bush", x, z, s: s * 0.66, y: 0.37 * s, seed: (seed + i) % 3 })), [seed]); // eslint-disable-line react-hooks/exhaustive-deps
  return <group>{spots.map(([x, z, s], i) => <group key={x} position={[x, 0, z]} scale={s}><Turned profile={POT} scale={1.1}><Stuff of="plaster" color={i === 1 ? "#8C4A2A" : "#b0623e"} side={DoubleSide} /></Turned><Rod at={[0, 0.38, 0]} r={0.12} l={0.02}><Stuff of="soil" color="#5a4030" /></Rod></group>)}<Woods items={items} green="#7fa356" /></group>;
}

function Boat({ tint }: { tint?: string }) {
  return (
    <group rotation={[0, 0.35, 0.05]}>
      <Turned at={[0, 0.02, 0]} profile={HULL} scale={[2.3, 1.1, 1]}><Stuff of="planks" tile={1.2} color={tint ?? "#8c5a3c"} side={DoubleSide} /></Turned>
      <mesh castShadow position={[0, 0.48, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[2.3, 1, 1]}><torusGeometry args={[0.485, 0.028, 10, 48]} /><Stuff of="paint" color="#3f7f86" /></mesh>
      {[-0.4, 0.35].map((x) => <Box key={x} at={[x, 0.4, 0]} size={[0.18, 0.04, 0.86]}><Wood /></Box>)}
      <Rod at={[0.1, 0.62, 0.3]} r={0.02} l={1.9} turn={[0.2, 0, 1.35]} sides={8}><Wood color="#c39a6a" /></Rod>
    </group>
  );
}

function Rocks({ seed }: { seed: number }) {
  return <group>{([[-0.45, 0.24, 0, 0.5], [0.38, 0.34, -0.15, 0.68], [0.05, 0.08, 0.5, 0.24], [0.85, 0.08, 0.35, 0.2]] as const).map(([x, y, z, s], i) => <Boulder key={x} seed={(seed + i) % 5} at={[x, y, z]} s={[s, s * 0.8, s]} turn={[0, seed + i * 2, 0]} />)}</group>;
}

function Flags({ z, tint }: { z: number; tint?: string }) {
  return (
    <group position={[0, 3.55, z]}>
      {Array.from({ length: 23 }, (_, i) => {
        const x = -5.5 + i * 0.5, y = Math.abs(((x + 5.5) % 2.75) - 1.375) * 0.2;
        return <mesh key={i} position={[x, y, 0]} rotation={[0.1 * (i % 3), 0, Math.PI]}><circleGeometry args={[0.19, 3, Math.PI / 6]} /><Stuff of="cloth" tile={3} color={tint && i % 2 === 0 ? tint : ["#d8574a", "#e8b24a", "#4f9a84", "#e9dfc8"][i % 4]} side={DoubleSide} /></mesh>;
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
  [[0, -2.6, 0], [-2.6, -2.5, 0.22], [2.6, -2.5, -0.22], [-4.6, -2.1, 0.45], [4.6, -2.1, -0.45], [-5.3, -0.3, 1.1], [5.3, -0.3, -1.1], [-5.9, -2.9, 0.6], [5.9, -2.9, -0.6]],
  [[-2.7, -2.3, 0.3], [0.1, -2.75, 0.04], [2.6, -2.6, -0.16], [4.8, -1.9, -0.55], [-5, -1.5, 0.75], [5.3, 0, -1.2], [-5.2, 0.5, 1.25], [-5.4, -2.9, 0.4], [6, -2.9, -0.5]],
  [[2.7, -2.3, -0.3], [-0.1, -2.75, -0.04], [-2.6, -2.6, 0.16], [-4.8, -1.9, 0.55], [5, -1.5, -0.75], [-5.3, 0, 1.2], [5.2, 0.5, -1.25], [5.4, -2.9, -0.4], [-6, -2.9, 0.5]],
  [[0, -2.8, 0], [-2.8, -2.3, 0.34], [2.8, -2.3, -0.34], [-5, -1.2, 0.95], [5, -1.2, -0.95], [-4.9, -2.8, 0.3], [4.9, -2.8, -0.3], [-5.2, 0.9, 1.3], [5.2, 0.9, -1.3]],
];
const SIDE: [number, number][][] = [[[-4.9, 1.2], [4.9, 1.2], [-5.9, -1.5], [5.9, -1.5]], [[4.8, 1.4], [-5.4, -0.4], [5.9, -1.2], [-4.6, 2]], [[-4.8, 1.4], [5.4, -0.4], [-5.9, -1.2], [4.6, 2]], [[-4.7, 1.9], [4.7, 1.9], [-1.4, -3], [1.4, -3]]];
/** Where the small things go: round the edge first, then between the big ones. */
const NOOKS: [number, number][] = [[-3.7, -1.35], [3.7, -1.35], [-4.1, 2.35], [4.1, 2.35], [-1.4, -2], [1.35, -2.05], [-4.4, 0.55], [4.4, 0.4], [-3.9, -2.9], [3.9, -2.95]];

export function Piece({ kind, i, world, indoors }: { kind: Prop; i: number; world: World; indoors: boolean }) {
  const tint = world.tints[kind], hand = useRef<Mesh>(null), lamp = useRef<Mesh>(null), front = useRef<Group>(null), rear = useRef<Group>(null);
  switch (kind) {
    case "stove": return <Stove />;
    case "shelf": return <Shelf place={world.place} seed={i} />;
    case "table": return <Table />;
    case "chairs": return <><Chair at={[-0.35, 0, 0]} turn={0.35} /><Chair at={[0.4, 0, 0.1]} turn={-0.4} /></>;
    case "desk": return <Desk />;
    case "bed": return <Bed tint={tint} />;
    case "throne": return <Throne />;
    case "blackboard": return <Blackboard />;
    case "screens": return <Screens />;
    case "stall": return <ChaiStall />;
    case "canopy": return <group position={[-1.7 * 0.75, -0.21, 0]} scale={0.75}><Shelter /></group>;
    case "bench": return <group scale={1.25}><Bench /></group>;
    case "trunks": return <><Trunk at={[-0.1, 0.25, 0]} size={[0.8, 0.5, 0.5]} turn={0.2} color="#7c2f28" /><Trunk at={[-0.05, 0.65, 0]} size={[0.55, 0.3, 0.36]} turn={-0.15} color="#6d5a35" /><Trunk at={[0.62, 0.19, 0.2]} size={[0.5, 0.36, 0.34]} turn={-0.4} color="#3d4f56" /></>;
    case "pots": return <>{([[-0.35, 0, 1.3], [0.25, 0.1, 1], [0, 0.42, 0.7]] as const).map(([x, z, s]) => <Turned key={x} at={[x, 0, z]} profile={POT} scale={s}><Stuff of="plaster" tile={1.4} color={tint ?? (s === 1 ? "#8C4A2A" : "#A9583A")} side={DoubleSide} /></Turned>)}<Turned at={[-0.35, 0.5, 0]} profile={POT} scale={0.85}><Brass /></Turned></>;
    case "rocks": return <Rocks seed={i} />;
    case "train": return <group position={[0, 0.1, 0]} scale={0.9}><Locomotive front={front} rear={rear} /></group>;
    case "lamp": return indoors ? <FloorLamp tint={tint} /> : <LampPost at={[0, 0, 0]} power={world.sky === "day" ? 3 : 14} />;
    case "tree": case "palm": return <Tall kind={kind === "palm" ? "palm" : world.wear > 0.9 ? "dead" : "broad"} seed={i % 3} green={greenOf(world)} />;
    case "plants": return <Plants seed={i} />;
    case "pillar": return <group scale={[1.9, 1.62, 1.9]}><Turned profile={COLUMN}><Stuff of="plaster" color="#d2bd98" /></Turned></group>;
    case "bell": return <group>{[-0.45, 0.45].map((x) => <Rod key={x} at={[x, 0.95, 0]} r={0.05} l={1.9} sides={12}><Wood color="#7a5236" /></Rod>)}<Box at={[0, 1.9, 0]} size={[1.2, 0.1, 0.14]}><Wood color="#8f5f3c" /></Box><group position={[0, 1.2, 0]} scale={1.5}><StationBell /></group></group>;
    case "signal": return <group scale={0.95}><Signal lamp={lamp} /></group>;
    case "auto": return <group rotation={[0, i % 2 ? -0.7 : 0.7 + Math.PI / 2, 0]}><Autorickshaw /></group>;
    case "boat": return <Boat tint={tint} />;
    case "clock": return <group position={[2.75, 2.95, world.backdrop === "arches" ? -3.05 : -3.62]} scale={1.15}><StationClock hand={hand} /></group>;
    case "flags": return <><Flags z={-2.75} tint={tint} />{!indoors && [-5.6, 5.6].map((x) => <Rod key={x} at={[x, 1.85, -2.75]} r={0.035} r2={0.05} l={3.7} sides={10}><Wood color="#6b4b34" /></Rod>)}</>;
    case "moon": return <group position={[-9, 9.5, -40]} userData={{ live: true }}><mesh><circleGeometry args={[1.7, 56]} /><meshBasicMaterial color={[2, 1.85, 1.5]} fog={false} /></mesh></group>;
    default: return <Thing kind={kind} i={i} tint={tint} />;
  }
}

function FloorLamp({ tint }: { tint?: string }) {
  return <group><Turned profile={[[0, 0], [0.2, 0], [0.18, 0.04], [0.03, 0.08], [0, 0.08]]}><Brass /></Turned><Rod at={[0, 0.85, 0]} r={0.017} l={1.6}><Brass /></Rod><mesh position={[0, 1.75, 0]} userData={{ live: true }}><cylinderGeometry args={[0.17, 0.31, 0.38, 32, 1, true]} /><meshStandardMaterial color={tint ?? "#e8c48a"} emissive={tint ?? "#ffb25a"} emissiveIntensity={0.75} side={DoubleSide} roughness={0.9} /></mesh><pointLight position={[0, 1.6, 0.25]} color="#ffbf78" intensity={9} distance={6} decay={2} /></group>;
}
const greenOf = (w: World) => (w.air.includes("leaves") ? "#c98a3a" : w.place === "forest" ? "#6f9150" : w.floor === "snow" ? "#5f7a62" : w.floor === "sand" ? "#92a05a" : "#8fae62");
function Tall({ kind, seed, green }: { kind: Species; seed: number; green: string }) {
  const items = useMemo<Planted[]>(() => [{ kind, seed, x: 0, z: 0, s: 1.15 }], [kind, seed]);
  return <Woods items={items} green={green} />;
}

type Wood_ = { n: number; kinds: Species[]; near: number; far: number; size: [number, number]; gap?: number };
/** Trees set out in depth, never on the playing area. */
function plant(lie: Lie, seed: number, { n, kinds, near, far, size, gap = 5.4 }: Wood_, path: boolean): [Planted[], Planted[]] {
  const front: Planted[] = [], back: Planted[] = [];
  for (let i = 0; i < n; i += 1) {
    const z = -near - hash(i, seed) ** 1.3 * (far - near), wide = 8 + -z * 0.62, x = (hash(i, seed + 1) * 2 - 1) * wide;
    if (z > -4.4 && Math.abs(x) < gap) continue;
    const r = Math.hypot(x, z); if (path && ((r > 9.5 && r < 21) || (kinds[0] === "pine" && r < 21 && Math.abs(x) < 5))) continue;
    const kind = kinds[Math.floor(hash(i, seed + 2) * kinds.length)];
    (z > -9 ? front : back).push({ kind, x, z, y: groundAt(lie, x, z), s: size[0] + hash(i, seed + 3) * (size[1] - size[0]), seed: Math.floor(hash(i, seed + 4) * 3) });
  }
  return [front, back];
}
function Forest({ lie, seed, green, ...w }: { lie: Lie; seed: number; green: string } & Wood_) {
  const { n, near, far } = w, kinds = w.kinds.join(), path = useContext(Orbit) && !useContext(Skyless), [front, back] = useMemo(() => plant(lie, seed, w, path), [lie, seed, n, near, far, kinds, path]); // eslint-disable-line react-hooks/exhaustive-deps
  return <><Woods items={front} green={green} /><Woods items={back} green={green} shadow={false} /></>;
}

const GROUND: Partial<Record<World["floor"], { of: "turf" | "soil" | "dune" | "drift" | "paving"; tile: number; color: string; second: string }>> = {
  grass: { of: "turf", tile: 0.42, color: "#9aae68", second: "#b3a568" }, sand: { of: "dune", tile: 0.3, color: "#e2c298", second: "#cfa877" }, earth: { of: "soil", tile: 0.34, color: "#b08258", second: "#8f6c4c" }, snow: { of: "drift", tile: 0.3, color: "#d3deea", second: "#b9cadc" }, stone: { of: "paving", tile: 0.3, color: "#c2b8aa", second: "#a39c94" },
};
/** Water lies on the ground when it rains, so the floor mirrors what stands on it. */
export const mirrored = (w: World) => !GROUND[w.floor] || (w.floor === "stone" && (w.air.includes("rain") || w.sky === "storm"));
/** Open ground runs to the horizon; a laid floor ends where the walls do. */
function Floor({ world, open, lie, front }: { world: World; open: boolean; lie: Lie; front?: number }) {
  const { floor, wall, place, wear } = world, rocky = floor === "stone" && (lie === "rocky" || world.backdrop === "cave"), soft = rocky ? { of: "soil" as const, tile: 0.3, color: "#a8a29a", second: "#857f78" } : GROUND[floor], compile = useMemo(() => wetGround(0), []);
  if (soft && open && !(mirrored(world) && lie === "flat")) {
    const reef = world.backdrop === "reef";
    return (
      <>
        <Land lie={world.backdrop === "cave" ? "flat" : lie} of={soft.of} tile={soft.tile} color={soft.color} second={soft.second} back={world.backdrop === "sea" ? -13 : -75} front={front} />
        {floor === "grass" && <Grass lie={lie} color={place === "stadium" ? "#8fb45a" : "#93a85a"} second={place === "stadium" ? "#7fa650" : "#b09c55"} tall={place === "stadium" ? 0.07 : place === "forest" ? 0.34 : 0.22} amount={place === "stadium" ? 1 : 1.25} flowers={place === "garden" ? 1 : place === "village" || place === "wedding" ? 0.45 : place === "forest" ? 0.25 : 0} />}
        <Scatter lie={lie} seed={3} count={floor === "stone" ? 260 : 520} size={[0.014, floor === "earth" || world.backdrop === "peaks" || world.backdrop === "cave" ? 0.13 : 0.05]} colors={reef ? ["#e6d2b0", "#d98f78", "#b8a0b8"] : floor === "sand" ? ["#efe2c8", "#c9a57c", "#a58868"] : ["#a49a8e", "#8a8178", "#bdb2a2"]} />
        {(place === "forest" || world.air.includes("leaves")) && <Scatter lie={lie} seed={11} count={900} size={[0.035, 0.085]} lift={0.012} flat colors={world.air.includes("leaves") ? ["#c4742c", "#a8481f", "#d9a83a"] : ["#8a6a3c", "#6f5a34", "#a07c42"]} />}
      </>
    );
  }
  const S = (() => {
    const p = { onBeforeCompile: compile, customProgramCacheKey: () => "wet0" };
    switch (floor) {
      case "stone": return mirrored(world) ? <Stuff of="platform" tile={0.36} color="#a7a0a2" {...p} /> : <Stuff of="paving" tile={0.42} color="#b9b0a4" />;
      case "tile": return ["palace", "museum", "airport", "hospital", "office"].includes(place) ? <Stuff of="marble" tile={place === "hospital" || place === "office" ? 0.62 : 0.46} color={place === "airport" ? "#b9bec2" : place === "hospital" ? "#bfd0ca" : place === "office" ? "#a9a49c" : "#f0e6d6"} {...p} /> : <Stuff of="tiles" tile={place === "bathroom" ? 0.6 : 0.34} color={`#${new Color(wall).lerp(new Color("#f4eee2"), place === "restaurant" || place === "rooftop" ? 0.25 : 0.6).getHexString()}`} {...p} />;
      case "metal": return <Stuff of="deckplate" tile={0.34} color="#a9b1ba" metalness={0.5} {...p} />;
      case "deck": return <Stuff of="planks" tile={0.3} color="#b28a60" {...p} />;
      case "carpet": return <Stuff of="knit" tile={1.3} color={wall} />;
      case "wood": return <Stuff of="planks" tile={0.34} color={wear > 0.6 ? "#94785c" : "#b98a63"} {...p} />;
      default: return soft && <Stuff of={soft.of} tile={soft.tile} color={soft.color} />;
    }
  })();
  const wide = open && lie === "flat" && world.backdrop !== "sea" && place !== "rooftop";
  return <Box at={[0, -0.35, wide ? -3 : 0.6]} size={[wide ? 60 : open ? 16 : 14.2, 0.7, wide ? 22 : 9.4]}>{S}</Box>;
}

function Backdrop({ world, sky, still }: { world: World; sky: Sky; still: boolean }) {
  const { backdrop, wall, place, floor } = world, night = sky === "night", of = heavenOf(sky), seed = world.layout * 13 + 5, lie = lieOf(world), green = greenOf(world);
  const heavens = <Heavens of={of} still={still} />, snowy = floor === "snow", dry = floor === "sand", dead = world.wear > 0.9;
  switch (backdrop) {
    case "hills": return <>{heavens}{dry ? null : <Range rock="#7f8f94" foot="#7c8f6a" snow={0} tall={7} seed={2} />}<Forest lie={lie} seed={seed} green={green} kinds={dry ? ["palm", "bush"] : dead ? ["dead", "bush"] : ["broad", "broad", "bush"]} n={dry ? 14 : 46} near={4.6} far={34} size={dry ? [0.6, 1.2] : [0.9, 1.9]} />{place === "farm" && <Crops />}{Array.from({ length: 7 }, (_, i) => { const x = (hash(i, seed) - 0.5) * 24, z = -5 - hash(i, seed + 1) * 9; return <Boulder key={i} seed={i % 5} at={[x, groundAt(lie, x, z), z]} s={0.35 + hash(i, 4) * 0.8} color={dry ? "#d0a57a" : "#a8a199"} />; })}</>;
    case "trees": return <>{heavens}{place === "forest" ? <><Forest lie={lie} seed={seed} green={green} kinds={dead ? ["dead"] : ["tall", "tall", "broad"]} n={74} near={3.6} far={30} size={[1.7, 2.9]} /><Forest lie={lie} seed={seed + 7} green="#86a455" kinds={["bush"]} n={64} near={2.9} far={20} size={[0.6, 1.5]} /></> : <><Forest lie={lie} seed={seed} green={green} kinds={dead ? ["dead"] : ["broad"]} n={44} near={4.8} far={30} size={[1.2, 2.1]} /><Hedge green="#7f9f52" /></>}</>;
    case "peaks": return <>{heavens}<Range rock={snowy ? "#8b96a4" : wall} foot={snowy ? "#dfe8f2" : "#7a8066"} snow={snowy ? 0.95 : 0.52} tall={15} seed={world.layout} /><Forest lie={lie} seed={seed} green={green} kinds={["pine"]} n={62} near={4.8} far={24} size={[0.9, 2]} />{Array.from({ length: 12 }, (_, i) => { const x = (hash(i, seed) - 0.5) * 26, z = -4 - hash(i, seed + 1) * 9; return <Boulder key={i} seed={i % 5} at={[x, groundAt(lie, x, z), z]} s={0.4 + hash(i, 4) ** 2 * 1.5} color={snowy ? "#b9c4d0" : "#a09a94"} />; })}</>;
    case "sea": return <>{heavens}<Sea of={of} still={still} rough={sky === "storm" ? 1.9 : 1} shore={floor === "deck" ? 12 : -3.2} level={floor === "deck" ? -1.6 : -0.1} deep={sky === "storm" ? "#10242c" : undefined} shallow={sky === "storm" ? "#3a5a5c" : undefined} />{floor === "deck" ? <><Rail z={-3.7} /><Box at={[0, -0.5, -3.95]} size={[15, 1.2, 0.3]}><Wood color="#6b4228" /></Box></> : <><group position={[16, -1.5, 10]}><Range rock="#77858a" foot="#6d8064" snow={0} tall={5} seed={4} /></group><Beach green={green} /></>}</>;
    case "skyline": return place === "stadium" ? <>{heavens}<Stands night={night} /><Box at={[0, 0.02, -0.4]} size={[2.7, 0.035, 9]}><Stuff of="soil" tile={0.4} color="#d2b88c" /></Box></>
      : place === "fair" ? <>{heavens}<BigWheel at={[4.6, 0, -12]} still={still} night={night} /><City night={night} glow={sky === "sunset" ? 0.6 : 0.08} wall={wall} from={-34} low /><Tents /></>
      : place === "rooftop" ? <>{heavens}<City night={night} glow={sky === "sunset" ? 0.7 : 0.06} wall={wall} base={-4.6} from={-8} /><RoofEdge wall={wall} /></>
      : <>{heavens}<City night={night} glow={sky === "sunset" ? 0.7 : sky === "storm" ? 0.5 : 0.06} wall={wall} from={-5.6} /><Cables y={4.2} z={-3.4} /><Box at={[0, 0.06, -3.6]} size={[60, 0.13, 1.5]}><Stuff of="paving" tile={0.6} color="#a9a29a" /></Box></>;
    case "houses": return <>{heavens}<Houses /><City night={night} glow={sky === "sunset" ? 0.6 : 0.06} wall={wall} from={-8.5} low /><Cables /><Bazaar /></>;
    case "cave": return <><group position={[0, -1, 0]}>{heavens}</group><CaveMouth color={wall} /></>;
    case "reef": return <>{heavens}<Reef still={still} /></>;
    case "glass": return <>{heavens}<GlassHall night={night} /></>;
    case "stage": return <ShowStage color={wall} place={place} still={still} />;
    case "arches": return <><Hall color={wall} cloth={`#${new Color(wall).offsetHSL(0.45, 0.2, -0.2).getHexString()}`} place={place} night={night} />{styleOf(place).rug && <Rug color={styleOf(place).rug!} />}</>;
    case "shrine": return <>{heavens}<Shrine color={wall} /><Forest lie={lie} seed={seed} green={green} kinds={["broad", "palm"]} n={34} near={9} far={30} size={[1.3, 2.4]} /></>;
    case "mansion": return <>{heavens}<Mansion /><Forest lie={lie} seed={seed} green="#5a6a4a" kinds={["dead", "dead", "bush"]} n={46} near={3.8} far={26} size={[0.9, 1.9]} /></>;
    case "space": return <><Heavens of={VOID} still /><Bridge wall={wall} /></>;
    default: return <><Room world={world} still={still} />{(styleOf(place).rug || world.small.includes("rug")) && <Rug color={styleOf(place).rug ?? "#7c3a34"} />}</>;
  }
}
const VOID = { ...heavenOf("night"), top: "#020308", mid: "#04060f", low: "#080a16", glow: "#0d1022", disc: 0, cloud: 0.12, lit: "#2a2050", shade: "#05060f" };
const lieOf = (w: World): Lie => w.backdrop === "hills" ? (w.floor === "sand" ? "dunes" : "hills") : w.backdrop === "peaks" ? "rocky" : w.backdrop === "sea" ? (w.floor === "deck" ? "flat" : "shore") : w.backdrop === "reef" ? "dunes" : w.backdrop === "trees" || w.backdrop === "mansion" ? "plain" : "flat";
function Hedge({ green }: { green: string }) {
  const items = useMemo<Planted[]>(() => Array.from({ length: 26 }, (_, i) => ({ kind: "bush", x: -8.1 + i * 0.65, z: -4 - hash(i, 2) * 0.4, s: 0.95 + hash(i, 1) * 0.35, seed: i % 3 })), []);
  return <Woods items={items} green={green} />;
}
/** Rows of something green and nearly ripe. */
function Crops() {
  const items = useMemo<Planted[]>(() => Array.from({ length: 240 }, (_, i) => { const x = -11 + (i % 40) * 0.56 + hash(i, 1) * 0.12, z = -4.1 - Math.floor(i / 40) * 0.95; return { kind: "bush", x, z, y: groundAt("hills", x, z), s: 0.42 + hash(i, 2) * 0.16, seed: i % 3 }; }), []);
  return <Woods items={items} green="#9db04e" shadow={false} />;
}
function Beach({ green }: { green: string }) {
  const items = useMemo<Planted[]>(() => ([[-6.4, -1.6, 1.5], [-7.6, -0.2, 1.25], [6.6, -1.2, 1.6], [7.9, -2, 1.3]] as const).map(([x, z, s], i) => ({ kind: "palm", x, z, s, seed: i % 3 })), []);
  return <><Woods items={items} green={green} />{[[-6.8, -4.2, 0.9], [-5.4, -4.9, 0.5], [7.4, -4.6, 1.1]].map(([x, z, s], i) => <Boulder key={x} seed={i} at={[x, -0.1, z]} s={s} color="#8f8a86" />)}</>;
}
/** Awnings over a market street. */
function Bazaar() {
  return <>{[-6, -3.4, 3.2, 5.9].map((x, i) => <group key={x} position={[x, 2.25, -2.35]} rotation={[0.32, 0, 0]}>{Array.from({ length: 6 }, (_, k) => <Box key={k} at={[-0.88 + k * 0.35, 0, 0]} size={[0.35, 0.02, 1.2]}><Fabric c={k % 2 ? "#efe4cc" : ["#b8432f", "#3f7f86", "#c98a2c", "#5f7f45"][i]} /></Box>)}{[-1, 1].map((d) => <Rod key={d} at={[d * 1, -1.05, 0.5]} r={0.026} l={2.2} turn={[-0.32, 0, 0]} sides={8}><Wood color="#7a5a3c" /></Rod>)}</group>)}</>;
}
/** Striped tents behind a fairground. */
function Tents() {
  return <>{([[-6.4, -9, 1.5, "#c4392f"], [-1.6, -12, 1.8, "#3f7f9a"], [9.4, -10, 1.6, "#d89a2c"]] as const).map(([x, z, s, c]) => <group key={x} position={[x, 0, z]} scale={s} userData={{ live: true }}>{Array.from({ length: 16 }, (_, k) => <React.Fragment key={k}><mesh><cylinderGeometry args={[1.7, 1.7, 2.4, 2, 1, true, k * 0.3927, 0.3927]} /><Fabric c={k % 2 ? "#efe6d2" : c} two /></mesh><mesh position={[0, 1.95, 0]}><coneGeometry args={[2, 1.5, 2, 1, true, k * 0.3927, 0.3927]} /><Fabric c={k % 2 ? "#efe6d2" : c} two /></mesh></React.Fragment>)}<mesh position={[0.2, 2.95, 0]}><planeGeometry args={[0.45, 0.24]} /><Fabric c={c} two /></mesh></group>)}</>;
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
    <group position={open ? [left * 4.5, 1.12, -2.05] : world.place === "cinema" ? [0, 4.66, -2.1] : [0, 3.42, world.backdrop === "arches" || world.backdrop === "stage" || world.backdrop === "space" || world.backdrop === "glass" ? -3.05 : -3.62]} rotation={[0, open ? left * -0.34 : 0, open ? 0.015 : 0]} scale={open ? 0.52 : 0.82}>
      <Box size={[2.62, 0.78, 0.07]} r={0.015}><Wood color="#5b3f29" /></Box>
      <mesh position={[0, 0, 0.037]}><planeGeometry args={[2.5, 0.68]} /><meshStandardMaterial map={sign} roughness={0.75} emissive="#ffffff" emissiveMap={sign} emissiveIntensity={style === "neon" ? 0.8 : 0.22} /></mesh>
      {open ? [-0.95, 0.95].map((x) => <Rod key={x} at={[x, -1.1, -0.06]} r={0.05} l={2.4} sides={10}><Wood color="#6d4a30" /></Rod>) : [-0.95, 0.95].map((x) => <Rod key={x} at={[x, 0.52, 0]} r={0.012} l={0.4} sides={6}><Iron /></Rod>)}
    </group>
  );
}

const OUTDOORS = new Set<World["backdrop"]>(["houses", "hills", "trees", "sea", "peaks", "skyline", "cave", "reef", "shrine", "mansion"]);

/** Where the camera stands for a set: low out of doors, so there is a horizon and a sky. */
export const viewOf = (w: World): { y: number; z: number; aim: number } => (OUTDOORS.has(w.backdrop) || w.backdrop === "glass" || w.backdrop === "space" ? { y: 2.75, z: 12, aim: 1.75 } : { y: 3.35, z: 11.4, aim: 1.6 });

/** Somewhere else for the station to stand: the ground and everything behind it, without a stage of its own. */
export function settingOf(place: ScenePlace, sky: World["sky"] | null, weather: readonly string[]) {
  const world = worldFor(place === "moon" ? "space" : place), open = OUTDOORS.has(world.backdrop) || place === "moon";
  const hour: Sky = place === "moon" || place === "space" ? "void" : world.backdrop === "reef" ? "water" : world.backdrop === "space" || world.backdrop === "stage" ? "night" : sky ?? world.sky;
  return { world: { ...world, sky: sky ?? world.sky, air: weather as World["air"] }, open, /** Scenery on every side. */ round: open && world.backdrop !== "cave" && world.backdrop !== "reef", sky: hour, indoors: !(open || world.backdrop === "glass" || world.backdrop === "space") || world.backdrop === "cave" };
}
export function Surroundings({ place, setting, still }: { place: ScenePlace; setting: ReturnType<typeof settingOf>; still: boolean }) {
  const { world, open, sky, round } = setting;
  const all = place === "moon" ? <Lunar /> : <><Floor world={world} open={open} lie={lieOf(world)} front={round ? 16 : undefined} /><Backdrop world={world} sky={sky} still={still} /></>;
  return (
    <>
      <Unlit key={`${place}${sky}`}><Orbit.Provider value={round}><Merged>
        {all}{round && <Behind>{all}</Behind>}
      </Merged></Orbit.Provider></Unlit>
      <Wind still={still} />
      {world.backdrop === "reef" && <Drift of="bubbles" still={still} />}
    </>
  );
}

const earth = once(() => draw(1024, 512, (c) => {
  const sea = c.createLinearGradient(0, 0, 0, 512);
  sea.addColorStop(0, "#cfe6f2"); sea.addColorStop(0.12, "#2f73b4"); sea.addColorStop(0.5, "#1c5aa6"); sea.addColorStop(0.88, "#2f73b4"); sea.addColorStop(1, "#eef6fa");
  c.fillStyle = sea; c.fillRect(0, 0, 1024, 512);
  const spot = (n: number, colours: string[], big: number, low: number, high: number, a: number) => { for (let i = 0; i < n; i += 1) { const g = Math.floor(hash(i, n) * 7), x = (hash(g, 5) + (hash(i, 9) - 0.5) * 0.2) * 1024, y = (low + (hash(g, 8) * 0.8 + hash(i, 11) * 0.2) * (high - low)) * 512; c.globalAlpha = a; c.fillStyle = colours[i % colours.length]; c.beginPath(); c.ellipse(x, y, big * (0.3 + hash(i, 3)), big * (0.2 + hash(i, 4) * 0.7), hash(i, 6) * 3, 0, 7); c.fill(); } };
  spot(420, ["#4f7f3f", "#6d8b45", "#a98d58", "#3f6d3a"], 34, 0.18, 0.8, 0.5);
  spot(260, ["#ffffff"], 30, 0.06, 0.94, 0.12);
}));
/** The Moon: grey dust, craters, boulders, and home hanging over the horizon. */
function Lunar() {
  const back = useContext(Skyless);
  return (
    <>
      <Heavens of={heavenOf("void")} still />
      <Land lie="plain" of="plaster" tile={0.35} color="#b4b1ae" second="#85838a" front={16} />
      {Array.from({ length: 15 }, (_, i) => { const side = i % 2 ? 1 : -1, x = side * (1.5 + hash(i, 3) * 13), z = -4.6 - hash(i, 4) * 13, r = 0.5 + hash(i, 5) * 1.5; return <mesh key={i} position={[x, groundAt("plain", x, z) + 0.02, z]} rotation={[-Math.PI / 2, 0, i]} scale={[r, r * 0.95, 0.7]} receiveShadow castShadow><torusGeometry args={[0.8, 0.2, 14, 40]} /><Stuff of="plaster" tile={1.4} color="#8e8c8d" /></mesh>; })}
      {Array.from({ length: 16 }, (_, i) => { const x = (hash(i, 13) - 0.5) * 24, z = -3.9 - hash(i, 14) * 10; return <Boulder key={i} seed={i % 6} at={[x, groundAt("plain", x, z), z]} s={0.25 + hash(i, 15) * 0.8} color="#8b8989" />; })}
      {!back && <mesh position={[8.2, 6.6, -30]} rotation={[0.3, 1.2, 0.4]} userData={{ live: true }}><sphereGeometry args={[2.9, 48, 32]} /><meshStandardMaterial map={earth()} emissive="#ffffff" emissiveMap={earth()} emissiveIntensity={0.3} roughness={0.6} fog={false} /></mesh>}
    </>
  );
}

const CENTRE: V3 = [0, 0, 0.1];
const FLAT = [0], NONE: number[] = [];
/** Puts a world together: its ground, what is behind it, its things in their places, its hour, its weather and its name. */
export function BuiltSet({ world, lighting, rain, still, children }: { world: World; lighting: LightingTheme; rain: number; still: boolean; children: React.ReactNode }) {
  const slots = ARRANGED[world.layout], edges = SIDE[world.layout], open = OUTDOORS.has(world.backdrop);
  // Nobody hangs a picture on the sky.
  const back = world.props.filter((k) => BACK.includes(k) && !(k === "portraits" && open)).sort((a, b) => BACK.indexOf(a) - BACK.indexOf(b)).slice(0, slots.length);
  const side = world.props.filter((k) => !BACK.includes(k) && !HUNG.includes(k)).slice(0, edges.length);
  const hung = world.props.filter((k, i, all) => HUNG.includes(k) && all.indexOf(k) === i);
  const sig = JSON.stringify(world), palette = THEME_PALETTES[lighting], over = world.small.filter((k) => OVERHEAD.has(k)), low = world.small.filter((k) => !OVERHEAD.has(k));
  const sky: Sky = world.backdrop === "reef" ? "water" : world.backdrop === "space" || world.backdrop === "stage" ? "night" : world.backdrop === "cave" && world.sky === "storm" ? "night" : world.sky;
  const night = sky === "night", lie = lieOf(world), aloft = open || world.backdrop === "glass" || world.backdrop === "space", mist = world.backdrop === "reef" ? 0.92 : (world.air.includes("mist") ? (world.backdrop === "peaks" ? 0.25 : 0.55) : 0) + (sky === "storm" ? 0.3 : 0);
  const wet = Math.max(rain, world.air.includes("rain") ? 1.6 : 0, sky === "storm" ? 0.8 : 0), dry = !open || world.backdrop === "reef" || world.backdrop === "cave";
  return (
    <Shell
      lighting={lighting} still={still} sig={sig} open day={!night} floors={mirrored(world) ? FLAT : NONE} view={viewOf(world)} aperture={open ? 0.007 : 0.01}
      light={<OpenLight key={`${sky}${open}`} sky={sky} palette={palette} indoors={!aloft || world.backdrop === "cave"} glow={world.glow} mist={mist} polished={mirrored(world)} />}
      set={
        <React.Fragment key={sig}>
          <Floor world={world} open={open} lie={lie} />
          <Backdrop world={world} sky={sky} still={still} />
          <Name world={world} open={open} />
          {back.map((k, i) => <group key={i} position={[slots[i][0], 0, slots[i][1]]} rotation={[0, slots[i][2], 0]}><Piece kind={k} i={i} world={world} indoors={!open} /></group>)}
          {world.centre && <group position={CENTRE}>{world.centre === "table" ? <Table long={3.5} /> : <Piece kind={world.centre} i={2} world={world} indoors={!open} />}</group>}
          {side.map((k, i) => <group key={i} position={[edges[i][0], 0, edges[i][1]]}><Piece kind={k} i={i} world={world} indoors={!open} /></group>)}
          {hung.map((k, i) => <Piece key={k} kind={k} i={i} world={world} indoors={!open} />)}
          {over.map((k) => <Over key={k} kind={k} open={open} night={night} />)}
          {low.map((k, i) => <group key={k} position={[NOOKS[i][0], 0, NOOKS[i][1]]} rotation={[0, (hash(i, world.layout) - 0.5) * 0.7, 0]}><Small kind={k} i={i} /></group>)}
          {open && world.wear > 0.8 && <Rubble />}
        </React.Fragment>
      }
    >
      <Wind still={still} />
      {!dry && <Rainfall amount={() => wet} still={still} />}
      {world.air.map((k) => (k === "rain" ? null : k === "mist" ? <Mist key={k} color={night ? "#5c6a90" : sky === "sunset" ? "#d9a08a" : "#dfe6ea"} thick={open ? 1 : 0.45} still={still} /> : <Drift key={k} of={k} still={still} />))}
      {world.backdrop === "reef" && <Drift of="bubbles" still={still} />}
      {children}
    </Shell>
  );
}
