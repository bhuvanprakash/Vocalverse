"use client";

import React, { useContext } from "react";
import { DoubleSide, ExtrudeGeometry, Path, Shape } from "three";
import { hash } from "./paint";
import { Box, Brass, Iron, Livery, Rod, Steel, Stuff, Turned, Wheel, type V3 } from "./props";
import { draw, once } from "./textures";

/** The side of a coach between waist and eaves, with real openings, so you see in. */
const WINDOWS = Array.from({ length: 8 }, (_, i) => -1.54 + i * 0.44), LONG = 4.5;
const side = once(() => {
  const s = new Shape().moveTo(-LONG / 2, 0).lineTo(LONG / 2, 0).lineTo(LONG / 2, 0.46).lineTo(-LONG / 2, 0.46).closePath();
  const hole = (x: number, y: number, w: number, h: number, r: number) => {
    const p = new Path().moveTo(x - w / 2 + r, y).lineTo(x + w / 2 - r, y).absarc(x + w / 2 - r, y + r, r, -Math.PI / 2, 0, false).lineTo(x + w / 2, y + h - r).absarc(x + w / 2 - r, y + h - r, r, 0, Math.PI / 2, false);
    s.holes.push(p.lineTo(x - w / 2 + r, y + h).absarc(x - w / 2 + r, y + h - r, r, Math.PI / 2, Math.PI, false).lineTo(x - w / 2, y + r).absarc(x - w / 2 + r, y + r, r, Math.PI, Math.PI * 1.5, false) as Path);
  };
  for (const x of WINDOWS) hole(x, 0.07, 0.32, 0.32, 0.035);
  return new ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 4 });
});
/** Destination board, as it hangs above the windows. */
const board = once(() => draw(1024, 96, (c) => {
  c.fillStyle = "#ecdca6"; c.fillRect(0, 0, 1024, 96); c.strokeStyle = "#5a1a18"; c.lineWidth = 6; c.strokeRect(5, 5, 1014, 86);
  c.fillStyle = "#5a1a18"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "800 50px 'Noto Sans Devanagari', 'Kohinoor Devanagari', sans-serif"; c.fillText("प्लेटफ़ॉर्म ज़ीरो  ⇄  मुंबई    PLATFORM ZERO – MUMBAI", 512, 52, 980);
}));

