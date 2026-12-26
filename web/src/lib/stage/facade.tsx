"use client";

import React, { useEffect, useMemo } from "react";
import { DoubleSide, ExtrudeGeometry, Path, Shape, Vector2, type WebGLProgramParametersWithUniforms } from "three";
import { Box, Brass, Bulb, Iron, LIVE, Rod, Steel, Stuff, Turned, WARM, type V3 } from "./props";
import { draw, once } from "./textures";

/* The front of the station: a railway building of the 1890s that has stood through every monsoon since. */

const SPRING = 1.55, HALF = 0.62, DOORS = 6, doorAt = (i: number) => -5.5 + i * 2.2;

/** A room seen through a doorway at night: one lamp, its light falling off, and what that room is for. */
const room = (kind: 0 | 1 | 2) => once(() => draw(256, 384, (c) => {
  const box = (x: number, y: number, w: number, h: number, fill: string) => { c.fillStyle = fill; c.fillRect(x, y, w, h); };
  box(0, 0, 256, 384, "#6b4a2c");
  // Side walls, ceiling and floor run back to a smaller far wall.
  const face = (points: number[], fill: string) => { c.fillStyle = fill; c.beginPath(); for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]); c.fill(); };
  face([0, 0, 52, 70, 52, 286, 0, 384], "#4a3220"); face([256, 0, 204, 70, 204, 286, 256, 384], "#402a1b"); face([0, 0, 256, 0, 204, 70, 52, 70], "#2e2016"); face([0, 384, 52, 286, 204, 286, 256, 384], "#3a2a20");
  box(52, 70, 152, 216, "#a8804c"); box(52, 212, 152, 74, "#5f4630");
  if (kind === 0) {
    // Booking office: pigeonholes of tickets over a barred counter.
    for (let i = 0; i < 40; i += 1) box(62 + (i % 8) * 17, 100 + Math.floor(i / 8) * 15, 14, 12, ["#3a2718", "#d8c493", "#7d5a34", "#b8a06c"][(i * 7) % 4]);
    box(44, 206, 168, 12, "#8a6238"); for (let i = 0; i < 11; i += 1) box(52 + i * 15, 150, 2.5, 56, "#2a2018");
  } else if (kind === 1) {
    // Waiting room: a framed photograph, a long bench and someone's bags.
    box(98, 104, 60, 44, "#33241a"); box(103, 109, 50, 34, "#c9b48a"); box(62, 226, 132, 9, "#3b2616"); box(62, 206, 132, 6, "#4a3120"); for (const x of [68, 184]) box(x, 206, 5, 56, "#2c1c10"); box(150, 238, 34, 26, "#6e2c24"); box(72, 244, 22, 20, "#34505a");
  } else {
    // Station master: a cupboard of ledgers, a desk and a telegraph.
    for (let i = 0; i < 22; i += 1) box(60 + (i % 11) * 6.2, 96 + Math.floor(i / 11) * 34, 5, 28, ["#7c2f28", "#2f4a52", "#8a6a34", "#4f3a5a"][(i * 5) % 4]);
    box(138, 104, 54, 74, "#4b3018"); box(143, 110, 44, 62, "#6b4726"); box(66, 222, 118, 10, "#432a17"); box(72, 232, 8, 34, "#34200f"); box(168, 232, 8, 34, "#34200f"); box(96, 206, 24, 16, "#1c1a1c");
  }
  c.strokeStyle = "#1c1410"; c.lineWidth = 2; c.beginPath(); c.moveTo(128, 0); c.lineTo(128, 78); c.stroke(); face([112, 92, 144, 92, 134, 78, 122, 78], "#24382f");
  const dark = c.createRadialGradient(128, 112, 14, 128, 170, 230); dark.addColorStop(0, "rgba(20,10,4,0)"); dark.addColorStop(0.45, "rgba(20,10,4,.34)"); dark.addColorStop(1, "rgba(10,5,3,.93)"); c.fillStyle = dark; c.fillRect(0, 0, 256, 384);
  c.globalCompositeOperation = "lighter";
  const glow = c.createRadialGradient(128, 95, 1, 128, 110, 110); glow.addColorStop(0, "rgba(255,236,190,1)"); glow.addColorStop(0.07, "rgba(255,206,128,.8)"); glow.addColorStop(0.3, "rgba(214,132,56,.3)"); glow.addColorStop(1, "rgba(120,60,20,0)"); c.fillStyle = glow; c.fillRect(0, 0, 256, 384);
  // Out of focus behind old glass: made small and stretched back.
  c.globalCompositeOperation = "source-over"; c.drawImage(c.canvas, 0, 0, 256, 384, 0, 0, 64, 96); c.drawImage(c.canvas, 0, 0, 64, 96, 0, 0, 256, 384);
}));
const ROOMS = [room(0), room(1), room(2)];

