"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { AdditiveBlending, BoxGeometry, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedMesh, Object3D, PlaneGeometry, type Group } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Place, World } from "@/lib/project/world";
import { hash } from "./paint";
import { Box, Brass, Bulb, foldGeometry, Iron, PendantLamp, Rod, Steel, Stuff, Turned, type V3 } from "./props";
import { draw, once } from "./textures";

/* Indoors and in town: walls, windows, daylight falling in, and streets of buildings. */

const LIVE = { live: true };
const SIDE: V3 = [0, 0, Math.PI / 2], FRONT: V3 = [Math.PI / 2, 0, 0];
const Timber = ({ c = "#8a6244", tile = 1 }: { c?: string; tile?: number }) => <Stuff of="planks" tile={tile} color={c} />;
const Wall = ({ c, tile = 0.4 }: { c: string; tile?: number }) => <Stuff of="wall" tile={tile} color={c} />;
const shift = (hex: string, h: number, s: number, l: number) => `#${new Color(hex).offsetHSL(h, s, l).getHexString()}`;
const toward = (hex: string, to: string, k: number) => `#${new Color(hex).lerp(new Color(to), k).getHexString()}`;

/* ---------- windows ---------- */

const OUTSIDE: Record<World["sky"], [string, string, string]> = { day: ["#a9d4ee", "#e9f3f4", "#6d8f58"], dawn: ["#b9b4cc", "#ffd9b0", "#7a6a5c"], sunset: ["#c8707a", "#ffb968", "#5a3a3c"], storm: ["#56646f", "#8e9a9e", "#39443f"], night: ["#0b1026", "#1c2748", "#0a0d14"] };
const views = new Map<string, ReturnType<typeof draw>>();
/** What is out of the window, as far out of focus as it would be. */
function view(sky: World["sky"], rain: boolean) {
  const key = `${sky}${rain}`;
  let t = views.get(key);
  if (!t) views.set(key, (t = draw(256, 256, (c) => {
    const [top, low, dark] = OUTSIDE[sky], g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, top); g.addColorStop(0.75, low); g.addColorStop(1, low); c.fillStyle = g; c.fillRect(0, 0, 256, 256);
    c.filter = "blur(7px)";
    for (let i = 0; i < 26; i += 1) { c.globalAlpha = 0.75; c.fillStyle = shift(dark, 0, 0, (hash(i, 3) - 0.5) * 0.16); c.beginPath(); c.arc(hash(i, 1) * 256, 214 + hash(i, 2) * 50, 18 + hash(i, 4) * 30, 0, 7); c.fill(); }
    if (sky === "night") for (let i = 0; i < 12; i += 1) { c.globalAlpha = 0.9; c.fillStyle = ["#ffc56a", "#ffe2a8", "#8fc0ff"][i % 3]; c.beginPath(); c.arc(hash(i, 6) * 256, 180 + hash(i, 7) * 50, 3 + hash(i, 8) * 4, 0, 7); c.fill(); }
    if (!rain) return;
    c.filter = "none"; c.globalAlpha = 0.5;
    for (let i = 0; i < 90; i += 1) { const x = hash(i, 9) * 256, y = hash(i, 10) * 256, l = hash(i, 11) ** 3 * 70; c.fillStyle = i % 2 ? "#e8f0f8" : "#5d6a78"; c.fillRect(x, y - l, 1.4, l); c.beginPath(); c.arc(x + 0.7, y, 1.2 + hash(i, 12) * 1.6, 0, 7); c.fill(); }
  })));
  return t;
}
const shaft = once(() => draw(64, 256, (c) => { const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.filter = "blur(5px)"; c.fillStyle = g; for (const x of [12, 34]) c.fillRect(x, 4, 17, 250); }));
const patch = once(() => draw(128, 128, (c) => { c.filter = "blur(5px)"; c.fillStyle = "#fff"; for (const x of [18, 68]) for (const y of [14, 50, 86]) c.fillRect(x, y, 42, 28); }));

