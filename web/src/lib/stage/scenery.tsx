"use client";

import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { AdditiveBlending, Color, DoubleSide, PlaneGeometry, Shape, type Group, type Light, type Mesh } from "three";
import type { World } from "@/lib/project/world";
import { Boulder, type Heaven } from "./nature";
import { fbm, hash, mix, mod, step } from "./paint";
import { Ball, Clay, Fabric, Lit, Paint, Wood } from "./parts";
import { Box, Brass, Bulb, foldGeometry, Iron, Rod, Steel, Stuff, Turned, type V3 } from "./props";
import type { ThemePalette } from "./reveal";
import { Fire } from "./small";
import { draw, lampGlow, once } from "./textures";

/* Everything a built set can hold besides the station's own props. Drawn from the same few surfaces, so it all batches together and downloads nothing. */

const Cone = ({ at, r, h, sides = 24, turn, children }: { at: V3; r: number; h: number; sides?: number; turn?: V3; children: React.ReactNode }) => <mesh castShadow receiveShadow position={at} rotation={turn}><coneGeometry args={[r, h, sides]} />{children}</mesh>;
const SIDE: V3 = [0, 0, Math.PI / 2], FRONT: V3 = [Math.PI / 2, 0, 0];

/* ---------- sky and light ---------- */

export type Sky = World["sky"] | "water" | "void";
/** The light over everything, the sun or moon that throws the shadows, and the sky they belong to. */
const SKIES: Record<Sky, { ground: string; fill: number; sun: string; power: number; from: V3; haze: string; heaven: Heaven }> = {
  dawn: { ground: "#8a6a58", fill: 0.85, sun: "#ffc592", power: 2.5, from: [-7, 5, 5], haze: "#e6bfa6", heaven: { top: "#4a6796", mid: "#c9a7ac", low: "#f7cfa4", sun: [-0.42, 0.09, -0.9], glow: "#ffb072", disc: 0.0009, cloud: 0.5, lit: "#ffd2b0", shade: "#8f86a3", stars: 0 } },
  day: { ground: "#8d8262", fill: 1.05, sun: "#fff0d2", power: 3.3, from: [6, 9, 6], haze: "#c3d8e2", heaven: { top: "#2a6cb2", mid: "#74b0dc", low: "#d6e6ea", sun: [0.6, 0.55, -0.6], glow: "#fff0cc", disc: 0.0006, cloud: 0.46, lit: "#ffffff", shade: "#a3b6c6", stars: 0 } },
  sunset: { ground: "#6a4636", fill: 0.62, sun: "#ff9d58", power: 2.9, from: [7, 4.4, 4], haze: "#d98a62", heaven: { top: "#2f3a6e", mid: "#b8596a", low: "#ffa552", sun: [0.34, 0.075, -0.94], glow: "#ff9a48", disc: 0.0013, cloud: 0.58, lit: "#ffab70", shade: "#6b4668", stars: 0 } },
  storm: { ground: "#3b3f42", fill: 0.72, sun: "#b9cbe0", power: 1.25, from: [-4, 8, 6], haze: "#76838a", heaven: { top: "#1d2630", mid: "#47545f", low: "#8d989b", sun: [-0.3, 0.3, -0.9], glow: "#6f8494", disc: 0, cloud: 0.98, lit: "#8a969d", shade: "#262e36", stars: 0 } },
  night: { ground: "#1a1c26", fill: 0.5, sun: "#a9c0ff", power: 1.35, from: [5, 8, 5], haze: "#131a30", heaven: { top: "#050918", mid: "#0f1a38", low: "#24345c", sun: [0.33, 0.17, -0.93], glow: "#c9d6ff", disc: 0.0011, cloud: 0.36, lit: "#4a5a84", shade: "#0b1024", stars: 1 } },
  void: { ground: "#2c2c33", fill: 0.42, sun: "#fff6e6", power: 3.6, from: [-7, 6, 5], haze: "#04050a", heaven: { top: "#020308", mid: "#04060f", low: "#0a0c18", sun: [-0.6, 0.5, -0.6], glow: "#0d1022", disc: 0, cloud: 0.12, lit: "#2a2050", shade: "#05060f", stars: 1 } },
  water: { ground: "#0e4552", fill: 1.05, sun: "#a6f0ea", power: 2.2, from: [1, 10, 4], haze: "#14607a", heaven: { top: "#7fe0e0", mid: "#2f9ab0", low: "#125a76", sun: [0.1, 0.9, -0.4], glow: "#a6f0ea", disc: 0, cloud: 0, lit: "#ffffff", shade: "#2f9ab0", stars: 0 } },
};
export const heavenOf = (sky: Sky): Heaven => SKIES[sky].heaven;

/** Keeps the number of lamps and the size of the reflections the same everywhere, so moving the station does not compile every surface again. */
export const Steady = createContext(false);
/** Scenery and things that come and go keep their lamps unlit: one lamp more or less makes every material compile again. */
export function Unlit({ children }: { children: React.ReactNode }) {
  const g = useRef<Group>(null);
  useLayoutEffect(() => g.current?.traverse((o) => { if ((o as Light).isLight) o.visible = false; }));
  return <group ref={g}>{children}</group>;
}

/** Light for a built set. The mood chosen for the scene still tints the sun, and horror still turns it down. `mist` is how thick the air is, 0 to 1. */
export function OpenLight({ sky, palette, indoors, glow, mist, polished }: { sky: Sky; palette: ThemePalette; indoors: boolean; glow: World["glow"]; mist: number; /** A shiny floor would throw the low sun straight at the camera. */ polished: boolean }) {
  const { heaven, ground, fill, sun, power, from, haze } = SKIES[sky], night = sky === "night", steady = useContext(Steady);
  const key = useMemo(() => `#${new Color(sun).lerp(new Color(palette.key), indoors ? 0.3 : 0.14).getHexString()}`, [sun, palette.key, indoors]);
  const level = { natural: 1, dim: 0.5, candle: 0.42, neon: 0.6, bright: 1.35 }[glow];
  const k = (indoors ? (night ? 1.15 : 1.05) : 1) * (palette.keyIntensity < 1.6 ? 0.6 : 1) * level;
  const tone = glow === "candle" ? "#ffb468" : glow === "neon" ? "#ff5fc0" : key;
  return (
    <>
      <color attach="background" args={[indoors ? "#0f0d12" : heaven.low]} />
      <fog attach="fog" args={[haze, indoors ? 40 : 26 - mist * 20, indoors ? 120 : 190 - mist * 146]} />
      <Environment key={`${sky}${indoors}`} resolution={steady ? 256 : 128} frames={1} environmentIntensity={(night && !indoors ? 0.55 : 0.42) * k}>
        <color attach="background" args={[indoors ? "#3a3430" : heaven.mid]} />
        <Lightformer form="rect" intensity={indoors ? 1.6 : 2.2} position={[0, 7, 2]} rotation={FRONT} scale={[12, 6, 1]} color={indoors ? "#fff1dc" : heaven.low} />
        <Lightformer form="rect" intensity={4} position={[from[0], 3, 5]} rotation={[0, from[0] > 0 ? -0.9 : 0.9, 0]} scale={[2, 4, 1]} color={sun} />
        <Lightformer form="rect" intensity={2.4} position={[0, 2, -8]} scale={[14, 3, 1]} color={heaven.low} />
      </Environment>
      <hemisphereLight args={[indoors ? "#fff0dc" : heaven.low, indoors ? "#a08c78" : ground, fill * k * (indoors ? 1.05 : 0.8)]} />
      <directionalLight castShadow position={from} color={tone} intensity={power * k * (indoors ? 0.8 : 1)} shadow-mapSize={[2048, 2048]} shadow-normalBias={0.035} shadow-radius={4} shadow-camera-left={-9} shadow-camera-right={9} shadow-camera-top={8} shadow-camera-bottom={-6} shadow-camera-far={30} />
      {(steady || !indoors) && <directionalLight position={[heaven.sun[0] * 20, Math.max(4, heaven.sun[1] * 20), heaven.sun[2] * 20]} color={heaven.glow} intensity={power * (indoors ? 0 : polished ? 0.06 : 0.55) * k} />}
      {glow === "neon" && <><pointLight position={[-5, 2.6, 1]} color="#ff3fae" intensity={26} distance={11} decay={2} /><pointLight position={[5, 2.6, 1]} color="#2fd8ff" intensity={26} distance={11} decay={2} /></>}
      {glow === "candle" && <pointLight position={[0, 2, 2.2]} color="#ff9d48" intensity={14} distance={9} decay={2} />}
      <directionalLight position={[-1, 1.8, 9]} color={night ? "#ffdcb4" : "#fff0dc"} intensity={(indoors ? 0.55 : 0.6) * Math.max(0.6, k)} />
      <spotLight position={[1.3, 6.8, 4.2]} angle={0.55} penumbra={0.9} color={palette.spot} intensity={palette.spotIntensity * (indoors ? 0.7 : night ? 0.8 : 0.25) * level} />
    </>
  );
}

/* ---------- backdrops ---------- */