/** White on blue enamel, chipped at the screws. All four names are on one sheet, so they are one surface. */
const NAMES: [string, string][] = [["टिकट घर", "BOOKING OFFICE"], ["प्रतीक्षालय", "WAITING ROOM"], ["स्टेशन मास्टर", "STATION MASTER"], ["पार्सल घर", "PARCEL OFFICE"]];
const enamel = once(() => draw(512, 384, (c) => NAMES.forEach(([hi, en], i) => {
  const y = i * 96;
  c.fillStyle = "#173a63"; c.fillRect(0, y, 512, 96); c.strokeStyle = "#e9e6da"; c.lineWidth = 4; c.strokeRect(8, y + 8, 496, 80);
  c.fillStyle = "#f1eee2"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "700 38px 'Noto Sans Devanagari', 'Kohinoor Devanagari', sans-serif"; c.fillText(hi, 256, y + 36); c.font = "600 20px 'Helvetica Neue', Arial, sans-serif"; c.fillText(en, 256, y + 72);
  for (let k = 0; k < 26; k += 1) { const x = ((k * 197 + i * 61) % 512), dy = (k * 53 + i * 17) % 96, r = 1 + (k % 5); c.fillStyle = k % 3 ? "rgba(74,38,22,.75)" : "rgba(20,16,14,.8)"; c.beginPath(); c.ellipse(x, y + (x < 30 || x > 480 ? dy : dy < 48 ? 4 : 92), r * 1.5, r, k, 0, 7); c.fill(); }
})));
/** Paper that has been up a long time: the timetable, a safety notice, a film. */
const papers = once(() => draw(384, 192, (c) => {
  ["#d9cba6", "#cfc3a2", "#b9553a"].forEach((paper, i) => {
    const x = i * 128; c.fillStyle = paper; c.fillRect(x, 0, 128, 192); c.fillStyle = i === 2 ? "#f2e2bb" : "#2c2620"; c.textAlign = "center"; c.font = "700 19px 'Noto Sans Devanagari', 'Kohinoor Devanagari', sans-serif"; c.fillText(["समय सारणी", "सावधान", "प्लेटफ़ॉर्म"][i], x + 64, 26);
    if (i === 0) for (let r = 0; r < 12; r += 1) for (let k = 0; k < 3; k += 1) c.fillRect(x + 12 + k * 38, 42 + r * 12, 18 + ((r * 7 + k * 5) % 12), 3.5);
    else if (i === 1) { c.fillStyle = "#a3261c"; c.beginPath(); c.moveTo(x + 64, 48); c.lineTo(x + 100, 108); c.lineTo(x + 28, 108); c.fill(); c.fillStyle = "#2c2620"; for (let r = 0; r < 5; r += 1) c.fillRect(x + 18, 124 + r * 12, 92 - (r % 3) * 16, 4); }
    else { c.fillStyle = "#e3a93c"; c.beginPath(); c.arc(x + 64, 92, 38, 0, 7); c.fill(); c.fillStyle = "#3a1712"; c.beginPath(); c.arc(x + 64, 84, 16, 0, 7); c.fill(); c.fillRect(x + 40, 100, 48, 40); c.fillStyle = "#f2e2bb"; c.font = "800 26px Georgia, serif"; c.fillText("ZERO", x + 64, 172); }
    const old = c.createLinearGradient(0, 0, 0, 192); old.addColorStop(0, "rgba(70,40,16,.05)"); old.addColorStop(1, "rgba(50,28,12,.5)"); c.fillStyle = old; c.fillRect(x, 0, 128, 192);
  });
}));
/** One picture out of a sheet: `u` and `v` run 0..1 across it. */
function Print({ sheet, u, v, at, size, turn }: { sheet: () => ReturnType<typeof draw>; u: [number, number]; v: [number, number]; at: V3; size: [number, number]; turn?: V3 }) {
  const uv = useMemo(() => new Float32Array([u[0], v[1], u[1], v[1], u[0], v[0], u[1], v[0]]), [u[0], u[1], v[0], v[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return <mesh position={at} rotation={turn}><planeGeometry args={size}><bufferAttribute attach="attributes-uv" args={[uv, 2]} /></planeGeometry><meshStandardMaterial map={sheet()} roughness={0.55} /></mesh>;
}

/**
 * What a hundred monsoons do to a wall, worked out from where each point of it is: damp climbing from the ground, dark runs under the ledges,
 * and broad patches that hide where the painted surface repeats.
 */
const weathered = (shader: WebGLProgramParametersWithUniforms) => {
  shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWall;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWall = (modelMatrix * vec4(position, 1.0)).xyz;");
  shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
    varying vec3 vWall;
    float wh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + 1.0), f.x), f.y); }
    float wf(vec2 p) { return wn(p) * 0.55 + wn(p * 2.7 + 9.0) * 0.3 + wn(p * 6.9 + 4.0) * 0.15; }`)
    .replace("#include <map_fragment>", `#include <map_fragment>
    { vec2 w = vec2(vWall.x + vWall.z, vWall.y); float patchy = wf(w * 0.9), rough = wf(w * 5.0);
      float damp = smoothstep(1.25, 0.3, w.y + (patchy - 0.5) * 1.1 + (rough - 0.5) * 0.35);
      float run = smoothstep(0.5, 0.86, wn(vec2(w.x * 9.0, w.y * 0.35)) * 0.7 + wn(vec2(w.x * 23.0, w.y * 0.6)) * 0.3) * (smoothstep(1.3, 2.62, w.y) * step(w.y, 2.72) + smoothstep(2.85, 3.2, w.y));
      diffuseColor.rgb *= 0.74 + patchy * 0.5;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.46, 0.48, 0.38), damp * 0.8);
      diffuseColor.rgb *= 1.0 - run * 0.5; }`);
};

const Trim = () => <Stuff of="plaster" tile={0.6} color="#cdbb98" />;
const Green = ({ light = false }: { light?: boolean }) => <Stuff of="planks" tile={1.2} color={light ? "#5d7156" : "#3b4a38"} />;

/** One doorway: moulded arch, fanlight, two panelled leaves with glass above, and the room behind. */
function Doorway({ i }: { i: number }) {
  return (
    <group position={[doorAt(i), 0, 0]}>
      <mesh position={[0, 1.12, -0.42]}><planeGeometry args={[1.62, 2.43]} /><meshBasicMaterial map={ROOMS[[2, 0, 1, 2, 1, 0][i]]()} color={i === 4 ? "#7d7269" : "#ffffff"} /></mesh>
      {/* Stone round the opening */}
      <mesh castShadow receiveShadow position={[0, SPRING, 0.335]}><torusGeometry args={[HALF + 0.075, 0.05, 8, 30, Math.PI]} /><Trim /></mesh>
      <mesh castShadow position={[0, SPRING, 0.35]}><torusGeometry args={[HALF + 0.145, 0.022, 6, 30, Math.PI]} /><Trim /></mesh>
      {[-1, 1].map((d) => (
        <React.Fragment key={d}>
          <Box at={[d * (HALF + 0.075), 0.98, 0.335]} size={[0.11, 1.1, 0.07]}><Trim /></Box>
          <Box at={[d * (HALF + 0.085), SPRING - 0.01, 0.35]} size={[0.21, 0.075, 0.12]}><Trim /></Box>
          <Box at={[d * (HALF + 0.085), 0.42, 0.35]} size={[0.18, 0.09, 0.11]}><Trim /></Box>
          {/* A leaf: rails, stiles, two sunk panels and a handle */}
          <Box at={[d * 0.31, 0.38, 0.04]} size={[0.58, 0.72, 0.045]}><Green /></Box>
          {[0.2, 0.52].map((y) => <Box key={y} at={[d * 0.31, y, 0.068]} size={[0.42, 0.24, 0.024]}><Green light /></Box>)}
          <Box at={[d * 0.565, 1.13, 0.045]} size={[0.07, 0.84, 0.05]}><Green /></Box><Box at={[d * 0.045, 1.13, 0.045]} size={[0.07, 0.84, 0.05]}><Green /></Box>
          <Box at={[d * 0.31, 1.14, 0.045]} size={[0.5, 0.03, 0.035]}><Green /></Box><Box at={[d * 0.305, 1.13, 0.045]} size={[0.022, 0.84, 0.03]}><Green /></Box>
          <Rod at={[d * 0.05, 0.86, 0.095]} r={0.011} l={0.16} sides={8}><Brass /></Rod>
        </React.Fragment>
      ))}
      <Box at={[0, 2.29, 0.37]} size={[0.15, 0.25, 0.13]}><Trim /></Box>
      <Box at={[0, SPRING, 0.06]} size={[1.24, 0.065, 0.09]}><Green /></Box>
      <mesh position={[0, SPRING, 0.06]}><torusGeometry args={[HALF - 0.02, 0.025, 6, 28, Math.PI]} /><Green /></mesh>
      <mesh position={[0, SPRING, 0.06]}><torusGeometry args={[0.2, 0.016, 6, 18, Math.PI]} /><Green /></mesh>
      {[0.63, 1.26, 1.88, 2.51].map((a) => <Rod key={a} at={[Math.cos(a) * 0.4, SPRING + Math.sin(a) * 0.4, 0.06]} r={0.011} l={0.4} turn={[0, 0, a - Math.PI / 2]} sides={6}><Green /></Rod>)}
      <Box at={[0, 0.035, 0.2]} size={[1.24, 0.05, 0.36]}><Stuff of="platform" tile={0.6} color="#a89f94" /></Box>
    </group>
  );
}

/** A pier between two doors, with a gas bracket turned electric on every other one. */
function Pier({ x, lamp }: { x: number; lamp: boolean }) {
  return (
    <group position={[x, 0, 0]}>
      <Box at={[0, 1.5, 0.38]} size={[0.27, 2.3, 0.12]}><Trim /></Box>
      <Box at={[0, 0.26, 0.4]} size={[0.37, 0.5, 0.18]}><Stuff of="plaster" tile={0.6} color="#6b3a30" /></Box>
      <Box at={[0, 0.54, 0.4]} size={[0.33, 0.06, 0.16]}><Trim /></Box>
      <Box at={[0, 2.57, 0.4]} size={[0.33, 0.07, 0.17]}><Trim /></Box><Box at={[0, 2.63, 0.41]} size={[0.39, 0.05, 0.21]}><Trim /></Box>
      {lamp && (
        <group position={[0, 2.3, 0.44]}>
          <Rod at={[0, 0, 0.01]} r={0.05} l={0.02} turn={[Math.PI / 2, 0, 0]}><Iron /></Rod>
          <mesh position={[0, 0, 0.13]} rotation={[0, Math.PI / 2, 0]}><torusGeometry args={[0.12, 0.011, 8, 20, Math.PI]} /><Iron /></mesh>
          <Turned at={[0, -0.1, 0.25]} profile={[[0.14, 0], [0.13, 0.02], [0.07, 0.07], [0.035, 0.09], [0.03, 0.13], [0, 0.135]]}><Stuff of="paint" color="#20352d" side={DoubleSide} /></Turned>
          <Bulb at={[0, -0.09, 0.25]} size={0.032} power={8} />
        </group>
      )}
    </group>
  );
}

const PAIL: [number, number][] = [[0, 0], [0.062, 0], [0.09, 0.15], [0.096, 0.152], [0.09, 0.16], [0.08, 0.135], [0, 0.13]];
/** What every platform in India has: a rack of fire buckets, a weighing machine and a drinking-water tap. */
function Fittings() {
  return (
    <>
      <group position={[5.95, 0, 0.78]}>
        {[-0.5, 0.5].map((x) => <Box key={x} at={[x, 0.5, 0]} size={[0.05, 1, 0.05]}><Stuff of="paint" color="#8f1d18" /></Box>)}
        <Box at={[0, 0.93, 0]} size={[1.1, 0.05, 0.06]}><Stuff of="paint" color="#8f1d18" /></Box>
        {[-0.36, -0.12, 0.12, 0.36].map((x) => <group key={x} position={[x, 0.62, 0.05]}><Turned profile={PAIL}><Stuff of="paint" color="#b02018" /></Turned><mesh position={[0, 0.155, 0]}><torusGeometry args={[0.09, 0.005, 6, 20, Math.PI]} /><Steel /></mesh><Rod at={[0, 0.134, 0]} r={0.078} l={0.008}><Stuff of="soil" color="#c9a878" /></Rod></group>)}
      </group>
      <group position={[-4.4, 0, 0.72]}>
        <Box at={[0, 0.06, 0.06]} size={[0.4, 0.12, 0.44]}><Stuff of="paint" color="#8c2b24" /></Box><Box at={[0, 0.125, 0.09]} size={[0.32, 0.02, 0.32]}><Stuff of="deckplate" tile={2} color="#9a9da0" metalness={0.6} /></Box>
        <Box at={[0, 0.72, -0.1]} size={[0.2, 1.2, 0.14]} r={0.03}><Stuff of="paint" color="#8c2b24" /></Box>
        <Rod at={[0, 1.42, -0.08]} r={0.19} l={0.1} turn={[Math.PI / 2, 0, 0]} sides={32}><Stuff of="paint" color="#8c2b24" /></Rod><Rod at={[0, 1.42, -0.025]} r={0.155} l={0.01} turn={[Math.PI / 2, 0, 0]} sides={32}><Stuff of="paint" color="#efe6cf" /></Rod><Box at={[0.03, 1.46, -0.015]} size={[0.012, 0.13, 0.008]} turn={[0, 0, -0.6]}><Iron /></Box>
      </group>
      <group position={[-6.62, 0, 0.85]}>
        <Box at={[0, 0.36, 0]} size={[0.5, 0.72, 0.34]}><Stuff of="tiles" tile={1} color="#9fb8b4" /></Box><Box at={[0, 0.74, 0.04]} size={[0.58, 0.06, 0.44]}><Trim /></Box>
        <Rod at={[0, 0.9, -0.08]} r={0.016} l={0.3} sides={8}><Steel /></Rod><Rod at={[0, 1.02, 0]} r={0.016} l={0.16} turn={[Math.PI / 2, 0, 0]} sides={8}><Brass /></Rod><Rod at={[0, 0.98, 0.08]} r={0.012} l={0.08} sides={8}><Brass /></Rod>
      </group>
    </>
  );
}

/** The station front with its doors, looking onto the platform. */
export function Arcade() {
  const wall = useMemo(() => {
    const s = new Shape([new Vector2(-6.8, 0), new Vector2(6.8, 0), new Vector2(6.8, 3.25), new Vector2(-6.8, 3.25)]);
    for (let i = 0; i < DOORS; i += 1) {
      const x = doorAt(i), h = new Path();
      h.moveTo(x - HALF, 0.02); h.lineTo(x - HALF, SPRING); h.absarc(x, SPRING, HALF, Math.PI, 0, true); h.lineTo(x + HALF, 0.02);
      s.holes.push(h);
    }
    return new ExtrudeGeometry(s, { depth: 0.32, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 24 });
  }, []);
  useEffect(() => () => wall.dispose(), [wall]);
  return (
    <group position={[0, 0, -3.35]}>
      <mesh castShadow receiveShadow geometry={wall}><Stuff of="plaster" tile={0.32} color="#c9b48c" onBeforeCompile={weathered} customProgramCacheKey={() => "weathered"} /></mesh>
      {Array.from({ length: DOORS }, (_, i) => <Doorway key={i} i={i} />)}
      {[-6.6, -4.4, -2.2, 0, 2.2, 4.4, 6.6].map((x, i) => <Pier key={x} x={x} lamp={i % 2 === 1} />)}
      {/* One sheet of old glass behind every opening */}
      <mesh position={[0, 1.36, 0.03]} userData={LIVE}><planeGeometry args={[13.3, 1.8]} /><meshStandardMaterial transparent opacity={0.16} color="#9fb4b8" roughness={0.07} metalness={0.4} depthWrite={false} /></mesh>
      {Array.from({ length: DOORS }, (_, i) => <Box key={i} at={[doorAt(i), 0.2, -0.005]} size={[1.3, 0.4, 0.02]}><Iron /></Box>)}
      {/* String course, a row of dentils, and the cornice that throws the rain clear */}
      <Box at={[0, 2.74, 0.4]} size={[13.6, 0.09, 0.2]}><Trim /></Box><Box at={[0, 2.68, 0.37]} size={[13.6, 0.05, 0.12]}><Trim /></Box>
      {Array.from({ length: 44 }, (_, i) => <Box key={i} at={[-6.66 + i * 0.31, 3.15, 0.41]} size={[0.13, 0.12, 0.13]}><Trim /></Box>)}
      <Box at={[0, 3.25, 0.32]} size={[13.7, 0.07, 0.48]}><Trim /></Box><Box at={[0, 3.34, 0.3]} size={[13.85, 0.12, 0.62]}><Trim /></Box>
      {/* Rainwater pipes */}
      {[-4.14, 4.66].map((x) => <group key={x} position={[x, 0, 0.42]}><Rod at={[0, 1.6, 0]} r={0.036} l={3.1} sides={14}><Stuff of="iron" tile={1} color="#7d857c" metalness={0.3} /></Rod>{[0.5, 1.45, 2.45].map((y) => <Rod key={y} at={[0, y, 0]} r={0.05} l={0.06} sides={14}><Iron /></Rod>)}<Box at={[0, 3.06, 0]} size={[0.17, 0.17, 0.14]}><Iron /></Box></group>)}
      {NAMES.map((_, k) => <group key={k} position={[doorAt(k + 1), 2.53, 0.37]}><Box size={[1.06, 0.215, 0.03]}><Iron /></Box><Print sheet={enamel} u={[0, 1]} v={[1 - (k + 1) / 4, 1 - k / 4]} at={[0, 0, 0.017]} size={[1.03, 0.19]} /></group>)}
      {([[-2.2, 0], [0, 1], [2.2, 2], [6.6, 0]] as const).map(([x, k]) => <group key={x} position={[x, 1.34, 0.445]}><Box size={[0.235, 0.35, 0.014]}><Stuff of="planks" tile={2} color="#4a3626" /></Box><Print sheet={papers} u={[k / 3, (k + 1) / 3]} v={[0, 1]} at={[0, 0, 0.009]} size={[0.205, 0.31]} /></group>)}
      <Fittings />
      {[-2.7, 2.7].map((x) => <pointLight key={x} position={[x, 2.05, 1]} color={WARM} intensity={4.6} distance={5.2} decay={2} />)}
    </group>
  );
}