/** A tall casement with a sill, a grille and, if wanted, curtains. Facing +z. */
function Casement({ sky, rain, curtain, w = 1.35, h = 1.85, frame, grille }: { sky: World["sky"]; rain: boolean; curtain?: string; w?: number; h?: number; frame: string; grille?: boolean }) {
  const cloth = useMemo(() => (curtain ? foldGeometry(0.62, h + 0.42, 4, 0.045, 0) : null), [curtain, h]);
  useEffect(() => () => cloth?.dispose(), [cloth]);
  const wood = <Timber c={frame} tile={1.4} />;
  return (
    <group>
      <mesh position={[0, 0, 0.012]} userData={LIVE}><planeGeometry args={[w, h]} /><meshBasicMaterial map={view(sky, rain)} color={sky === "night" ? "#8fa0c8" : "#ffffff"} fog={false} /></mesh>
      <mesh position={[0, 0, 0.03]} userData={LIVE}><planeGeometry args={[w, h]} /><meshPhysicalMaterial transparent opacity={0.13} roughness={0.04} metalness={0.2} color="#e6f0ff" /></mesh>
      {[-1, 1].map((d) => <Box key={d} at={[d * (w / 2 + 0.05), 0, 0.06]} size={[0.12, h + 0.2, 0.16]}>{wood}</Box>)}
      {[-1, 1].map((d) => <Box key={d} at={[0, d * (h / 2 + 0.05), 0.06]} size={[w + 0.2, 0.12, 0.16]}>{wood}</Box>)}
      <Box at={[0, 0, 0.05]} size={[0.07, h, 0.07]}>{wood}</Box>
      {[-1, 1].map((d) => <Box key={d} at={[0, d * h * 0.17, 0.045]} size={[w, 0.04, 0.045]}>{wood}</Box>)}
      {grille && Array.from({ length: 6 }, (_, i) => <Rod key={i} at={[(i - 2.5) * (w / 6), 0, 0.09]} r={0.011} l={h} sides={6}><Iron /></Rod>)}
      <Box at={[0, -h / 2 - 0.12, 0.14]} size={[w + 0.4, 0.07, 0.32]}>{wood}</Box>
      {cloth && <><Rod at={[0, h / 2 + 0.2, 0.2]} r={0.022} l={w + 1.15} turn={SIDE}><Brass /></Rod>{[-1, 1].map((d) => <mesh key={d} castShadow receiveShadow geometry={cloth} position={[d * (w / 2 + 0.2), -0.02, 0.2]}><Stuff of="cloth" tile={2} color={curtain} side={DoubleSide} /></mesh>)}</>}
    </group>
  );
}
/** Daylight coming through a window: a beam in the dusty air and a bright patch on the floor. */
function Daylight({ x, sky }: { x: number; sky: World["sky"] }) {
  const beam = useMemo(() => {
    const g = new BufferGeometry(), w = 0.72, dx = x > 0 ? -1.5 : 1.5;
    g.setAttribute("position", new Float32BufferAttribute([x - w, 3.05, -3.5, x + w, 3.05, -3.5, x + dx + w * 1.5, 0.02, 0.6, x + dx - w * 1.5, 0.02, 0.6], 3));
    g.setAttribute("uv", new Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    return g;
  }, [x]);
  useEffect(() => () => beam.dispose(), [beam]);
  if (sky === "night" || sky === "storm") return null;
  const c = { day: "#fff3d6", dawn: "#ffcf9c", sunset: "#ff9f5a" }[sky];
  return (
    <group userData={LIVE}>
      <mesh geometry={beam}><meshBasicMaterial map={shaft()} color={c} transparent opacity={0.2} blending={AdditiveBlending} depthWrite={false} side={DoubleSide} fog={false} /></mesh>
      <mesh position={[x + (x > 0 ? -1.35 : 1.35), 0.012, -0.1]} rotation={[-Math.PI / 2, 0, x > 0 ? 0.36 : -0.36]}><planeGeometry args={[2, 2.7]} /><meshBasicMaterial map={patch()} color={c} transparent opacity={0.3} blending={AdditiveBlending} depthWrite={false} /></mesh>
    </group>
  );
}

/* ---------- a room ---------- */

type Style = { dado: "wood" | "gloss" | "tiles" | "none"; light: "bulb" | "tube"; fan?: boolean; curtain?: string; rug?: string; grille?: boolean; mess: "home" | "work" | "wet" | "metal" | "shop"; art: ("frame" | "calendar" | "notice" | "map" | "shelf")[] };
const PLAIN: Style = { dado: "none", light: "bulb", mess: "work", art: ["frame", "notice"] };
const STYLES: Partial<Record<Place, Style>> = {
  home: { dado: "none", light: "bulb", fan: true, curtain: "#c9824f", rug: "#8a2f2c", mess: "home", art: ["frame", "calendar", "frame"] },
  kitchen: { dado: "tiles", light: "bulb", curtain: "#e2c98c", mess: "shop", art: ["shelf", "calendar"] },
  bedroom: { dado: "wood", light: "bulb", fan: true, curtain: "#5c6a94", rug: "#4a4f78", mess: "home", art: ["frame", "frame"] },
  classroom: { dado: "gloss", light: "tube", fan: true, grille: true, mess: "work", art: ["map", "notice"] },
  office: { dado: "none", light: "tube", fan: true, mess: "work", art: ["notice", "calendar", "map"] },
  hospital: { dado: "tiles", light: "tube", fan: true, curtain: "#9cc4bd", mess: "wet", art: ["notice", "calendar"] },
  bathroom: { dado: "tiles", light: "bulb", mess: "wet", art: ["shelf"] },
  shop: { dado: "gloss", light: "bulb", fan: true, grille: true, mess: "shop", art: ["shelf", "calendar", "shelf"] },
  restaurant: { dado: "gloss", light: "bulb", fan: true, mess: "shop", art: ["frame", "notice", "calendar"] },
  "police station": { dado: "gloss", light: "tube", fan: true, grille: true, mess: "work", art: ["notice", "map", "calendar"] },
  "post office": { dado: "gloss", light: "bulb", fan: true, grille: true, mess: "work", art: ["notice", "map", "calendar"] },
  gym: { dado: "gloss", light: "tube", mess: "metal", art: ["notice"] },
  lab: { dado: "tiles", light: "tube", mess: "metal", art: ["notice", "map"] },
  factory: { dado: "gloss", light: "bulb", grille: true, mess: "metal", art: ["notice"] },
  palace: { dado: "none", light: "bulb", rug: "#8c1f34", mess: "home", art: [] }, courtroom: { dado: "none", light: "bulb", rug: "#6b2430", mess: "work", art: [] }, museum: { dado: "none", light: "bulb", mess: "work", art: [] },
};
export const styleOf = (p: Place) => STYLES[p] ?? PLAIN;

function Fan({ still }: { still: boolean }) {
  const blades = useRef<Group>(null);
  useFrame((_, dt) => { if (blades.current && !still) blades.current.rotation.y += Math.min(dt, 0.05) * 5; });
  return (
    <group position={[0, 3.72, 0.7]}>
      <Rod at={[0, 0.3, 0]} r={0.02} l={0.6}><Steel /></Rod><Rod at={[0, 0, 0]} r={0.13} l={0.13}><Stuff of="paint" color="#e6dfcf" metalness={0.3} /></Rod>
      <group ref={blades} userData={LIVE}>{[0, 1, 2].map((i) => <group key={i} rotation={[0, i * 2.094, 0]}><Box at={[0.6, -0.02, 0]} size={[0.98, 0.012, 0.17]} turn={[0.16, 0, 0]}><Stuff of="paint" color="#d9d0bd" metalness={0.3} /></Box></group>)}</group>
    </group>
  );
}

/** Patterned wool with a border and a fringe. */
const weave = (hex: string) => draw(512, 320, (c) => {
  const pale = toward(hex, "#f0dcb0", 0.75), deep = shift(hex, 0.04, 0, -0.16);
  c.fillStyle = deep; c.fillRect(0, 0, 512, 320); c.strokeStyle = pale; c.lineWidth = 5; c.strokeRect(22, 22, 468, 276); c.fillStyle = hex; c.fillRect(40, 40, 432, 240); c.lineWidth = 2; c.strokeRect(48, 48, 416, 224);
  for (let x = 0; x < 9; x += 1) for (const y of [31, 289]) { c.fillStyle = x % 2 ? pale : "#2c3d52"; c.beginPath(); c.moveTo(56 + x * 50, y - 9); c.lineTo(66 + x * 50, y); c.lineTo(56 + x * 50, y + 9); c.lineTo(46 + x * 50, y); c.fill(); }
  for (let r = 5; r > 0; r -= 1) { c.fillStyle = [pale, deep, "#b88a48", hex, "#2c3d52", pale][r]; c.beginPath(); for (let i = 0; i <= 48; i += 1) { const a = (i / 48) * 6.283, k = r * 15 * (1 + 0.16 * Math.cos(a * 8)); c.lineTo(256 + Math.cos(a) * k * 1.7, 160 + Math.sin(a) * k); } c.fill(); }
  for (let i = 0; i < 2600; i += 1) { c.fillStyle = `rgba(${i % 2 ? "255,240,210" : "20,10,8"},.07)`; c.fillRect(hash(i, 1) * 512, hash(i, 2) * 320, 5, 1.5); }
});
export function Rug({ color, at = [0, 0.012, 0.55], size = [6.4, 3.7] }: { color: string; at?: V3; size?: [number, number] }) {
  const map = useMemo(() => weave(color), [color]);
  useEffect(() => () => map.dispose(), [map]);
  return <mesh receiveShadow position={at} rotation={[-Math.PI / 2, 0, 0]} userData={LIVE}><planeGeometry args={size} /><meshStandardMaterial map={map} roughness={1} polygonOffset polygonOffsetFactor={-2} /></mesh>;
}

const PAPER = once(() => draw(256, 256, (c) => {
  c.fillStyle = "#efe7d2"; c.fillRect(0, 0, 256, 256); c.fillStyle = "#b23a2e"; c.fillRect(0, 0, 256, 54); c.fillStyle = "#3b342c";
  for (let y = 0; y < 5; y += 1) for (let x = 0; x < 7; x += 1) { c.globalAlpha = 0.7; c.fillRect(20 + x * 33, 76 + y * 34, 12 + hash(x, y) * 8, 11); }
}));
const CHART = once(() => draw(256, 192, (c) => {
  c.fillStyle = "#bcd3d6"; c.fillRect(0, 0, 256, 192);
  for (let i = 0; i < 9; i += 1) { c.fillStyle = ["#d8b878", "#a9b878", "#cf9a78"][i % 3]; c.beginPath(); for (let a = 0; a < 6.3; a += 0.35) { const r = 16 + hash(i, 1) * 26 + hash(i, Math.round(a * 9)) * 12; c.lineTo(128 + Math.cos(i * 1.7) * 62 + Math.cos(a) * r, 96 + Math.sin(i * 2.3) * 42 + Math.sin(a) * r); } c.fill(); }
  c.strokeStyle = "#5b4a38"; c.lineWidth = 6; c.strokeRect(3, 3, 250, 186);
}));
const SCENE = once(() => draw(256, 192, (c) => {
  const g = c.createLinearGradient(0, 0, 0, 192); g.addColorStop(0, "#d99a5a"); g.addColorStop(0.55, "#f0d29a"); g.addColorStop(0.56, "#4f6a5a"); g.addColorStop(1, "#2c3a30"); c.fillStyle = g; c.fillRect(0, 0, 256, 192);
  for (let i = 0; i < 40; i += 1) { c.globalAlpha = 0.35; c.fillStyle = ["#2f4436", "#7a5a34", "#c97a3c"][i % 3]; c.beginPath(); c.ellipse(hash(i, 1) * 256, 92 + hash(i, 2) * 80, 10 + hash(i, 3) * 24, 5 + hash(i, 4) * 10, 0, 0, 7); c.fill(); }
}));
function Art({ kind }: { kind: Style["art"][number] }) {
  if (kind === "shelf") return <group><Box at={[0, 0, 0.14]} size={[1.3, 0.05, 0.28]}><Timber /></Box>{Array.from({ length: 7 }, (_, i) => <Turned key={i} at={[-0.52 + i * 0.17, 0.025, 0.14]} profile={[[0, 0], [0.055, 0], [0.065, 0.05], [0.06, 0.15 + (i % 3) * 0.05], [0.035, 0.19 + (i % 3) * 0.05], [0.04, 0.21 + (i % 3) * 0.05], [0, 0.22 + (i % 3) * 0.05]]}>{i % 3 ? <Wall c={["#a55d3c", "#d8b35a", "#5f8078", "#e6ddc8"][i % 4]} /> : <Brass />}</Turned>)}</group>;
  const [w, h] = kind === "calendar" ? [0.5, 0.66] : kind === "notice" ? [1.1, 0.75] : kind === "map" ? [1.3, 0.95] : [0.86, 0.66];
  if (kind === "notice") return <group><Box size={[w, h, 0.05]}><Timber c="#a5744d" /></Box><Box at={[0, 0, 0.02]} size={[w - 0.12, h - 0.12, 0.03]}><Stuff of="cloth" tile={3} color="#7a5b3c" /></Box>{Array.from({ length: 6 }, (_, i) => <Box key={i} at={[-0.34 + (i % 3) * 0.33, i < 3 ? 0.15 : -0.16, 0.045]} size={[0.22, 0.25 - (i % 2) * 0.06, 0.006]} turn={[0, 0, (hash(i, 4) - 0.5) * 0.2]}><Wall c={["#f4ecd8", "#e8d690", "#d8e4e0"][i % 3]} /></Box>)}</group>;
  return <group>{kind !== "calendar" && <Box size={[w + 0.12, h + 0.12, 0.05]}>{kind === "frame" ? <Timber c="#5b3a24" /> : <Timber c="#a5744d" />}</Box>}<mesh position={[0, 0, 0.032]} userData={LIVE}><planeGeometry args={[w, h]} /><meshStandardMaterial map={(kind === "calendar" ? PAPER : kind === "map" ? CHART : SCENE)()} roughness={0.8} /></mesh></group>;
}

/** What people leave along the skirting of a room that is used. */
function Mess({ of }: { of: Style["mess"] }) {
  const books = (at: V3, n: number) => <group position={at}>{Array.from({ length: n }, (_, i) => <Box key={i} at={[(hash(i, 1) - 0.5) * 0.07, 0.035 + i * 0.062, 0]} size={[0.36, 0.058, 0.26]} turn={[0, (hash(i, 2) - 0.5) * 0.6, 0]}><Stuff of="cloth" tile={2} color={["#7c2f28", "#3d4f56", "#c29a4c", "#4f7a72", "#6b4a6e"][i % 5]} /></Box>)}</group>;
  const carton = (at: V3, s: number, t: number) => <group position={at} rotation={[0, t, 0]}><Box at={[0, s * 0.36, 0]} size={[s, s * 0.72, s * 0.8]}><Stuff of="cloth" tile={1} color="#b08a5c" bump={0.2} /></Box><Box at={[0, s * 0.725, 0]} size={[0.09, 0.008, s * 0.81]}><Wall c="#d8c49a" /></Box></group>;
  const sack = (at: V3, s: number) => <Turned at={at} scale={s} profile={[[0, 0], [0.3, 0.01], [0.37, 0.16], [0.35, 0.4], [0.24, 0.54], [0.28, 0.62], [0.2, 0.6], [0, 0.5]]}><Stuff of="cloth" tile={3} color="#b59a70" bump={2} side={DoubleSide} /></Turned>;
  const pail = (at: V3, c: string) => <group position={at}><Turned profile={[[0, 0], [0.15, 0], [0.2, 0.32], [0.215, 0.32], [0.185, 0.3], [0.14, 0.03], [0, 0.03]]}><Stuff of="paint" color={c} side={DoubleSide} /></Turned><mesh position={[0, 0.32, 0]}><torusGeometry args={[0.2, 0.008, 6, 24, Math.PI]} /><Steel /></mesh></group>;
  switch (of) {
    case "home": return <>{books([-6.2, 0, -2.9], 5)}{books([6.15, 0, -0.5], 3)}{[0, 1].map((i) => <Box key={i} at={[5.6 + i * 0.16, 0.035, 1.6]} size={[0.11, 0.05, 0.29]} r={0.022} turn={[0, 0.2 - i * 0.3, 0]}><Stuff of="cloth" color="#6b3a2a" /></Box>)}<Turned at={[-6.1, 0, 1.4]} profile={[[0, 0], [0.24, 0], [0.31, 0.2], [0.29, 0.42], [0.27, 0.42], [0.22, 0.04]]}><Stuff of="knit" tile={3} color="#b18a54" side={DoubleSide} /></Turned></>;
    case "work": return <>{carton([-6.15, 0, -1.2], 0.62, 0.2)}{carton([-6.1, 0.45, -1.15], 0.46, -0.3)}{books([6.2, 0, -2.8], 7)}{books([5.75, 0, -2.95], 4)}<Turned at={[6.15, 0, 0.9]} profile={[[0, 0], [0.17, 0], [0.22, 0.48], [0.205, 0.48], [0.155, 0.03]]}><Stuff of="iron" tile={1} color="#cfd2d4" metalness={0.6} side={DoubleSide} /></Turned></>;
    case "wet": return <>{pail([-6.1, 0, 0.2], "#3f77a8")}{pail([-5.75, 0, -0.25], "#c4483c")}<Rod at={[-6.42, 0.85, 0.7]} r={0.018} l={1.7} turn={[0, 0, 0.09]} sides={8}><Timber /></Rod>{carton([6.15, 0, -2.7], 0.5, 0.4)}</>;
    case "metal": return <>{carton([-6.1, 0, 0.4], 0.6, 0.3)}{pail([6.1, 0, 0.6], "#59636b")}<group position={[5.9, 0, -0.4]} rotation={[0, 0.5, 0]}><Box at={[0, 0.17, 0]} size={[0.62, 0.3, 0.3]}><Stuff of="paint" color="#b23a2e" metalness={0.4} /></Box><Rod at={[0, 0.38, 0]} r={0.016} l={0.4} turn={SIDE}><Steel /></Rod></group>{[0, 1, 2].map((i) => <Rod key={i} at={[-6.35, 1, -1.4 + i * 0.14]} r={0.028} l={2} turn={[0.02 * i, 0, 0.1]} sides={10}><Steel /></Rod>)}</>;
    case "shop": return <>{sack([-6.05, 0, -0.6], 1)}{sack([-5.7, 0, -1.25], 0.85)}{sack([6.1, 0, -1], 0.95)}{carton([6.1, 0, 0.4], 0.56, -0.3)}{carton([6.05, 0.41, 0.42], 0.42, 0.2)}</>;
  }
}

const H = 4.3;
/** Back wall, side walls and ceiling with everything a used room has on them. The front is open. */
export function Room({ world, still }: { world: World; still: boolean }) {
  const s = styleOf(world.place), worn = world.wear > 0.6, brick = world.backdrop === "brick";
  const paint = brick ? toward(world.wall, "#fff0e2", 0.6) : toward(world.wall, "#ffffff", 0.16), trim = worn ? "#6d5340" : "#8a6244", dado = s.dado === "wood" ? "" : shift(world.wall, 0.01, 0.06, -0.2);
  const skin = (tile: number, side = false) => brick ? <Stuff of="brick" tile={side ? 3.4 : 0.36} tileY={side ? 1.7 : undefined} color={new Color(paint).multiplyScalar(1.7)} /> : worn ? <Stuff of="plaster" tile={tile} color={paint} /> : <Wall c={paint} tile={tile} />;
  const low = s.dado === "wood" ? <Timber c="#94694a" tile={0.6} /> : s.dado === "tiles" ? <Stuff of="marble" tile={1.7} color={toward(world.wall, "#ffffff", 0.45)} /> : <Stuff of="wall" tile={0.5} color={dado} roughness={0.35} />;
  const day = world.sky !== "night";
  const windows = [-3.95, 3.95], art = s.art.map((k, i) => [k, [-1.75, 1.75, -5.75][i]] as const);
  return (
    <>
      <Box at={[0, H / 2, -3.85]} size={[13.9, H, 0.2]}>{skin(0.3)}</Box>
      {s.dado !== "none" && <><Box at={[0, 0.62, -3.735]} size={[13.6, 1.24, 0.05]}>{low}</Box><Box at={[0, 1.26, -3.715]} size={[13.6, 0.05, 0.08]}>{s.dado === "wood" ? <Timber c={trim} /> : <Wall c={shift(dado || trim, 0, 0, -0.12)} />}</Box></>}
      <Box at={[0, 0.1, -3.7]} size={[13.6, 0.2, 0.08]}><Timber c={trim} tile={0.7} /></Box>
      <Box at={[0, H - 0.12, -3.69]} size={[13.6, 0.18, 0.14]}><Wall c={toward(paint, "#ffffff", 0.35)} /></Box>
      {windows.map((x) => <group key={x} position={[x, 2.36, -3.74]}><Casement sky={world.sky} rain={world.sky === "storm" || world.air.includes("rain")} curtain={s.curtain} frame={trim} grille={s.grille} /></group>)}
      {!world.air.includes("rain") && windows.map((x) => <Daylight key={x} x={x} sky={world.sky} />)}
      {art.map(([k, x]) => <group key={x} position={[x, k === "shelf" ? 2.05 : 2.35, -3.72]}><Art kind={k} /></group>)}
      {/* The sides and the ceiling must not shade the actors: the light comes from where the fourth wall would be. */}
      {[-1, 1].map((d) => (
        <group key={d} userData={LIVE}>
          <mesh receiveShadow position={[d * 6.75, H / 2, 0.4]} rotation={[0, -d * Math.PI / 2, 0]}><planeGeometry args={[8.6, H]} />{skin(1.6, true)}</mesh>
          {s.dado !== "none" && <mesh receiveShadow position={[d * 6.735, 0.62, 0.4]} rotation={[0, -d * Math.PI / 2, 0]}><planeGeometry args={[8.6, 1.24]} />{s.dado === "tiles" ? <Stuff of="marble" tile={14} tileY={2.1} color={toward(world.wall, "#ffffff", 0.45)} /> : s.dado === "wood" ? <Timber c="#94694a" tile={3} /> : <Stuff of="wall" tile={2} color={dado} roughness={0.35} />}</mesh>}
          <mesh receiveShadow position={[d * 6.71, 0.1, 0.4]}><boxGeometry args={[0.07, 0.2, 8.6]} /><Timber c={trim} /></mesh>
        </group>
      ))}
      <mesh userData={LIVE} position={[0, H, 0.4]} rotation={[Math.PI / 2, 0, 0]}><planeGeometry args={[13.6, 8.6]} /><Wall c={brick ? "#8f877c" : "#ddd6c8"} tile={2} /></mesh>
      {(s.light === "bulb" || brick) && [-2.9, -0.9, 1.1, 3.1].map((z) => <mesh key={z} userData={LIVE} position={[0, H - 0.11, z]}><boxGeometry args={[13.6, 0.2, 0.17]} />{brick ? <Iron tile={3} /> : <Timber c={trim} tile={4} />}</mesh>)}
      <group position={[6.62, 1.15, -1.7]} rotation={[0, -Math.PI / 2, 0]}><Box size={[1.12, 2.3, 0.1]}><Timber c={trim} /></Box><Box at={[0, -0.03, 0.05]} size={[0.92, 2.16, 0.06]}><Stuff of="planks" tile={0.8} color={shift(world.wall, 0.08, -0.05, -0.14)} /></Box>{[0.5, -0.5].map((y) => <Box key={y} at={[0, y, 0.09]} size={[0.62, 0.78, 0.03]}><Stuff of="planks" tile={1} color={shift(world.wall, 0.08, -0.05, -0.2)} /></Box>)}<mesh position={[-0.36, -0.05, 0.13]}><sphereGeometry args={[0.04, 14, 10]} /><Brass /></mesh></group>
      <group position={[2.75, 1.55, -3.72]}><Box size={[0.24, 0.17, 0.04]}><Wall c="#efe9da" /></Box>{[-0.06, 0, 0.06].map((x) => <Box key={x} at={[x, 0, 0.025]} size={[0.035, 0.07, 0.02]}><Wall c="#d2c8b2" /></Box>)}<Rod at={[0, 1.35, 0]} r={0.009} l={2.55} sides={6}><Wall c="#e2dac8" /></Rod></group>
      {brick && <>{[3.9, 3.72].map((y, i) => <Rod key={y} at={[0, y, -3.6 + i * 0.05]} r={0.05 - i * 0.015} l={13.4} turn={SIDE}><Stuff of="paint" color={i ? "#a5402f" : "#6d7a80"} metalness={0.5} /></Rod>)}<Rod at={[-6.3, 2, -3.55]} r={0.05} l={3.9}><Stuff of="paint" color="#6d7a80" metalness={0.5} /></Rod></>}
      {s.light === "tube" ? [-3.4, 0, 3.4].map((x) => <group key={x} position={[x, 3.92, -0.6]}><Box size={[1.7, 0.06, 0.16]}><Wall c="#e8e6de" /></Box><Rod at={[0, -0.05, 0]} r={0.025} l={1.5} turn={SIDE} sides={10}><meshStandardMaterial color="#223" emissive="#dff0ff" emissiveIntensity={day ? 2.2 : 4.5} /></Rod>{x !== 0 && <pointLight position={[0, -0.4, 0.3]} color="#dbeaff" intensity={day ? 4 : 13} distance={9} decay={2} />}</group>) : [-3.3, 0, 3.3].map((x) => <group key={x} position={[x, 3.62, -1.1]}><PendantLamp at={[0, 0, 0]} power={day ? 6 : 17} /></group>)}
      {s.fan && <Fan still={still} />}
      <Mess of={s.mess} />
      {worn && <Rubble />}
    </>
  );
}
/** Fallen plaster, planks and leaves in a place nobody looks after. */
export function Rubble() {
  return <>{Array.from({ length: 26 }, (_, i) => { const d = i % 2 ? 1 : -1, x = d * (4.6 + hash(i, 1) * 1.8), s = 0.05 + hash(i, 3) * 0.13; return <Box key={i} at={[x, s * 0.4, -3.2 + hash(i, 2) * 5.6]} size={[s * 1.7, s * 0.8, s * 1.3]} turn={[hash(i, 4) * 0.4, hash(i, 5) * 3, 0.2]}><Stuff of={i % 3 ? "plaster" : "brick"} tile={0.8} color={i % 3 ? "#cbbfa8" : "#c9a08c"} /></Box>; })}{[[-5.2, -2.6, 0.5], [5.4, 0.8, -0.9]].map(([x, z, a]) => <Box key={x} at={[x, 0.09, z]} size={[1.9, 0.05, 0.2]} turn={[0, a, 0.07]}><Timber c="#7a6450" /></Box>)}</>;
}

/* ---------- town ---------- */

/** One façade, four floors by four bays: slabs, windows, balconies, air conditioners, stains. */
const FACADES = [0, 1, 2].map((v) => once(() => {
  const n = 512, cell = n / 4, each = (f: (x: number, y: number, i: number, j: number, k: number) => void) => { for (let j = 0; j < 4; j += 1) for (let i = 0; i < 4; i += 1) f(i * cell, j * cell, i, j, hash(i + v * 7, j + 3)); };
  const map = draw(n, n, (c) => {
    c.fillStyle = ["#d8cdb8", "#c9c4bc", "#d2b8a0"][v]; c.fillRect(0, 0, n, n);
    each((x, y, i, _j, k) => {
      c.fillStyle = "rgba(60,48,40,.35)"; c.fillRect(x, y + cell - 9, cell, 9); c.fillStyle = "rgba(255,250,240,.35)"; c.fillRect(x, y + cell - 13, cell, 4);
      const w = v === 1 ? cell - 14 : 66, h = v === 1 ? 74 : 78, ox = x + (cell - w) / 2, oy = y + 20;
      c.fillStyle = "#5d5348"; c.fillRect(ox - 4, oy - 4, w + 8, h + 8);
      const g = c.createLinearGradient(ox, oy, ox + w, oy + h); g.addColorStop(0, "#5f7688"); g.addColorStop(0.5, "#2b3843"); g.addColorStop(1, "#41525f"); c.fillStyle = g; c.fillRect(ox, oy, w, h);
      if (k > 0.45) { c.fillStyle = ["#b8876a", "#8f9f94", "#c9b48a"][Math.floor(k * 30) % 3]; c.globalAlpha = 0.6; c.fillRect(ox, oy, w * (k - 0.3), h); c.globalAlpha = 1; }
      c.fillStyle = "#5d5348"; for (let q = 1; q < (v === 1 ? 4 : 2); q += 1) c.fillRect(ox + (w * q) / (v === 1 ? 4 : 2) - 2, oy, 4, h); c.fillRect(ox, oy + h * 0.3, w, 3);
      if (v === 0 && i % 2 === 0) { c.fillStyle = "rgba(20,16,14,.4)"; c.fillRect(x + 8, oy + h + 4, cell - 16, 8); c.fillStyle = "#8d8376"; c.fillRect(x + 6, oy + h - 18, cell - 12, 5); for (let b = 0; b < 12; b += 1) c.fillRect(x + 8 + b * 9.6, oy + h - 16, 2.5, 22); }
      if (k > 0.62 && v !== 1) { c.fillStyle = "#e4e2dc"; c.fillRect(ox + w - 6, oy + h - 14, 30, 22); c.fillStyle = "#77756f"; c.beginPath(); c.arc(ox + w + 9, oy + h - 3, 8, 0, 7); c.fill(); }
      const s = c.createLinearGradient(0, oy + h, 0, oy + h + 60); s.addColorStop(0, "rgba(40,34,28,.3)"); s.addColorStop(1, "rgba(40,34,28,0)"); c.fillStyle = s; c.fillRect(ox + k * 20, oy + h + 6, 12 + k * 20, 60);
    });
    for (let i = 0; i < 3500; i += 1) { c.fillStyle = `rgba(${i % 2 ? "255,250,240" : "30,24,20"},.05)`; c.fillRect(hash(i, v + 1) * n, hash(i, v + 5) * n, 3, 3 + hash(i, 4) * 14); }
  });
  const lit = draw(n, n, (c) => {
    c.fillStyle = "#000"; c.fillRect(0, 0, n, n);
    each((x, y, _i, _j, k) => { if (k < 0.52) return; const w = v === 1 ? cell - 14 : 66, h = v === 1 ? 74 : 78, ox = x + (cell - w) / 2, g = c.createLinearGradient(0, y + 20, 0, y + 20 + h); g.addColorStop(0, ["#ffd890", "#ffbf6a", "#dfe8ff"][Math.floor(k * 50) % 3]); g.addColorStop(1, "#7a4a20"); c.fillStyle = g; c.fillRect(ox, y + 20, w, h); });
  });
  for (const t of [map, lit]) { t.wrapS = t.wrapT = 1000; }
  return { map, lit };
}));
const FLOOR = 0.62;
/** Blocks of buildings to the horizon, with water tanks and aerials on the roofs. `base` sinks the streets, for a view from a roof. */
export function City({ night, glow, wall, base = 0, from = -8, low }: { night: boolean; glow: number; wall: string; base?: number; from?: number; low?: boolean }) {
  const blocks = useMemo(() => {
    const list = Array.from({ length: 74 }, (_, i) => {
      const row = i < 16 ? 0 : i < 40 ? 1 : 2, n = [16, 24, 34][row], k = i - [0, 16, 40][row], span = [15, 32, 70][row];
      const x = ((k + 0.5) / n - 0.5) * span * 2 + (hash(i, 1) - 0.5) * 1.4, z = from - [0, 9, 26][row] - hash(i, 2) * [2.4, 6, 18][row];
      const floors = Math.round([3, 5, 9][row] + hash(i, 3) ** 1.6 * [7, 13, 26][row] * (low ? 0.45 : 1));
      return { x, z, w: [1.7, 2.3, 3.4][row] + hash(i, 4) * 0.9, d: 1.8 + hash(i, 5), h: floors * FLOOR + 0.3, v: Math.floor(hash(i, 6) * 3), k: hash(i, 7), near: row < 2 };
    });
    const tints = ["#ffffff", toward(wall, "#ffffff", 0.45), "#e4d6c2", "#cfd6da", "#e6c8b4"].map((c) => new Color(c));
    const walls = [0, 1, 2].map((v) => mergeGeometries(list.filter((b) => b.v === v).map((b) => {
      const g = new BoxGeometry(b.w, b.h, b.d), uv = g.attributes.uv, nor = g.attributes.normal, col = new Float32Array(uv.count * 3), t = tints[Math.floor(b.k * 5)], o = Math.floor(b.k * 40) / 4;
      for (let i = 0; i < uv.count; i += 1) {
        const side = Math.abs(nor.getX(i)) > 0.5 ? b.d : b.w, top = Math.abs(nor.getY(i)) > 0.5;
        uv.setXY(i, top ? 0.01 : uv.getX(i) * Math.max(0.25, Math.round(side / 0.6) / 4) + o, top ? 0.01 : (uv.getY(i) * (b.h / FLOOR)) / 4 + o);
        const shade = (0.72 + b.k * 0.28) * (uv.getY(i) > o ? 1 : 0.8); col.set([t.r * shade, t.g * shade, t.b * shade], i * 3);
      }
      g.setAttribute("color", new Float32BufferAttribute(col, 3));
      return g.translate(b.x, base + b.h / 2, b.z);
    })));
    const roofs: BufferGeometry[] = [];
    for (const [i, b] of list.entries()) if (b.near) {
      const y = base + b.h, put = (w: number, h: number, d: number, x: number, z: number, at = 0) => roofs.push(new BoxGeometry(w, h, d).translate(b.x + x, y + at + h / 2, b.z + z));
      put(b.w + 0.1, 0.12, 0.08, 0, b.d / 2); put(b.w * 0.34, 0.45, 0.6, b.w * 0.2 * (i % 2 ? 1 : -1), -0.3);
      if (b.k > 0.3) { put(0.36, 0.34, 0.36, -b.w * 0.25, 0.1, 0.28); for (const p of [-0.12, 0.12]) put(0.03, 0.28, 0.03, -b.w * 0.25 + p, 0.2); }
      if (b.k > 0.55) { put(0.02, 0.9, 0.02, b.w * 0.36, 0.2); put(0.3, 0.02, 0.02, b.w * 0.36, 0.2, 0.75); put(0.2, 0.02, 0.02, b.w * 0.36, 0.2, 0.62); }
    }
    return { walls, roof: mergeGeometries(roofs) };
  }, [wall, base, from, low]);
  useEffect(() => () => { blocks.walls.forEach((g) => g.dispose()); blocks.roof.dispose(); }, [blocks]);
  return (
    <group userData={LIVE}>
      {blocks.walls.map((g, v) => { const f = FACADES[v](); return <mesh key={v} geometry={g} receiveShadow><meshStandardMaterial map={f.map} vertexColors roughness={0.85} emissive="#ffffff" emissiveMap={f.lit} emissiveIntensity={night ? 1.15 : glow} /></mesh>; })}
      <mesh geometry={blocks.roof}><meshStandardMaterial color={night ? "#20222a" : "#6d6a66"} roughness={0.9} /></mesh>
    </group>
  );
}

/** Wires slung from house to house. */
export function Cables({ y = 3.2, z = -2.2, n = 5 }: { y?: number; z?: number; n?: number }) {
  const g = useMemo(() => {
    const pos: number[] = [];
    for (let i = 0; i < n; i += 1) { const y0 = y + hash(i, 1) * 0.9, y1 = y + hash(i, 2) * 0.9, sag = 0.3 + hash(i, 3) * 0.6, z0 = z - hash(i, 4) * 0.8, z1 = z + hash(i, 5) * 2.4; for (let s = 0; s < 28; s += 1) for (const t of [s / 28, (s + 1) / 28]) pos.push(-9 + t * 18, y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * sag, z0 + (z1 - z0) * t); }
    const b = new BufferGeometry(); b.setAttribute("position", new Float32BufferAttribute(pos, 3)); return b;
  }, [y, z, n]);
  useEffect(() => () => g.dispose(), [g]);
  return <lineSegments geometry={g} userData={LIVE}><lineBasicMaterial color="#17161a" /></lineSegments>;
}

/** Tiers of people under floodlights. */
export function Stands({ night }: { night: boolean }) {
  const crowd = useRef<InstancedMesh>(null), rows = 22, per = 300;
  const steps = useMemo(() => mergeGeometries(Array.from({ length: rows }, (_, r) => { const g = new PlaneGeometry(1, 1, 80, 1), p = g.attributes.position; for (let i = 0; i < p.count; i += 1) { const a = (p.getX(i) * 1.75), R = 24 + r * 0.8; p.setXYZ(i, Math.sin(a) * R, 1 + r * 0.46 + (p.getY(i) > 0 ? 0 : -0.55), 9 - Math.cos(a) * R); } g.computeVertexNormals(); return g; })), []);
  useEffect(() => () => steps.dispose(), [steps]);
  React.useLayoutEffect(() => {
    const m = crowd.current; if (!m) return;
    const o = new Object3D(), c = new Color(), C = ["#cfcac0", "#40618f", "#a5563a", "#c2a04c", "#4c7a62", "#7d3f50", "#2c3444"];
    for (let i = 0; i < rows * per; i += 1) {
      const seat = i >> 1, r = Math.floor(i / per), a = (((i % per >> 1) + 0.5 + (hash(seat, 1) - 0.5) * 0.7) / (per / 2) - 0.5) * 1.75, R = 24.2 + r * 0.8, s = hash(seat, 2) > 0.1 ? 1 : 0;
      o.position.set(Math.sin(a) * R, 1.16 + r * 0.46 + hash(seat, 3) * 0.08 + (i % 2) * 0.2, 9 - Math.cos(a) * R); o.scale.set((i % 2 ? 0.075 : 0.14) * s, (i % 2 ? 0.1 : 0.2) * s, (i % 2 ? 0.08 : 0.1) * s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(i % 2 ? ["#6b4a34", "#8a6248", "#4a3226"][i % 3] : C[Math.floor(hash(i, 5) * 7)]).multiplyScalar(0.5 + hash(i, 6) * 0.4));
    }
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);
  return (
    <group userData={LIVE}>
      <mesh geometry={steps}><meshStandardMaterial color="#8b9096" side={DoubleSide} roughness={0.9} /></mesh>
      <instancedMesh ref={crowd} args={[undefined, undefined, rows * per]} frustumCulled={false}><sphereGeometry args={[1, 7, 6]} /><meshStandardMaterial roughness={0.9} /></instancedMesh>
      {Array.from({ length: 21 }, (_, i) => { const a = ((i + 0.5) / 21 - 0.5) * 1.75; return <mesh key={i} position={[Math.sin(a) * 22.6, 0.45, 9 - Math.cos(a) * 22.6]} rotation={[0, -a, 0]}><boxGeometry args={[1.8, 0.75, 0.06]} /><meshStandardMaterial color={["#1f5fa8", "#d8442f", "#f2f0e8", "#1d8a5c", "#f0b52c"][i % 5]} emissive="#ffffff" emissiveIntensity={0.03} /></mesh>; })}
      {[-0.66, -0.24, 0.24, 0.66].map((a) => <group key={a} position={[Math.sin(a) * 41, 0, 9 - Math.cos(a) * 41]} rotation={[0, -a, 0]}><mesh position={[0, 7, 0]}><cylinderGeometry args={[0.16, 0.34, 14, 8]} /><meshStandardMaterial color="#9aa2a8" metalness={0.6} roughness={0.5} /></mesh>{Array.from({ length: 15 }, (_, i) => <mesh key={i} position={[-1.2 + (i % 5) * 0.6, 13.6 + Math.floor(i / 5) * 0.6, 0.2]}><circleGeometry args={[0.24, 14]} /><meshBasicMaterial color={night ? [5, 5.2, 5.6] : [1.4, 1.4, 1.4]} fog={false} /></mesh>)}</group>)}
    </group>
  );
}

/** A big wheel, turning, strung with bulbs. */
export function BigWheel({ at, still, night }: { at: V3; still: boolean; night: boolean }) {
  const wheel = useRef<Group>(null);
  useFrame((_, dt) => { if (!wheel.current || still) return; wheel.current.rotation.z -= Math.min(dt, 0.1) * 0.12; for (const c of wheel.current.children) if (c.userData.car) c.rotation.z = -wheel.current.rotation.z; });
  const R = 3.9, C = ["#e4574a", "#f0c23c", "#4fae8c", "#8f78e0"];
  return (
    <group position={at} userData={LIVE}>
      {[-1, 1].flatMap((d) => [-0.5, 0.5].map((z) => <mesh key={`${d}${z}`} position={[d * 1.05, 2.25, z]} rotation={[0, 0, d * 0.43]}><cylinderGeometry args={[0.06, 0.09, 5, 8]} /><meshStandardMaterial color="#d8d4ca" metalness={0.4} roughness={0.5} /></mesh>))}
      <group ref={wheel} position={[0, 4.55, 0]}>
        {[-0.35, 0.35].flatMap((z) => [R, R * 0.6].map((r) => <mesh key={`${z}${r}`} position={[0, 0, z]}><torusGeometry args={[r, 0.045, 8, 72]} /><meshStandardMaterial color="#e8e2d4" metalness={0.4} roughness={0.5} /></mesh>))}
        {Array.from({ length: 16 }, (_, i) => <mesh key={i} rotation={[0, 0, (i / 16) * 6.283]}><boxGeometry args={[R * 2, 0.035, 0.05]} /><meshStandardMaterial color="#c4bcae" metalness={0.4} roughness={0.5} /></mesh>)}
        {Array.from({ length: 48 }, (_, i) => <mesh key={`b${i}`} position={[Math.cos((i / 48) * 6.283) * R, Math.sin((i / 48) * 6.283) * R, 0.42]}><sphereGeometry args={[0.055, 8, 6]} /><meshBasicMaterial color={new Color(["#ffd070", "#ff8a6a", "#8fe0c4"][i % 3]).multiplyScalar(night ? 3.4 : 1.8)} /></mesh>)}
        {Array.from({ length: 12 }, (_, i) => <group key={`c${i}`} userData={{ car: true }} position={[Math.cos((i / 12) * 6.283) * R, Math.sin((i / 12) * 6.283) * R, 0]}><mesh position={[0, -0.42, 0]}><cylinderGeometry args={[0.36, 0.27, 0.36, 14]} /><meshStandardMaterial color={C[i % 4]} roughness={0.45} /></mesh><mesh position={[0, 0.06, 0]}><coneGeometry args={[0.44, 0.24, 14]} /><meshStandardMaterial color={C[(i + 1) % 4]} roughness={0.5} /></mesh></group>)}
      </group>
    </group>
  );
}

/** A guard rail with posts, for decks and roofs. */
export function Rail({ z, wide = 13.6, high = 1, c = "#7a5438", ends = true }: { z: number; wide?: number; high?: number; c?: string; ends?: boolean }) {
  const n = Math.round(wide / 0.42);
  return <><Box at={[0, high, z]} size={[wide, 0.09, 0.16]}><Timber c={c} /></Box><Box at={[0, 0.13, z]} size={[wide, 0.09, 0.12]}><Timber c={c} /></Box>{Array.from({ length: n + 1 }, (_, i) => <Turned key={i} at={[-wide / 2 + (i * wide) / n, 0.15, z]} scale={[1, high - 0.15, 1]} profile={[[0.045, 0], [0.045, 0.12], [0.028, 0.2], [0.055, 0.45], [0.028, 0.76], [0.045, 0.86], [0.045, 1]]}><Timber c={c} /></Turned>)}{ends && [-1, 1].map((d) => <Box key={d} at={[d * wide / 2, high / 2 + 0.06, z]} size={[0.2, high + 0.3, 0.2]}><Timber c={c} /></Box>)}</>;
}
/** A low wall round a flat roof with pipes, a tank and washing on a line. */
export function RoofEdge({ wall }: { wall: string }) {
  const c = toward(wall, "#e8dcc8", 0.5);
  return (
    <>
      <Box at={[0, 0.45, -3.6]} size={[16, 0.9, 0.2]}><Stuff of="plaster" tile={0.4} color={c} /></Box><Box at={[0, 0.93, -3.6]} size={[16.1, 0.08, 0.32]}><Wall c="#cfc6b4" /></Box>
      {[-1, 1].map((d) => <Box key={d} at={[d * 7.6, 0.45, 0.2]} size={[0.2, 0.9, 7.8]}><Stuff of="plaster" tile={0.4} color={c} /></Box>)}
      <group position={[5.9, 0, -2.7]}>{[-0.4, 0.4].flatMap((x) => [-0.4, 0.4].map((z) => <Box key={`${x}${z}`} at={[x, 0.45, z]} size={[0.09, 0.9, 0.09]}><Iron /></Box>))}<Box at={[0, 0.92, 0]} size={[1.1, 0.07, 1.1]}><Iron /></Box><Rod at={[0, 1.5, 0]} r={0.52} l={1.1} sides={30}><Stuff of="paint" color="#26282c" /></Rod>{[1.2, 1.5, 1.8].map((y) => <mesh key={y} position={[0, y, 0]} rotation={FRONT}><torusGeometry args={[0.525, 0.02, 8, 36]} /><Stuff of="paint" color="#1c1e22" /></mesh>)}<Rod at={[0, 2.1, 0]} r={0.52} r2={0.3} l={0.14}><Stuff of="paint" color="#26282c" /></Rod></group>
      <Rod at={[-6.6, 1, -2.4]} r={0.03} l={2}><Iron /></Rod><Rod at={[-3, 1, -3.1]} r={0.03} l={2}><Iron /></Rod>
      {["#d9674a", "#f0e6d2", "#4f86a8", "#e2b24a", "#7a9a6a"].map((k, i) => { const t = 0.14 + i * 0.18; return <Box key={k} at={[-6.6 + t * 3.6, 1.5 - Math.sin(t * 3.14) * 0.12, -2.4 - t * 0.7]} size={[0.5, 0.74 - (i % 2) * 0.16, 0.012]} turn={[0.05 * (i % 3), 0.19, 0]}><Stuff of="cloth" tile={2} color={k} side={DoubleSide} /></Box>; })}
      <Bulb at={[-3, 2.05, -3.1]} size={0.05} power={3} />
    </>
  );
}