/** Rock all round, open at the far end. */
export function CaveMouth({ color }: { color: string }) {
  const rock = useMemo(() => {
    const g = new PlaneGeometry(1, 1, 170, 80), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i += 1) {
      const a = (p.getX(i) + 0.5) * Math.PI * 2, t = 0.5 - p.getY(i), u = p.getX(i) + 0.5;
      const big = fbm(mod(u, 1), mod(t * 0.4 + 0.1, 1), 5, 5) - 0.5, small = fbm(mod(u, 1), mod(t * 0.8, 1), 22, 4) - 0.5;
      const mouth = 2.5 + (fbm(mod(u, 1), 0.3, 6, 4) - 0.5) * 1.7, open = step(0, 0.34, t);
      const r = mix(mouth, 6.5, open) + (big * 3.4 + small * 0.9) * (0.35 + open * 0.65);
      p.setXYZ(i, Math.cos(a) * r * 1.16, 1.5 + Math.sin(a) * r * (Math.sin(a) > 0 ? 0.72 : 0.5), mix(-9.5, 7, t ** 1.15) + small * 1.6);
      uv.setXY(i, u * 24, t * 11);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  useEffect(() => () => rock.dispose(), [rock]);
  return (
    <>
      <mesh receiveShadow geometry={rock} userData={{ live: true }}><Stuff of="rock" tile={0.32} color={color} roughness={1} side={DoubleSide} bump={1.4} /></mesh>
      {Array.from({ length: 26 }, (_, i) => { const x = (hash(i, 1) - 0.5) * 11, h = 0.35 + hash(i, 2) ** 2 * 1.5; return <mesh key={i} position={[x, 5.6 - (x * x) * 0.055 - h * 0.3, -5.5 + hash(i, 3) * 5]} rotation={[Math.PI, i, 0]}><coneGeometry args={[0.09 + h * 0.13, h, 10, 6]} /><Stuff of="rock" tile={0.9} color={color} roughness={0.7} /></mesh>; })}
      {Array.from({ length: 9 }, (_, i) => { const d = i % 2 ? 1 : -1, h = 0.4 + hash(i, 5) * 0.9; return <mesh key={i} castShadow position={[d * (4.3 + hash(i, 6) * 1.4), h / 2 - 0.05, -4.4 + hash(i, 7) * 4.6]}><coneGeometry args={[0.16 + h * 0.16, h, 12, 5]} /><Stuff of="rock" tile={0.9} color={color} roughness={0.7} /></mesh>; })}
      <mesh position={[0.4, 2.1, -4.4]} rotation={[-0.72, 0, 0]} userData={{ live: true }}><planeGeometry args={[4.6, 8]} /><meshBasicMaterial map={beam()} transparent opacity={0.13} color="#cfe0ff" blending={AdditiveBlending} depthWrite={false} fog={false} side={DoubleSide} /></mesh>
      <spotLight position={[0.5, 4.2, -9]} angle={0.6} penumbra={1} color="#bcd2ff" intensity={90} distance={18} decay={2} />
      <pointLight position={[-3.4, 1.6, 0.4]} color="#ffa558" intensity={13} distance={8} decay={2} /><pointLight position={[3.6, 2, 1]} color="#ffb877" intensity={8} distance={8} decay={2} />
    </>
  );
}
const beam = once(() => draw(128, 256, (c) => { c.filter = "blur(9px)"; const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, "rgba(255,255,255,.9)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; for (const [x, w] of [[18, 22], [48, 34], [90, 18]]) c.fillRect(x, 8, w, 240); }));

export function Reef({ still }: { still: boolean }) {
  const shoal = useRef<Group>(null);
  useFrame(({ clock }) => { if (!still) shoal.current?.children.forEach((f, i) => { const t = clock.elapsedTime * (0.16 + (i % 4) * 0.02) + i * 0.4; f.position.set(((t * 2.4 + i * 1.9) % 15) - 7.5, 2 + (i % 6) * 0.42 + Math.sin(t * 3 + i) * 0.14, -2.6 - (i % 5) * 1.3); f.rotation.y = Math.sin(clock.elapsedTime * 6 + i) * 0.16; }); });
  return (
    <>
      {Array.from({ length: 15 }, (_, i) => <Boulder key={i} seed={i % 5} at={[(hash(i, 1) - 0.5) * 19, -0.1, -4.2 - hash(i, 2) * 12]} s={[1 + hash(i, 3) * 1.8, 0.7 + hash(i, 4) * 2.4, 1 + hash(i, 5) * 1.4]} color={["#5c8a88", "#6f8f80", "#8a7f8c"][i % 3]} />)}
      {Array.from({ length: 34 }, (_, i) => <group key={i} position={[(hash(i, 6) - 0.5) * 13, 0, -2.9 - hash(i, 7) * 3.6]} scale={0.6 + hash(i, 8) * 0.8}><Coral i={i} /></group>)}
      {Array.from({ length: 46 }, (_, i) => { const x = (hash(i, 11) - 0.5) * 15, h = 1.2 + hash(i, 12) * 2.6, z = -3.2 - hash(i, 13) * 4; return <group key={i} position={[x, 0, z]}>{Array.from({ length: 6 }, (_, k) => <mesh key={k} position={[Math.sin(k * 0.9 + i) * 0.1 * k * 0.5, (k + 0.5) * (h / 6), 0]} rotation={[0, i + k * 0.4, Math.cos(k * 0.9 + i) * 0.16]}><planeGeometry args={[0.19 * (1 - k * 0.12), h / 5.4]} /><Fabric c={["#3c7a4c", "#5a8a44", "#2f6b58"][i % 3]} two /></mesh>)}</group>; })}
      <group ref={shoal} userData={{ live: true }}>{Array.from({ length: 26 }, (_, i) => { const c = ["#f08a3c", "#f2cf4a", "#8fc4ea", "#d8e4ea"][i % 4], s = 0.5 + hash(i, 9) * 0.5; return <group key={i} scale={s}><mesh scale={[0.24, 0.13, 0.055]}><sphereGeometry args={[1, 18, 12]} /><meshStandardMaterial color={c} metalness={0.35} roughness={0.35} /></mesh><mesh position={[-0.29, 0, 0]} rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 0.12]}><coneGeometry args={[0.12, 0.17, 4]} /><meshStandardMaterial color={c} roughness={0.5} /></mesh><mesh position={[0.02, 0.13, 0]} scale={[0.1, 0.06, 0.012]}><sphereGeometry args={[1, 10, 8]} /><meshStandardMaterial color={c} roughness={0.5} /></mesh></group>; })}</group>
      {[-3.2, 0.4, 3.4].map((x, i) => <mesh key={x} position={[x, 3.4, -3 - i]} rotation={[0, 0, 0.16 - i * 0.12]} userData={{ live: true }}><planeGeometry args={[2.6, 8.5]} /><meshBasicMaterial map={beam()} transparent opacity={0.13} color="#c8fff6" blending={AdditiveBlending} depthWrite={false} fog={false} /></mesh>)}
    </>
  );
}

/** Columns of steel and glass, with an apron and a runway outside. */
export function GlassHall({ night }: { night: boolean }) {
  return (
    <>
      {[-6.6, -4.4, -2.2, 0, 2.2, 4.4, 6.6].map((x) => <React.Fragment key={x}><Rod at={[x, 2.6, -3.7]} r={0.06} l={5.2}><Paint c="#e6e9ea" /></Rod><Rod at={[x, 4.9, -1.7]} r={0.05} l={4.3} turn={[Math.PI / 2 - 0.1, 0, 0]}><Paint c="#e6e9ea" /></Rod></React.Fragment>)}
      {[0.08, 1.7, 3.4, 4.85].map((y) => <Rod key={y} at={[0, y, -3.7]} r={0.035} l={14} turn={SIDE}><Paint c="#e6e9ea" /></Rod>)}
      <mesh position={[0, 2.5, -3.76]}><planeGeometry args={[14, 4.9]} /><meshPhysicalMaterial transparent opacity={0.09} roughness={0.03} clearcoat={1} color="#cfe6f2" /></mesh>
      {[-3.3, 0, 3.3].map((x) => <group key={x} position={[x, 4.62, -0.9]}><Box size={[2.2, 0.05, 0.28]}><Lit c="#fff4e0" power={night ? 4 : 1.7} /></Box>{night && <pointLight position={[0, -0.5, 0]} color="#fff0d8" intensity={16} distance={9} decay={2} />}</group>)}
      <mesh position={[0, -0.3, -45]} rotation={[-Math.PI / 2, 0, 0]} userData={{ live: true }}><planeGeometry args={[220, 82]} /><Stuff of="soil" tile={40} tileY={16} color="#8b8f90" bump={0.4} /></mesh>
      <mesh position={[0, -0.27, -21]} rotation={[-Math.PI / 2, 0, 0]} userData={{ live: true }}><planeGeometry args={[220, 0.3]} /><meshStandardMaterial color="#e8c848" /></mesh>
      {Array.from({ length: 26 }, (_, i) => <mesh key={i} position={[-32 + i * 2.6, -0.1, -17 - (i % 2) * 9]} userData={{ live: true }}><sphereGeometry args={[0.07, 8, 6]} /><meshBasicMaterial color={i % 2 ? [1.2, 2.4, 5] : [5, 3.4, 1.4]} fog={false} /></mesh>)}
      <group position={[9.5, -0.3, -30]} userData={{ live: true }}><mesh position={[0, 5, 0]}><cylinderGeometry args={[0.8, 1.2, 10, 16]} /><meshStandardMaterial color="#d6d8d6" roughness={0.8} /></mesh><mesh position={[0, 10.8, 0]}><cylinderGeometry args={[2, 1.5, 1.9, 12]} /><meshStandardMaterial color="#2a4454" metalness={0.6} roughness={0.2} /></mesh><mesh position={[0, 12, 0]}><cylinderGeometry args={[2.1, 2.1, 0.3, 12]} /><meshStandardMaterial color="#d6d8d6" /></mesh></group>
    </>
  );
}

const FILM_STILL = once(() => draw(1024, 440, (c) => {
  const g = c.createLinearGradient(0, 0, 0, 440); g.addColorStop(0, "#27325c"); g.addColorStop(0.45, "#d9734a"); g.addColorStop(0.62, "#ffcf7a"); g.addColorStop(0.64, "#4a2f3a"); g.addColorStop(1, "#160f1a"); c.fillStyle = g; c.fillRect(0, 0, 1024, 440);
  c.fillStyle = "#fff0c4"; c.beginPath(); c.arc(660, 236, 46, 0, 7); c.fill();
  for (const [y, k] of [[262, "#5c3646"], [292, "#2c1c2a"]] as const) { c.fillStyle = k; c.beginPath(); c.moveTo(0, 440); for (let x = 0; x <= 1024; x += 16) c.lineTo(x, y - fbm(x / 1024, y / 440, 5, 4) * 70 + 34); c.lineTo(1024, 440); c.fill(); }
  c.fillStyle = "#0d0810"; c.beginPath(); c.ellipse(330, 206, 30, 36, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(262, 440); c.quadraticCurveTo(268, 254, 330, 246); c.quadraticCurveTo(396, 254, 404, 440); c.fill();
  c.fillStyle = "#000"; c.fillRect(0, 0, 1024, 34); c.fillRect(0, 406, 1024, 34);
}));
/** A stage of its own: deep folds of cloth, a truss of lamps and their beams. At the cinema, the screen and the rows before it. */
export function ShowStage({ color, place, still }: { color: string; place: World["place"]; still: boolean }) {
  const folds = useMemo(() => foldGeometry(14.6, 5.4, 15, 0.17, 0), []), beams = useRef<Group>(null), cinema = place === "cinema";
  useEffect(() => () => folds.dispose(), [folds]);
  useFrame(({ clock }) => { if (!still) beams.current?.children.forEach((b, i) => { b.rotation.z = Math.sin(clock.elapsedTime * 0.4 + i * 1.3) * (place === "concert" ? 0.34 : 0.05); }); });
  const colours = place === "concert" ? ["#ff4f6a", "#ffb03a", "#3fd8c0", "#8f68ff", "#3fa8ff"] : ["#ffd9a0", "#ffc98a", "#ffe6c0", "#ffc98a", "#ffd9a0"];
  return (
    <>
      <mesh receiveShadow geometry={folds} position={[0, 2.6, -4.1]}><Stuff of="cloth" tile={5} color={color} side={DoubleSide} sheen={0.8} sheenRoughness={0.4} sheenColor={color} /></mesh>
      {[-1, 1].map((d) => <Box key={d} at={[d * 6.9, 2.6, -1]} size={[0.5, 5.4, 6.6]}><Clay c="#2a2230" /></Box>)}
      {cinema ? <><Box at={[0, 2.62, -3.72]} size={[8.7, 3.9, 0.1]}><Paint c="#0d0c10" /></Box><mesh position={[0, 2.62, -3.65]} userData={{ live: true }}><planeGeometry args={[8.4, 3.6]} /><meshBasicMaterial map={FILM_STILL()} color={[1.5, 1.5, 1.5]} /></mesh><pointLight position={[0, 2.6, -2]} color="#ffb98a" intensity={28} distance={9} decay={2} />{[-1, 1].flatMap((d) => [0, 1, 2].map((r) => <group key={`${d}${r}`} position={[d * 5.7, 0, 1.9 - r * 1.5]} rotation={[0, d * -0.5 + Math.PI, 0]}>{[0, 1].map((k) => <group key={k} position={[k * 0.66 - 0.33, 0, 0]}><Box at={[0, 0.42, 0]} size={[0.54, 0.14, 0.5]} r={0.05}><Fabric c="#8c1f2a" /></Box><Box at={[0, 0.82, -0.25]} size={[0.54, 0.76, 0.12]} r={0.05} turn={[-0.14, 0, 0]}><Fabric c="#8c1f2a" /></Box><Box at={[0.31, 0.5, 0]} size={[0.07, 0.36, 0.48]}><Wood color="#4c3323" /></Box></group>)}</group>))}</>
        : <><Box at={[0, 0.16, -3.2]} size={[12.6, 0.32, 1.5]}><Stuff of="planks" tile={0.5} color="#6d4a34" /></Box><Box at={[0, 0.16, -2.42]} size={[12.6, 0.26, 0.04]}><Lit c={place === "concert" ? "#7a4cff" : "#ffcf8a"} power={0.9} /></Box></>}
      {place === "concert" && <mesh position={[0, 2.9, -3.8]} userData={{ live: true }}><planeGeometry args={[7.6, 2.7]} /><meshBasicMaterial map={WAVES()} color={[1.7, 1.7, 1.7]} /></mesh>}
      {[4.9, 4.45].map((y) => <Rod key={y} at={[0, y, -2.2]} r={0.04} l={13.4} turn={SIDE}><Steel /></Rod>)}{Array.from({ length: 23 }, (_, i) => <Rod key={i} at={[-6 + i * 0.545, 4.67, -2.2]} r={0.018} l={0.7} turn={[0, 0, i % 2 ? 0.88 : -0.88]} sides={6}><Steel /></Rod>)}
      {!cinema && [-5, -2.5, 0, 2.5, 5].map((x, i) => <group key={x} position={[x, 4.25, -2.2]} rotation={[-0.5, 0, 0]}><Rod r={0.17} r2={0.12} l={0.36}><Paint c="#17181d" /></Rod><mesh position={[0, -0.19, 0]} rotation={FRONT} userData={{ live: true }}><circleGeometry args={[0.145, 24]} /><meshBasicMaterial color={new Color(colours[i]).multiplyScalar(5)} side={DoubleSide} /></mesh></group>)}
      {!cinema && <group ref={beams}>{[-5, -2.5, 0, 2.5, 5].map((x, i) => <group key={x} position={[x, 4.1, -2.15]} userData={{ live: true }}><mesh position={[0, -2.2, 0.8]} rotation={[-0.35, 0, 0]}><cylinderGeometry args={[0.1, 0.85, 4.6, 24, 1, true]} /><meshBasicMaterial color={colours[i]} transparent opacity={place === "concert" ? 0.1 : 0.045} blending={AdditiveBlending} depthWrite={false} side={DoubleSide} fog={false} /></mesh></group>)}</group>}
      {[[colours[0], -3.6], [colours[3], 3.6]].map(([c, x]) => <pointLight key={x} position={[x as number, 3.4, -1.2]} color={c as string} intensity={place === "concert" ? 30 : 16} distance={9} decay={2} />)}
    </>
  );
}
const WAVES = once(() => draw(768, 272, (c) => {
  c.fillStyle = "#0a0716"; c.fillRect(0, 0, 768, 272); c.globalCompositeOperation = "lighter";
  for (let i = 0; i < 26; i += 1) { c.strokeStyle = `hsla(${250 + i * 6},90%,60%,.42)`; c.lineWidth = 2; c.beginPath(); for (let x = 0; x <= 768; x += 6) c.lineTo(x, 136 + Math.sin(x * 0.012 + i * 0.13) * (20 + i * 3.4) * Math.sin((x / 768) * Math.PI)); c.stroke(); }
}));

/** A high public hall: fluted columns, round-headed niches, long banners, a painted ceiling and light from above. */
export function Hall({ color, cloth, place, night }: { color: string; cloth: string; place: World["place"]; night: boolean }) {
  const stone = `#${new Color(color).lerp(new Color("#efe6d4"), 0.68).getHexString()}`, pale = `#${new Color(color).lerp(new Color("#ffffff"), 0.22).getHexString()}`;
  const S = <Stuff of="wall" tile={0.8} color={stone} />;
  const banner = useMemo(() => foldGeometry(1, 2.5, 3, 0.05, 0), []);
  useEffect(() => () => banner.dispose(), [banner]);
  return (
    <>
      <Box at={[0, 2.5, -4.1]} size={[14.8, 5.2, 0.2]}><Stuff of="wall" tile={0.3} color={pale} /></Box>
      <Box at={[0, 0.5, -3.95]} size={[14.6, 1, 0.14]}><Wood color="#7a4c30" tile={0.6} /></Box><Box at={[0, 1.03, -3.92]} size={[14.6, 0.08, 0.2]}><Wood color="#5b3724" /></Box>
      {Array.from({ length: 15 }, (_, i) => <Box key={i} at={[-6.6 + i * 0.943, 0.52, -3.86]} size={[0.72, 0.7, 0.04]}><Wood color="#8d5a3a" tile={0.9} /></Box>)}
      {[-6.2, -3.7, -1.25, 1.25, 3.7, 6.2].map((x) => (
        <group key={x} position={[x, 0, -3.35]}>
          <Box at={[0, 0.14, 0]} size={[0.8, 0.28, 0.8]}>{S}</Box><Turned at={[0, 0.28, 0]} profile={[[0.36, 0], [0.37, 0.08], [0.3, 0.12], [0.33, 0.17], [0.27, 0.22]]}>{S}</Turned>
          <Rod at={[0, 2.3, 0]} r={0.25} r2={0.21} l={3.7} sides={28}>{S}</Rod>
          {Array.from({ length: 13 }, (_, i) => <Rod key={i} at={[Math.cos(i * 0.262) * 0.225, 2.3, Math.sin(i * 0.262) * 0.225]} r={0.024} l={3.6} sides={6}>{S}</Rod>)}
          <Turned at={[0, 4.1, 0]} profile={[[0.2, 0], [0.24, 0.05], [0.22, 0.09], [0.34, 0.26], [0.42, 0.33], [0.42, 0.38]]}>{place === "palace" ? <Brass /> : S}</Turned>
        </group>
      ))}
      <Box at={[0, 4.66, -3.4]} size={[14.8, 0.36, 0.9]}>{S}</Box>{Array.from({ length: 52 }, (_, i) => <Box key={i} at={[-6.9 + i * 0.27, 4.42, -2.99]} size={[0.13, 0.11, 0.1]}>{S}</Box>)}
      {[-4.95, -2.47, 0, 2.47, 4.95].map((x, i) => i % 2 ? (
        <group key={x} position={[x, 0, -3.78]}><mesh castShadow receiveShadow geometry={banner} position={[0, 2.75, 0.05]}><Stuff of="cloth" tile={2} color={cloth} side={DoubleSide} /></mesh><Rod at={[0, 4.02, 0.06]} r={0.03} l={1.2} turn={SIDE}><Brass /></Rod><Rod at={[0, 3.1, 0.13]} r={0.24} l={0.015} turn={FRONT} sides={32}><Brass /></Rod><Rod at={[0, 1.51, 0.06]} r={0.022} l={1} turn={SIDE}><Brass /></Rod></group>
      ) : (
        <group key={x} position={[x, 0, -3.94]}>
          <mesh position={[0, 2.95, 0.03]} userData={{ live: true }}><shapeGeometry args={[ARCH()]} /><meshBasicMaterial map={null} color={night ? "#26345e" : "#e4eef2"} fog={false} /></mesh>
          {[-0.3, 0, 0.3].map((d) => <Box key={d} at={[d, 2.75, 0.06]} size={[0.035, 2.1, 0.05]}>{S}</Box>)}{[2, 2.55, 3.1].map((y) => <Box key={y} at={[0, y, 0.06]} size={[1.2, 0.035, 0.05]}>{S}</Box>)}
          <mesh castShadow position={[0, 3.2, 0.06]}><torusGeometry args={[0.65, 0.075, 12, 40, Math.PI]} />{S}</mesh>{[-0.65, 0.65].map((d) => <Box key={d} at={[d, 2.35, 0.06]} size={[0.15, 1.75, 0.16]}>{S}</Box>)}<Box at={[0, 1.46, 0.12]} size={[1.6, 0.1, 0.3]}>{S}</Box>
        </group>
      ))}
      {[-1, 1].map((d) => <group key={d} userData={{ live: true }}><mesh receiveShadow position={[d * 6.95, 2.5, 0.4]} rotation={[0, -d * Math.PI / 2, 0]}><planeGeometry args={[9, 5]} /><Stuff of="wall" tile={2} color={pale} /></mesh><mesh position={[d * 6.9, 0.5, 0.4]} rotation={[0, -d * Math.PI / 2, 0]}><planeGeometry args={[9, 1]} /><Wood color="#7a4c30" tile={3} /></mesh></group>)}
      <mesh position={[0, 4.95, 0.4]} rotation={FRONT} userData={{ live: true }}><planeGeometry args={[14, 9]} /><Stuff of="wall" tile={2} color="#e9e0cc" /></mesh>{[-4.6, -2.3, 0, 2.3, 4.6].map((x) => <Box key={x} at={[x, 4.88, -0.6]} size={[0.16, 0.14, 6]}>{S}</Box>)}
      {(place === "museum" ? [-3.4, 0, 3.4] : [0]).map((x) => place === "museum" ? <group key={x} position={[x, 4.5, -1.4]}><Rod r={0.09} l={0.26} turn={[0.5, 0, 0]}><Paint c="#17181d" /></Rod><pointLight position={[0, -0.6, -0.5]} color="#ffeccc" intensity={13} distance={6} decay={2} /></group> : <Chandelier key={x} at={[x, 3.85, -0.8]} />)}
    </>
  );
}
const ARCH = once(() => { const s = new Shape(); s.moveTo(-0.6, -1.45); s.lineTo(0.6, -1.45); s.lineTo(0.6, 0.25); s.absarc(0, 0.25, 0.6, 0, Math.PI, false); s.lineTo(-0.6, -1.45); return s; });
function Chandelier({ at }: { at: V3 }) {
  return <group position={at}><Rod at={[0, 0.65, 0]} r={0.018} l={1}><Brass /></Rod>{([[0.78, 0, 14], [0.44, 0.24, 8]] as const).map(([r, y, n]) => <group key={r} position={[0, y, 0]}><mesh castShadow rotation={FRONT}><torusGeometry args={[r, 0.022, 10, 56]} /><Brass /></mesh>{Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283; return <group key={i} position={[Math.cos(a) * r, 0, Math.sin(a) * r]}><Rod at={[0, 0.08, 0]} r={0.019} l={0.14} sides={10}><Clay c="#f2ead6" /></Rod><mesh position={[0, 0.185, 0]} scale={[0.55, 1, 0.55]} userData={{ live: true }}><sphereGeometry args={[0.032, 10, 8]} /><meshBasicMaterial color={[6, 3.8, 1.7]} fog={false} /></mesh><Ball at={[0, -0.08, 0]} r={0.024}><meshStandardMaterial color="#eef4f6" metalness={0.9} roughness={0.08} /></Ball></group>; })}</group>)}<Turned at={[0, -0.32, 0]} profile={[[0, 0], [0.06, 0.06], [0.03, 0.16], [0.09, 0.3], [0.04, 0.5], [0.02, 0.8]]}><Brass /></Turned><pointLight position={[0, -0.2, 0.5]} color="#ffc27a" intensity={24} distance={11} decay={2} /></group>;
}

/** Stepped temple towers against the open sky. */
export function Shrine({ color }: { color: string }) {
  const stone = <Stuff of="plaster" tile={1.1} color={color} />, edge = `#${new Color(color).offsetHSL(0, -0.08, 0.14).getHexString()}`;
  const tower = (x: number, z: number, s: number) => (
    <group key={x} position={[x, 0, z]} scale={s}>
      <Box at={[0, 0.12, 0.3]} size={[3.6, 0.24, 2.9]}><Stuff of="rock" tile={0.6} color="#b9a994" /></Box><Box at={[0, 1.02, 0]} size={[2.6, 1.7, 1.7]}>{stone}</Box><Box at={[0, 1.9, 0]} size={[2.8, 0.14, 1.9]}><Clay c={edge} /></Box>
      {Array.from({ length: 11 }, (_, i) => { const w = 2.36 * (1 - i / 12.5) ** 0.85, y = 2.08 + i * 0.29; return <React.Fragment key={i}><Box at={[0, y, 0]} size={[w, 0.22, w * 0.66]}>{stone}</Box><Box at={[0, y + 0.135, 0]} size={[w + 0.09, 0.06, w * 0.66 + 0.09]}><Clay c={edge} /></Box>{Array.from({ length: Math.max(3, 10 - i) }, (_, k, n = Math.max(3, 10 - i)) => <Turned key={k} at={[(k - (n - 1) / 2) * ((w - 0.16) / n), y - 0.1, w * 0.33 + 0.02]} profile={[[0.075, 0], [0.085, 0.05], [0.05, 0.13], [0.06, 0.17], [0, 0.23]]}><Clay c={edge} /></Turned>)}</React.Fragment>; })}
      <Turned at={[0, 5.24, 0]} profile={[[0.18, 0], [0.42, 0.1], [0.42, 0.2], [0.2, 0.28]]}>{stone}</Turned><Turned at={[0, 5.5, 0]} profile={[[0.1, 0], [0.2, 0.13], [0.17, 0.27], [0.06, 0.36], [0.09, 0.44], [0, 0.66]]}><Brass /></Turned>
      <Rod at={[0.32, 5.8, 0]} r={0.016} l={1.5} sides={7}><Wood /></Rod><mesh castShadow position={[0.62, 6.35, 0]} rotation={[0, 0, -Math.PI / 2]}><coneGeometry args={[0.2, 0.62, 3]} /><Fabric c="#e8742a" two /></mesh>
      <Box at={[0, 0.98, 0.87]} size={[0.92, 1.5, 0.05]}><Clay c="#1c0f0a" /></Box><pointLight position={[0, 1.1, 1.3]} color="#ff9d48" intensity={7} distance={4} decay={2} />{[-1.05, -0.62, 0.62, 1.05].map((d) => <Turned key={d} at={[d, 0.24, 1.4]} profile={[[0.17, 0], [0.17, 0.12], [0.1, 0.2], [0.12, 0.6], [0.09, 0.95], [0.13, 1.1], [0.12, 1.3], [0.2, 1.42]]}><Clay c={edge} /></Turned>)}<Box at={[0, 1.76, 1.35]} size={[2.7, 0.16, 0.9]}><Clay c={edge} /></Box>
      {[0, 1, 2].map((i) => <Box key={i} at={[0, 0.06 + i * 0.07, 2.2 - i * 0.2]} size={[1.4, 0.1, 0.34]}><Stuff of="rock" tile={0.6} color="#b9a994" /></Box>)}
    </group>
  );
  return <>{tower(0, -6.2, 1.05)}{tower(-5.1, -7.4, 0.86)}{tower(5.1, -7.4, 0.86)}<Box at={[-6.2, 0.55, -4.6]} size={[5, 1.1, 0.35]}><Stuff of="brick" tile={0.5} color="#d8b89a" /></Box><Box at={[6.2, 0.55, -4.6]} size={[5, 1.1, 0.35]}><Stuff of="brick" tile={0.5} color="#d8b89a" /></Box></>;
}

/** A crooked house on a hill with somebody still awake in it. */
export function Mansion() {
  const dark = "#6a6474", roof = "#3a3644", trim = "#8d8794";
  const block = (x: number, z: number, w: number, h: number, lean: number, lit: number) => (
    <group key={x} position={[x, 0.3, z]} rotation={[0, 0, lean]}>
      <Box at={[0, h / 2, 0]} size={[w, h, 1.8]}><Wood color={dark} tile={0.75} /></Box><Box at={[0, h, 0]} size={[w + 0.4, 0.12, 2.2]}><Wood color={trim} /></Box>
      <Cone at={[0, h + 1.2, 0]} r={w * 0.86} h={2.3} sides={4} turn={[0, Math.PI / 4, 0]}><Stuff of="brick" tile={3} color={roof} /></Cone><Rod at={[0, h + 2.7, 0]} r={0.014} l={0.9} sides={6}><Iron /></Rod>
      {[-1, 1].map((d) => <Box key={d} at={[(d * w) / 2, h / 2, 0.92]} size={[0.13, h, 0.08]}><Wood color={trim} /></Box>)}
      {Array.from({ length: Math.floor(h / 1.4) }, (_, r) => (w > 2.6 ? [-0.33, 0, 0.33] : [-0.24, 0.24]).filter((d) => !(r === 0 && d === 0)).map((d, c) => { const on = (r * 2 + c) % 5 === lit; return (
        <group key={`${r}${c}`} position={[d * w, 0.95 + r * 1.35, 0.92]}>
          <mesh userData={{ live: true }} position={[0, 0, 0.005]}><planeGeometry args={[0.46, 0.84]} /><meshStandardMaterial color="#0b0e16" roughness={0.12} metalness={0.5} emissive="#ffa23e" emissiveIntensity={on ? 1.7 : 0} /></mesh>
          {[-0.26, 0.26].map((k) => <Box key={k} at={[k, 0, 0.02]} size={[0.06, 0.95, 0.07]}><Wood color={trim} /></Box>)}{[-0.45, 0, 0.47].map((k) => <Box key={k} at={[0, k, 0.02]} size={[k ? 0.6 : 0.46, k ? 0.07 : 0.03, 0.08]}><Wood color={trim} /></Box>)}<Box at={[0, 0, 0.02]} size={[0.03, 0.84, 0.04]}><Wood color={trim} /></Box>
          <Box at={[-0.42, 0, 0.03]} size={[0.24, 0.9, 0.03]} turn={[0, 0, c ? 0.12 : -0.03]}><Wood color="#4c4658" /></Box>
        </group>
      ); }))}
    </group>
  );
  return <>{block(-2.9, -7.4, 2.4, 3.4, 0.025, 1)}{block(0.1, -6.9, 3.5, 2.9, 0, 3)}{block(3.1, -7.6, 2.1, 5, -0.035, 2)}
    <group position={[0.1, 0.3, -5.7]}><Box at={[0, 0.1, 0]} size={[3.6, 0.2, 1.2]}><Wood color="#5a5462" /></Box>{[-1.6, -0.7, 0.7, 1.6].map((x) => <Turned key={x} at={[x, 0.2, 0.45]} profile={[[0.09, 0], [0.06, 0.12], [0.055, 1.4], [0.09, 1.55]]}><Wood color={trim} /></Turned>)}<Box at={[0, 1.85, 0.05]} size={[3.9, 0.12, 1.4]} turn={[0.12, 0, 0.02]}><Wood color={roof} /></Box><Box at={[0, 0.95, -0.27]} size={[0.8, 1.5, 0.08]}><Wood color="#5b3040" /></Box><pointLight position={[0, 1.4, 0.9]} color="#ff9d48" intensity={9} distance={6} decay={2} />{[0, 1].map((i) => <Box key={i} at={[0, -0.02 - i * 0.12, 0.8 + i * 0.26]} size={[1.5, 0.12, 0.3]}><Wood color="#5a5462" /></Box>)}</group></>;
}

/** A deck with a wall of windows on to another world. */
export function Bridge({ wall }: { wall: string }) {
  const M = <Stuff of="deckplate" tile={0.6} color={wall} metalness={0.7} />, L = <Stuff of="paint" color="#d7dce2" metalness={0.4} />;
  const planet = useRef<Mesh>(null);
  useFrame((_, dt) => { if (planet.current) planet.current.rotation.y += Math.min(dt, 0.1) * 0.012; });
  return (
    <>
      <group userData={{ live: true }}>
        <group position={[13, 6, -46]} rotation={[0.2, 0, 0.35]}><mesh ref={planet}><sphereGeometry args={[11, 72, 48]} /><Stuff of="dune" tile={1} tileY={0.35} color="#d69a6c" fog={false} bump={0.15} /></mesh><mesh rotation={[1.35, 0, 0]}><ringGeometry args={[14, 21, 128]} /><meshBasicMaterial map={RINGS()} transparent opacity={0.7} side={DoubleSide} depthWrite={false} fog={false} /></mesh></group>
        <mesh position={[-15, 10, -50]}><sphereGeometry args={[2.6, 40, 28]} /><Stuff of="rock" tile={1.5} color="#c9c6c2" fog={false} /></mesh><directionalLight position={[-30, 18, -4]} intensity={2.2} color="#fff2dc" />
      </group>
      <Box at={[0, 0.42, -3.8]} size={[14, 0.84, 0.5]}>{M}</Box><Box at={[0, 0.88, -3.7]} size={[14, 0.1, 0.7]}>{L}</Box><Box at={[0, 4.45, -3.8]} size={[14, 0.7, 0.6]}>{M}</Box>
      {[-6.7, -3.6, 0, 3.6, 6.7].map((x) => <Box key={x} at={[x, 2.5, -3.8]} size={[0.24, 3.6, 0.42]} r={0.06}>{L}</Box>)}{[-5.1, -1.8, 1.8, 5.1].map((x) => <Box key={x} at={[x, 0.62, -3.53]} size={[2.4, 0.04, 0.02]}><Lit c="#5fd8ff" power={2.4} /></Box>)}
      {[-1, 1].map((d) => <group key={d}>{[-2.4, 0.2, 2.8].map((z) => <React.Fragment key={z}><mesh receiveShadow position={[d * 6.9, 2.1, z]} rotation={[0, -d * Math.PI / 2, 0]} userData={{ live: true }}><boxGeometry args={[2.3, 4, 0.2]} />{M}</mesh><Box at={[d * 6.7, 2.4, z + 1.3]} size={[0.3, 4.8, 0.22]} r={0.06}>{L}</Box><Box at={[d * 6.77, 3.5, z]} size={[0.03, 0.07, 1.9]}><Lit c="#dff2ff" power={3} /></Box>{Array.from({ length: 5 }, (_, i) => <Box key={i} at={[d * 6.77, 1.2 + (i % 3) * 0.28, z - 0.6 + i * 0.28]} size={[0.02, 0.09, 0.14]}><Lit c={["#54d6a5", "#ffca58", "#ff6b5a"][i % 3]} power={1.6} /></Box>)}</React.Fragment>)}</group>)}
      <mesh position={[0, 4.8, 0.4]} rotation={FRONT} userData={{ live: true }}><planeGeometry args={[14, 9]} />{M}</mesh>{[-3.2, 3.2].map((x) => <React.Fragment key={x}><Box at={[x, 4.72, 0.2]} size={[0.3, 0.08, 7]}><Lit c="#e6f4ff" power={2.6} /></Box><pointLight position={[x, 4, 0]} color="#cfe6ff" intensity={20} distance={9} decay={2} /></React.Fragment>)}
    </>
  );
}
const RINGS = once(() => draw(512, 512, (c) => { c.translate(256, 256); for (let r = 168; r < 256; r += 1) { const k = fbm(r / 256, 0.3, 40, 3); c.strokeStyle = `rgba(${200 + k * 50},${170 + k * 50},${130 + k * 50},${k * k * 1.4})`; c.lineWidth = 1.4; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); } }));

/* ---------- props ---------- */

const JARS = ["#A9583A", "#d6a13c", "#4F7A72", "#e2d7c0", "#7c2f28"];
const BARREL: [number, number][] = [[0, 0], [0.24, 0], [0.31, 0.2], [0.33, 0.4], [0.31, 0.6], [0.24, 0.8], [0.2, 0.8], [0, 0.77]];
const BASIN: [number, number][] = [[0, 0], [0.9, 0], [1.05, 0.12], [1.1, 0.36], [1, 0.36], [0.94, 0.2], [0, 0.18]];

const Wheel = ({ at, r }: { at: V3; r: number }) => <mesh castShadow position={at}><torusGeometry args={[r, r * 0.35, 12, 28]} /><Paint c="#1c1c20" /></mesh>;
const Flame = ({ at, s = 1 }: { at: V3; s?: number }) => <group position={at} scale={s}><Fire at={[0, -0.05, 0]} s={0.17} tongues={2} /></group>;
function Coral({ i }: { i: number }) {
  const c = ["#ff7a62", "#ffb84f", "#d88ae6", "#f2e2c8"][i % 4];
  return <group>{Array.from({ length: 9 }, (_, k) => { const a = k * 2.4 + i, l = 0.5 + (k % 4) * 0.2; return <group key={k} position={[Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12]} rotation={[Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4]}><Rod at={[0, l / 2, 0]} r={0.045} r2={0.085} l={l} sides={10}><Stuff of="drift" tile={2} color={c} bump={1.6} /></Rod>{[-1, 1].map((d) => <Rod key={d} at={[d * 0.09, l * 0.72, 0]} r={0.022} r2={0.045} l={l * 0.5} turn={[0, 0, d * -0.6]} sides={8}><Stuff of="drift" tile={2} color={c} bump={1.6} /></Rod>)}</group>; })}</group>;
}
/** Canvas full of wind, a metre each way, wider at the foot. */
const sail = once(() => { const g = new PlaneGeometry(1, 1, 24, 18), p = g.attributes.position; for (let i = 0; i < p.count; i += 1) { const x = p.getX(i), y = p.getY(i), v = 0.5 - y; p.setXYZ(i, x * (0.86 + v * 0.2), y + Math.cos(x * Math.PI) * v * 0.13, Math.cos(x * Math.PI) * Math.sin((0.25 + v * 0.75) * Math.PI) * 0.42); } g.computeVertexNormals(); return g; });
/** What a looking glass shows of a room: a window, a wall, somebody's shelf. */
const GLASS = once(() => draw(256, 512, (c) => {
  const g = c.createLinearGradient(0, 0, 256, 512); g.addColorStop(0, "#c9c0b0"); g.addColorStop(0.5, "#8d8478"); g.addColorStop(1, "#4c443c"); c.fillStyle = g; c.fillRect(0, 0, 256, 512);
  c.filter = "blur(5px)"; c.fillStyle = "#f6ecd2"; c.fillRect(140, 80, 78, 150); c.fillStyle = "#7d7264"; c.fillRect(176, 80, 6, 150); c.fillRect(140, 150, 78, 5); c.fillStyle = "#5a4636"; c.fillRect(20, 250, 84, 200); c.fillStyle = "#6b5a48"; c.fillRect(0, 440, 256, 72);
  c.filter = "none"; c.fillStyle = "rgba(255,255,255,.12)"; c.beginPath(); c.moveTo(30, 0); c.lineTo(110, 0); c.lineTo(0, 260); c.lineTo(0, 90); c.fill();
}));
/** Things that hang on a wall or stand at the edge, by name. `i` only varies them. */
export function Thing({ kind, i, tint }: { kind: string; i: number; /** The colour the writing gave it. */ tint?: string }): React.ReactNode {
  switch (kind) {
    case "fridge": return (
      <group>
        <Box at={[0, 0.98, 0]} size={[0.92, 1.92, 0.74]} r={0.09}><Paint c={tint ?? (i % 2 ? "#c7675a" : "#7fb3ad")} /></Box>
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
        <Box at={[0, 0.3, 0]} size={[2, 0.36, 0.86]} r={0.08}><Fabric c={tint ?? "#8c4a42"} /></Box>
        <Box at={[0, 0.74, -0.32]} size={[2, 0.72, 0.26]} r={0.1}><Fabric c={tint ?? "#8c4a42"} /></Box>
        {[-1, 1].map((d) => <React.Fragment key={d}><Box at={[d * 0.98, 0.5, 0]} size={[0.24, 0.6, 0.88]} r={0.1}><Fabric c={tint ?? "#7a3c36"} /></Box><Box at={[d * 0.44, 0.52, 0.06]} size={[0.84, 0.18, 0.7]} r={0.07}><Fabric c={tint ?? "#a55a4e"} /></Box><Box at={[d * 0.62, 0.76, -0.08]} size={[0.38, 0.36, 0.14]} r={0.06} turn={[-0.2, 0, d * 0.2]}><Stuff of="knit" tile={2} color={d > 0 ? "#d6a13c" : "#4F7A72"} /></Box></React.Fragment>)}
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
        <Box at={[0, 1.1, 0.045]} size={[0.8, 1.84, 0.03]} turn={[-0.06, 0, 0]}><meshStandardMaterial map={GLASS()} metalness={0.25} roughness={0.14} /></Box>
        {[-0.4, 0.4].map((x) => <Rod key={x} at={[x, 0.5, -0.2]} r={0.025} l={1.1} turn={[0.3, 0, 0]}><Wood /></Rod>)}
      </group>
    );
    case "barrels": return <>{([[-0.38, 0, 0], [0.36, 0, 0.08], [0, 0.8, 0.02]] as V3[]).map((at, k) => <group key={k} position={at}><Turned profile={BARREL}><Wood color={k === 1 ? "#8a5a38" : "#9c6a44"} /></Turned>{[0.13, 0.4, 0.67].map((y) => <mesh key={y} castShadow position={[0, y, 0]} rotation={FRONT}><torusGeometry args={[y === 0.4 ? 0.332 : 0.296, 0.014, 8, 36]} /><Iron /></mesh>)}</group>)}</>;
    case "crates": return <>{([[-0.4, 0.3, 0, 0.6], [0.36, 0.27, 0.06, 0.54], [-0.14, 0.82, 0, 0.44]] as const).map(([x, y, z, s], k) => <group key={k} position={[x, y, z]} rotation={[0, k * 0.4 - 0.2, 0]}><Box size={[s, s, s]}><Wood color="#a87a4c" /></Box>{[-1, 1].flatMap((a) => [<Box key={`h${a}`} at={[0, a * s * 0.43, s / 2]} size={[s, s * 0.13, 0.03]}><Wood color="#c49660" /></Box>, <Box key={`v${a}`} at={[a * s * 0.43, 0, s / 2]} size={[s * 0.13, s, 0.03]}><Wood color="#c49660" /></Box>])}</group>)}</>;
    case "campfire": return (
      <group>
        {Array.from({ length: 9 }, (_, k) => <Ball key={k} at={[Math.cos(k * 0.7) * 0.46, 0.06, Math.sin(k * 0.7) * 0.46]} r={[0.13, 0.1, 0.12]}><Stuff of="rock" color="#a8a29a" roughness={1} /></Ball>)}
        {[0, 1, 2, 3].map((k) => <Rod key={k} at={[Math.cos(k * 1.57) * 0.12, 0.2, Math.sin(k * 1.57) * 0.12]} r={0.05} l={0.6} turn={[Math.sin(k * 1.57) * -0.7, 0, Math.cos(k * 1.57) * 0.7]} sides={9}><Wood color="#4c3323" /></Rod>)}
        <Fire at={[0, 0.1, 0]} s={1} /><Rod at={[0, 0.05, 0]} r={0.3} l={0.05}><Lit c="#ff5a1c" power={1.6} /></Rod>
        <pointLight position={[0, 0.8, 0.3]} color="#ff8f3c" intensity={9} distance={5.5} decay={2} />
      </group>
    );
    case "tent": return (
      <group>
        {[-1, 1].map((d) => <Box key={d} at={[d * 0.5, 0.72, 0]} size={[0.05, 1.75, 1.5]} turn={[0, 0, d * 0.6]}><Fabric c={tint ?? (i % 2 ? "#4f7f86" : "#c77b3c")} two /></Box>)}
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
        {Array.from({ length: 22 }, (_, k) => { const a = (k / 22) * 6.283; return <Rod key={k} at={[Math.cos(a) * 1.3, 1.16, Math.sin(a) * 1.3]} r={0.045} r2={0.02} l={0.24} turn={[Math.sin(a) * -0.5, 0, Math.cos(a) * 0.5]} sides={6}><Stuff of="knit" tile={3} color="#a8823f" /></Rod>; })}
      </group>
    );
    case "cactus": return <group>{([[0, 0.7, 1.4, 0.19], [-0.36, 0.86, 0.6, 0.11], [0.36, 1.08, 0.6, 0.11]] as const).map(([x, y, l, r]) => <mesh key={x} castShadow position={[x, y, 0]}><capsuleGeometry args={[r, l - r, 8, 14]} /><Stuff of="knit" tile={3} color="#5b8a55" bump={1.6} /></mesh>)}{[[-0.2, 0.62], [0.2, 0.84]].map(([x, y]) => <Rod key={x} at={[x, y, 0]} r={0.1} l={0.34} turn={SIDE}><Stuff of="knit" tile={3} color="#5b8a55" /></Rod>)}<Ball at={[0, 1.5, 0]} r={0.08}><Fabric c="#e0607a" /></Ball></group>;
    case "umbrella": return <group rotation={[0, 0, 0.12]}><Rod at={[0, 1.05, 0]} r={0.03} l={2.1}><Wood color="#d8c6a0" /></Rod>{Array.from({ length: 10 }, (_, k) => <mesh key={k} castShadow position={[0, 1.95, 0]}><coneGeometry args={[1.15, 0.5, 3, 1, true, k * 0.6283, 0.6283]} /><Fabric c={k % 2 ? "#f3ead6" : tint ?? "#d8574a"} two /></mesh>)}<Box at={[0.7, 0.16, 0.3]} size={[0.5, 0.06, 1.2]} turn={[0.12, 0.3, 0]}><Fabric c="#4f9aa0" /></Box></group>;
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
    case "postbox": return <group><Rod at={[0, 0.08, 0]} r={0.36} l={0.16}><Paint c="#1c1a1c" /></Rod><Rod at={[0, 0.78, 0]} r={0.3} l={1.3} sides={32}><Paint c={tint ?? "#b8261f"} /></Rod><Rod at={[0, 1.47, 0]} r={0.36} l={0.08} sides={32}><Paint c={tint ?? "#b8261f"} /></Rod><Turned at={[0, 1.5, 0]} profile={[[0.33, 0], [0.24, 0.12], [0.08, 0.18], [0, 0.2]]}><Paint c={tint ?? "#b8261f"} /></Turned><Box at={[0, 1.18, 0.29]} size={[0.34, 0.06, 0.06]}><Paint c="#17090a" /></Box><Box at={[0, 0.8, 0.29]} size={[0.24, 0.3, 0.03]}><Clay c="#efe6d2" /></Box></group>;
    case "cell": return <group><Box at={[0, 1.2, -0.35]} size={[2.1, 2.4, 0.06]}><Clay c="#3a3733" /></Box>{Array.from({ length: 11 }, (_, k) => <Rod key={k} at={[-1 + k * 0.2, 1.2, 0.2]} r={0.025} l={2.35} sides={10}><Iron /></Rod>)}{[0.05, 1.2, 2.38].map((y) => <Box key={y} at={[0, y, 0.2]} size={[2.16, 0.08, 0.08]}><Iron /></Box>)}<Box at={[0.42, 1.1, 0.27]} size={[0.16, 0.22, 0.08]}><Brass /></Box><Box at={[-0.2, 0.38, -0.1]} size={[1.4, 0.07, 0.4]}><Wood /></Box></group>;
    case "speakers": return <>{[0, 1].map((k) => <group key={k} position={[0, 0.55 + k * 1.02, 0]}><Box size={[0.86, 1, 0.62]} r={0.04}><Paint c="#22232a" /></Box>{([[-0.16, 0.27], [0.27, 0.13]] as const).map(([y, r]) => <group key={y} position={[0, y, 0.32]}><mesh><torusGeometry args={[r, 0.025, 10, 32]} /><Steel /></mesh><mesh><circleGeometry args={[r, 32]} /><meshStandardMaterial color="#101014" roughness={0.6} /></mesh><Ball at={[0, 0, 0.01]} r={[r * 0.35, r * 0.35, 0.04]}><Paint c="#3a3b44" /></Ball></group>)}</group>)}</>;
    case "drums": return <group>{([[0, 0.42, 0.1, 0.42, 0.46, 1], [-0.6, 0.62, 0.05, 0.22, 0.26, 0], [0.6, 0.62, 0.05, 0.22, 0.26, 0], [-0.24, 1.02, -0.12, 0.17, 0.2, 0], [0.24, 1.02, -0.12, 0.17, 0.2, 0]] as const).map(([x, y, z, r, l, up], k) => <group key={k} position={[x, y, z]} rotation={up ? FRONT : [0.35, 0, 0]}><Rod r={r} l={l} sides={32}><Paint c={tint ?? "#a02a30"} /></Rod><Rod at={[0, l / 2, 0]} r={r * 0.97} l={0.02} sides={32}><Clay c="#f0e8d8" /></Rod>{[-1, 1].map((d) => <mesh key={d} position={[0, (d * l) / 2, 0]} rotation={FRONT}><torusGeometry args={[r, 0.016, 8, 32]} /><Steel /></mesh>)}</group>)}{[-0.95, 0.95].map((x) => <group key={x}><Rod at={[x, 0.65, -0.1]} r={0.014} l={1.3}><Steel /></Rod><Turned at={[x, 1.3, -0.1]} turn={[0.2, 0, x * 0.15]} profile={[[0.3, 0], [0.08, 0.03], [0.04, 0.06], [0, 0.06]]}><Brass /></Turned></group>)}</group>;
    case "mast": return (
      <group>
        <Rod at={[0, 2.1, 0]} r={0.12} r2={0.08} l={4.2}><Wood color="#7a5438" /></Rod>
        {([[3.35, 2.1, 1.05], [1.95, 2.9, 1.35]] as const).map(([y, w, h]) => <group key={y} position={[0, y, 0.1]}><Rod at={[0, h / 2, 0]} r={0.045} l={w + 0.3} turn={SIDE}><Wood /></Rod><mesh castShadow receiveShadow geometry={sail()} scale={[w, h, 1]}><Fabric c={tint ?? "#efe3c8"} two /></mesh></group>)}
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
        <Box at={[0, 0.5, 0]} size={[2.2, 1, 0.8]} r={0.05}><Paint c={tint ?? "#4f6f70"} /></Box><Rod at={[-0.62, 1.38, 0]} r={0.36} l={0.8}><Paint c="#a8612f" /></Rod><Turned at={[-0.62, 1.78, 0]} profile={[[0.36, 0], [0.26, 0.16], [0.08, 0.24], [0, 0.25]]}><Brass /></Turned>
        {([[0.18, 0.62, 0.3, 12], [0.7, 0.72, 0.2, 9], [0.62, 0.32, 0.17, 8]] as const).map(([x, y, r, n]) => <group key={x} position={[x, y, 0.45]}><Rod r={r} l={0.08} turn={FRONT} sides={28}><Brass /></Rod>{Array.from({ length: n }, (_, k) => <Box key={k} at={[Math.cos((k / n) * 6.283) * r, Math.sin((k / n) * 6.283) * r, 0]} size={[0.09, 0.09, 0.08]} turn={[0, 0, (k / n) * 6.283]}><Brass /></Box>)}<Rod at={[0, 0, 0.05]} r={r * 0.3} l={0.05} turn={FRONT}><Iron /></Rod></group>)}
        {[-0.85, -0.6].map((x) => <group key={x} position={[x, 0.68, 0.42]}><Rod r={0.1} l={0.04} turn={FRONT}><Clay c="#efe6d2" /></Rod><Box at={[0.02, 0.02, 0.03]} size={[0.09, 0.012, 0.01]} turn={[0, 0, 0.7]}><Paint c="#a02a30" /></Box></group>)}
        <Rod at={[0.6, 1.5, -0.1]} r={0.08} l={1}><Iron /></Rod><Rod at={[0.1, 1.95, -0.1]} r={0.08} l={1.1} turn={SIDE}><Iron /></Rod>{[0, 1, 2].map((k) => <Bulb key={k} at={[0.86 + k * 0.1, 1.06, 0.25]} size={0.035} power={4} color={["#54D6A5", "#FFCA58", "#E4414C"][k]} />)}
      </group>
    );
    case "portraits": return <group position={[0, 0.5, -0.72]}>{([[-0.62, 1.5, 0.75, 1], [0.35, 1.7, 0.6, 0.8], [0.42, 0.85, 0.7, 0.55]] as const).map(([x, y, w, h], k) => <group key={k} position={[x, y, 0]} rotation={[0, 0, k === 1 ? 0.06 : 0]}><Box size={[w + 0.14, h + 0.14, 0.07]}><Brass /></Box><Box at={[0, 0, 0.03]} size={[w, h, 0.03]}><Fabric c={["#3d4f56", "#5b2f30", "#4a4a30"][k]} /></Box><Ball at={[0, h * 0.1, 0.05]} r={[h * 0.15, h * 0.19, 0.02]}><Clay c="#b98660" /></Ball><Ball at={[0, -h * 0.28, 0.05]} r={[h * 0.3, h * 0.2, 0.02]}><Fabric c={["#8c2f38", "#d6a13c", "#4F7A72"][k]} /></Ball></group>)}</group>;
    case "snowman": return <group>{([[0.38, 0.48], [1, 0.34], [1.46, 0.24]] as const).map(([y, r]) => <Ball key={y} at={[0, y, 0]} r={r}><Stuff of="drift" tile={1} color="#f6fafc" /></Ball>)}{[-0.08, 0.08].map((x) => <Ball key={x} at={[x, 1.52, 0.21]} r={0.028}><Paint c="#141414" /></Ball>)}<Cone at={[0, 1.45, 0.32]} r={0.04} h={0.24} turn={FRONT}><Paint c="#e07a2c" /></Cone><mesh castShadow position={[0, 1.25, 0]} rotation={FRONT}><torusGeometry args={[0.24, 0.06, 12, 30]} /><Stuff of="knit" tile={3} color="#c4392f" /></mesh><Rod at={[0, 1.68, 0]} r={0.27} l={0.03}><Paint c="#1c1a20" /></Rod><Rod at={[0, 1.82, 0]} r={0.17} l={0.28}><Paint c="#1c1a20" /></Rod>{[-1, 1].map((d) => <Rod key={d} at={[d * 0.55, 1.12, 0]} r={0.018} l={0.6} turn={[0, 0, d * -1.1]} sides={7}><Wood color="#4c3323" /></Rod>)}</group>;
    case "hay": return <>{([[-0.42, 0.36, 0], [0.5, 0.36, 0.05], [0.05, 1.02, 0]] as V3[]).map((at, k) => <group key={k} position={at} rotation={[0, k * 0.3, 0]}><Rod r={0.36} l={0.8} turn={k === 1 ? FRONT : SIDE} sides={28}><Stuff of="knit" tile={3} color="#d0a84e" bump={1.8} /></Rod></group>)}</>;
    case "fence": return <group>{[-0.9, -0.3, 0.3, 0.9].map((x, k) => <Box key={x} at={[x, 0.45, 0]} size={[0.11, 0.9 + (k % 2) * 0.08, 0.07]}><Wood color="#c9a878" /></Box>)}{[0.3, 0.66].map((y) => <Box key={y} at={[0, y, 0.05]} size={[2.1, 0.09, 0.04]} turn={[0, 0, y > 0.5 ? 0.02 : -0.015]}><Wood color="#b8946a" /></Box>)}</group>;
    case "weights": return <group><Box at={[0, 0.42, 0]} size={[1.7, 0.08, 0.42]}><Iron /></Box><Box at={[0, 0.85, -0.12]} size={[1.7, 0.08, 0.42]}><Iron /></Box>{[-0.8, 0.8].map((x) => <Box key={x} at={[x, 0.5, -0.05]} size={[0.08, 1, 0.5]}><Paint c="#c4392f" /></Box>)}{[0.56, 0.99].flatMap((y, r) => [-0.5, 0, 0.5].map((x) => <group key={`${y}${x}`} position={[x, y, r ? -0.12 : 0]}><Rod r={0.025} l={0.34} turn={SIDE}><Steel /></Rod>{[-0.14, 0.14].map((d) => <Rod key={d} at={[d, 0, 0]} r={0.11 - r * 0.02} l={0.1} turn={SIDE} sides={10}><Paint c="#26272e" /></Rod>)}</group>))}</group>;
    case "counter": return <group><Box at={[0, 0.55, 0]} size={[2.3, 1.1, 0.62]}><Wood color="#94633f" tile={0.7} /></Box><Box at={[0, 1.13, 0]} size={[2.45, 0.07, 0.76]}><Clay c="#d9cdb8" /></Box>{[-0.72, 0, 0.72].map((x) => <Box key={x} at={[x, 0.56, 0.32]} size={[0.6, 0.76, 0.03]}><Wood color="#ad7a50" /></Box>)}<Turned at={[0.7, 1.17, 0.08]} profile={[[0.14, 0], [0.13, 0.03], [0.1, 0.09], [0.03, 0.12], [0, 0.125]]}><Brass /></Turned><Box at={[-0.6, 1.3, -0.05]} size={[0.5, 0.3, 0.34]} r={0.03}><Paint c="#6d7f74" /></Box><Box at={[-0.6, 1.5, -0.12]} size={[0.34, 0.16, 0.06]}><Paint c="#26272e" /></Box>{[0.02, 0.06, 0.1].map((y, k) => <Box key={y} at={[0.1, 1.17 + y, 0.05]} size={[0.34, 0.03, 0.24]} turn={[0, k * 0.2, 0]}><Fabric c={["#efe6d2", "#d8b98a", "#c96a58"][k]} /></Box>)}</group>;
    case "wickets": return <group>{[-0.16, 0, 0.16].map((x) => <Rod key={x} at={[x, 0.55, 0]} r={0.03} l={1.1}><Wood color="#e6cf9c" /></Rod>)}{[-0.08, 0.08].map((x) => <Rod key={x} at={[x, 1.12, 0]} r={0.018} l={0.15} turn={SIDE}><Wood color="#c4392f" /></Rod>)}<Box at={[0.62, 0.48, 0.05]} size={[0.17, 0.66, 0.06]} turn={[0, 0, -0.35]}><Wood color="#dcbc82" /></Box><Rod at={[0.79, 0.95, 0.05]} r={0.025} l={0.34} turn={[0, 0, -0.35]}><Fabric c="#26272e" /></Rod><Ball at={[-0.5, 0.08, 0.2]} r={0.08}><Paint c="#a5262a" /></Ball></group>;
    case "mandap": return (
      <group>
        <Box at={[0, 0.1, 0]} size={[2.9, 0.2, 1.7]}><Fabric c="#a51f34" /></Box>
        {[-1.25, 1.25].flatMap((x) => [-0.65, 0.65].map((z) => <group key={`${x}${z}`} position={[x, 0, z]}><Rod at={[0, 1.35, 0]} r={0.07} l={2.3}><Brass /></Rod>{Array.from({ length: 9 }, (_, k) => <Ball key={k} at={[Math.cos(k * 1.5) * 0.09, 0.35 + k * 0.25, Math.sin(k * 1.5) * 0.09]} r={0.085}><Stuff of="cotton" color={k % 2 ? "#e88a2c" : "#f0c23c"} /></Ball>)}</group>))}
        <mesh castShadow position={[0, 2.5, 0]} scale={[1.45, 0.85, 0.85]}><sphereGeometry args={[1, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2]} /><Fabric c={tint ?? "#c4304a"} two /></mesh><Turned at={[0, 3.32, 0]} profile={[[0.05, 0], [0.13, 0.1], [0.04, 0.2], [0, 0.34]]}><Brass /></Turned>
        {Array.from({ length: 15 }, (_, k) => <Ball key={k} at={[-1.25 + k * 0.179, 2.42 - Math.sin((k / 14) * Math.PI * 3) ** 2 * 0.25, 0.72]} r={0.08}><Stuff of="cotton" color={k % 2 ? "#e88a2c" : "#f0c23c"} /></Ball>)}
        <Rod at={[0, 0.3, 0.1]} r={0.24} r2={0.32} l={0.2}><Brass /></Rod><Fire at={[0, 0.38, 0.1]} s={0.75} /><pointLight position={[0, 1.2, 0.9]} color="#ffa04c" intensity={7} distance={5} decay={2} />
      </group>
    );
    case "rocket": return <group><Turned at={[0, 0.45, 0]} profile={[[0, 0], [0.3, 0], [0.42, 0.5], [0.42, 1.3], [0.3, 1.9], [0.12, 2.3], [0, 2.42]]}><Paint c={tint ?? "#e9e6df"} /></Turned><Turned at={[0, 2.34, 0]} profile={[[0.304, 0], [0.12, 0.415], [0, 0.535]]}><Paint c="#d0402f" /></Turned>{[0, 2.094, 4.189].map((a) => <group key={a} rotation={[0, a, 0]}><Box at={[0.5, 0.55, 0]} size={[0.36, 0.9, 0.06]} turn={[0, 0, 0.3]}><Paint c="#d0402f" /></Box></group>)}<group position={[0, 1.65, 0.4]}><Rod r={0.17} l={0.06} turn={FRONT}><Brass /></Rod><mesh position={[0, 0, 0.035]}><circleGeometry args={[0.13, 24]} /><Lit c="#7fd0e8" power={0.8} /></mesh></group><Rod at={[0, 0.35, 0]} r={0.26} r2={0.18} l={0.24}><Iron /></Rod></group>;
    default: return null;
  }
}