/** A passenger coach: lit compartments behind barred windows, on two bogies. `on` is how bright its lamps are. */
export function Carriage({ n, on }: { n: number; on: number }) {
  const livery = useContext(Livery);
  const paint = <Stuff of="paint" tile={0.8} color={livery} clearcoat={0.55} clearcoatRoughness={0.28} metalness={0.15} />, cream = <Stuff of="paint" tile={0.8} color="#dcc796" clearcoat={0.55} clearcoatRoughness={0.28} metalness={0.15} />;
  const dark = <Stuff of="paint" color="#2a292b" metalness={0.45} />, warm = <Stuff of="planks" tile={1.4} color="#a9794a" emissive="#ff9a45" emissiveIntensity={on * 0.7} />, seat = <Stuff of="cotton" color="#2f5a78" emissive="#2f5a78" emissiveIntensity={on * 0.12} />;
  return (
    <group>
      {/* Inside */}
      <Box at={[0, 0.56, 0]} size={[4.4, 0.05, 0.9]}>{warm}</Box><Box at={[0, 1.49, 0]} size={[4.4, 0.02, 0.9]}>{warm}</Box>
      {[-1.98, -1.1, -0.22, 0.66, 1.54].map((x, i) => (
        <group key={x} position={[x + 0.22, 0, 0]}>
          <Box at={[0, 1, 0]} size={[0.03, 0.86, 0.86]}>{warm}</Box>
          {[-0.14, 0.14].map((d) => <React.Fragment key={d}><Box at={[d, 0.82, 0]} size={[0.24, 0.07, 0.84]}>{seat}</Box><Box at={[d * 0.4, 1.02, 0]} size={[0.05, 0.36, 0.84]}>{seat}</Box></React.Fragment>)}
          {/* People on the way home */}
          {[0, 1].map((k) => hash(i + k * 7, n + 3) > 0.42 && <group key={k} position={[k ? 0.16 : -0.16, 0.88, k ? 0.28 : -0.26]}><mesh><capsuleGeometry args={[0.075, 0.13, 4, 10]} /><Stuff of="cotton" color={["#8c4a3a", "#56733f", "#c9a13f", "#6d5a86"][(i + k + n) % 4]} /></mesh><mesh position={[0, 0.21, 0]}><sphereGeometry args={[0.062, 14, 10]} /><Stuff of="skin" color={["#8d5a3c", "#a9714c", "#6f452e"][(i + k) % 3]} /></mesh><mesh position={[0, 0.232, -0.008]}><sphereGeometry args={[0.063, 14, 8, 0, 6.3, 0, 1.5]} /><Stuff of="knit" color="#1b1613" /></mesh></group>)}
          <mesh position={[0.22, 1.46, 0]}><sphereGeometry args={[0.03, 10, 6]} /><meshStandardMaterial color="#2a1c10" emissive="#ffc98a" emissiveIntensity={0.3 + on * 7} /></mesh>
        </group>
      ))}
      {/* Sides */}
      {[1, -1].map((s) => (
        <group key={s} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
          <Box at={[0, 0.76, 0.475]} size={[LONG, 0.48, 0.035]}>{paint}</Box>
          <mesh castShadow receiveShadow geometry={side()} position={[0, 1, 0.46]}>{cream}</mesh>
          <Box at={[0, 1.52, 0.475]} size={[LONG, 0.12, 0.035]}>{paint}</Box>
          {[1.005, 1.462].map((y) => <Box key={y} at={[0, y, 0.497]} size={[LONG, 0.016, 0.014]}><Brass /></Box>)}
          <Box at={[0, 0.535, 0.494]} size={[LONG, 0.03, 0.014]}><Iron /></Box>
          {WINDOWS.map((x) => [0.1, 0.17, 0.24, 0.31].map((y) => <Rod key={`${x}${y}`} at={[x, 1.03 + y, 0.475]} r={0.0055} l={0.34} turn={[0, 0, Math.PI / 2]} sides={5}><Steel /></Rod>))}
          {WINDOWS.map((x) => <Box key={x} at={[x, 1.058, 0.5]} size={[0.36, 0.016, 0.03]}><Stuff of="planks" color="#5a3a26" /></Box>)}
          {/* Doors with grab rails, and steps below them */}
          {[-1.98, 1.98].map((x) => (
            <group key={x} position={[x, 0, 0.49]}>
              <Box at={[0, 1.02, 0]} size={[0.34, 0.92, 0.03]}>{paint}</Box><Box at={[0, 1.24, 0.018]} size={[0.2, 0.26, 0.008]}><meshStandardMaterial color="#1c1612" emissive="#e08a3c" emissiveIntensity={0.03 + on * 0.42} roughness={0.12} /></Box>{[-0.06, 0, 0.06].map((d) => <Box key={d} at={[0, 1.24 + d, 0.026]} size={[0.2, 0.008, 0.008]}><Steel /></Box>)}{[-0.106, 0.106].map((d) => <Box key={d} at={[d, 1.24, 0.022]} size={[0.014, 0.29, 0.014]}><Brass /></Box>)}{[-0.138, 0.138].map((d) => <Box key={d} at={[0, 1.24 + d, 0.022]} size={[0.226, 0.014, 0.014]}><Brass /></Box>)}
              {[-0.21, 0.21].map((d) => <Rod key={d} at={[d, 1.02, 0.035]} r={0.009} l={0.6} sides={8}><Brass /></Rod>)}
              <Rod at={[0.11, 0.98, 0.03]} r={0.008} l={0.07} turn={[0, 0, Math.PI / 2]} sides={8}><Brass /></Rod>
              {[0.42, 0.29].map((y, i) => <Box key={y} at={[0, y, 0.02 + i * 0.03]} size={[0.32, 0.018, 0.11]}><Stuff of="planks" color="#5a4334" /></Box>)}{[-0.15, 0.15].map((d) => <Box key={d} at={[d, 0.4, 0]} size={[0.014, 0.26, 0.02]}><Iron /></Box>)}
            </group>
          ))}
          <mesh position={[0, 1.522, 0.496]}><planeGeometry args={[1.3, 0.1]} /><meshStandardMaterial map={board()} roughness={0.7} emissive="#ffffff" emissiveMap={board()} emissiveIntensity={on * 0.18} /></mesh>
          {/* What hangs under the floor */}
          <Box at={[0, 0.49, 0.42]} size={[4.36, 0.09, 0.05]}>{dark}</Box><Box at={[0.42, 0.36, 0.33]} size={[0.62, 0.2, 0.22]}>{dark}</Box><Rod at={[-0.42, 0.36, 0.32]} r={0.09} l={0.62} turn={[0, 0, Math.PI / 2]} sides={18}><Iron /></Rod>
          {[-1, 1].map((d) => <Rod key={d} at={[d * 0.72, 0.37, 0.42]} r={0.009} l={0.42} turn={[0, 0, d * 1.05]} sides={6}><Iron /></Rod>)}
        </group>
      ))}
      {/* Roof: a flat arch, with ventilators along it */}
      <mesh castShadow receiveShadow position={[0, 1.555, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.46, 1, 1]}><cylinderGeometry args={[0.53, 0.53, LONG + 0.08, 36, 1, true, 0, Math.PI]} /><Stuff of="iron" tile={3} tileY={1} color="#a9adb0" side={DoubleSide} /></mesh>
      {[1, -1].map((s) => <Box key={s} at={[0, 1.563, s * 0.525]} size={[LONG + 0.08, 0.024, 0.024]}><Iron /></Box>)}
      {[-1.8, -1.08, -0.36, 0.36, 1.08, 1.8].map((x) => <Turned key={x} at={[x, 1.785, 0]} profile={[[0.05, 0], [0.05, 0.05], [0.085, 0.06], [0.07, 0.09], [0, 0.105]]}><Iron /></Turned>)}
      {/* Ends, buffers and the bellows between coaches */}
      {[1, -1].map((s) => (
        <group key={s} position={[s * (LONG / 2), 0, 0]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
          <Box at={[-0.01, 1.04, 0]} size={[0.035, 1.06, 0.95]}>{paint}</Box>
          <mesh position={[0.012, 1.555, 0]} rotation={[0, Math.PI / 2, 0]} scale={[1, 0.46, 1]}><circleGeometry args={[0.52, 28, 0, Math.PI]} />{paint}</mesh>
          {[0, 1, 2, 3].map((i) => <Box key={i} at={[0.035 + i * 0.034, 1.02, 0]} size={[0.03, 0.92 - (i % 2) * 0.05, 0.42 - (i % 2) * 0.05]}><Stuff of="cloth" color="#1d1c20" /></Box>)}
          <Box at={[0, 0.45, 0]} size={[0.06, 0.15, 0.86]}>{dark}</Box>
          {[-0.21, 0.21].map((z) => <React.Fragment key={z}><Rod at={[0.07, 0.47, z]} r={0.022} l={0.12} turn={[0, 0, Math.PI / 2]} sides={12}><Steel /></Rod><Rod at={[0.135, 0.47, z]} r={0.062} l={0.02} turn={[0, 0, Math.PI / 2]} sides={24}><Steel /></Rod></React.Fragment>)}
          <Rod at={[0.09, 0.42, 0]} r={0.018} l={0.2} turn={[0, 0, Math.PI / 2]} sides={8}><Iron /></Rod>
        </group>
      ))}
      {[-1.42, 1.42].map((x) => <Bogie key={x} at={[x, 0.165, 0]}>{dark}</Bogie>)}
    </group>
  );
}

function Bogie({ at, children }: { at: V3; children: React.ReactNode }) {
  return (
    <group position={at}>
      {[1, -1].map((s) => (
        <group key={s} position={[0, 0, s * 0.3]}>
          {[-0.36, 0.36].map((x) => <React.Fragment key={x}><Wheel at={[x, 0.18, 0]} r={0.18} /><Box at={[x, 0.18, s * 0.09]} size={[0.11, 0.1, 0.06]}><Iron /></Box></React.Fragment>)}
          <Box at={[0, 0.24, s * 0.09]} size={[0.98, 0.06, 0.035]}>{children}</Box>
          {/* Leaf springs, the longest at the top */}
          {[0, 1, 2, 3].map((i) => <Box key={i} at={[0, 0.2 - i * 0.017, s * 0.1]} size={[0.42 - i * 0.09, 0.013, 0.04]}><Steel /></Box>)}
        </group>
      ))}
      <Box at={[0, 0.25, 0]} size={[0.3, 0.09, 0.66]}>{children}</Box>
    </group>
  );
}
