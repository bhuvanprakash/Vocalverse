"use client";

import React, { useContext, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { DoubleSide, Shape, ShapeGeometry, type CanvasTexture, type Group } from "three";
import { Voice } from "./living";
import { Ball, Clay, Fabric, Lit, Paint } from "./parts";
import { JOINT, LIVE, Rod, Turned } from "./props";
import { draw, once } from "./textures";

/* Things that belong in the air. They face +z and are centred on where they hang. */

/** Turns with a wingbeat: quick when it speaks, with a short glide now and then. `side` is -1 for the left wing. */
export function Beat({ side, at = [0, 0, 0], speed = 11, wide = 0.85, live, children }: { side: number; at?: [number, number, number]; speed?: number; wide?: number; live?: boolean; children: React.ReactNode }) {
  const g = useRef<Group>(null), { id, loud, still } = useContext(Voice), off = useMemo(() => [...id].reduce((n, c) => n * 1.7 + c.charCodeAt(0), 0) % 6, [id]), beat = useRef(off);
  useFrame(({ clock }, dt) => {
    if (!g.current) return;
    const glide = Math.sin(clock.elapsedTime * 0.9 + off * 2) > 0.72 ? 0.25 : 1;
    beat.current += Math.min(dt, 0.1) * speed * (glide + loud() * 0.8);
    g.current.rotation.z = side * (still ? 0.35 : 0.3 + Math.sin(beat.current) * wide);
  });
  return <group ref={g} position={at} userData={live ? LIVE : JOINT}>{children}</group>;
}

const wing = once(() => {
  const s = new Shape();
  s.moveTo(0, 0.05);
  s.bezierCurveTo(0.12, 0.36, 0.42, 0.56, 0.6, 0.47);
  s.bezierCurveTo(0.7, 0.4, 0.58, 0.16, 0.45, 0.02);
  s.bezierCurveTo(0.56, -0.06, 0.52, -0.27, 0.37, -0.35);
  s.bezierCurveTo(0.29, -0.5, 0.2, -0.4, 0.17, -0.31);
  s.bezierCurveTo(0.08, -0.25, 0.02, -0.1, 0, -0.06);
  const g = new ShapeGeometry(s, 20), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i += 1) { uv.setXY(i, p.getX(i) / 0.7, (p.getY(i) + 0.5) / 1.06); p.setZ(i, Math.sin((p.getX(i) / 0.7) * 2.4) * 0.05); }
  g.computeVertexNormals();
  g.rotateX(-Math.PI / 2);
  return g;
});
const cloths = new Map<string, CanvasTexture>();
/** A wing painted in one colour: lighter at the root, dark veins, a black border with pale spots. */
function wingCloth(hex: string): CanvasTexture {
  let t = cloths.get(hex);
  if (!t) cloths.set(hex, (t = draw(256, 256, (c) => {
    c.fillStyle = "#17120f"; c.fillRect(0, 0, 256, 256);
    // Two panes, each a little inside its own edge.
    for (const [x, y, rx, ry, a] of [[112, 82, 122, 56, -0.62], [92, 176, 88, 47, 0.42]] as const) {
      const g = c.createRadialGradient(8, 128, 6, 60, 128, 190);
      g.addColorStop(0, "#fff3c4"); g.addColorStop(0.24, hex); g.addColorStop(0.75, hex); g.addColorStop(1, "#17120f");
      c.fillStyle = g; c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, 7); c.fill();
    }
    c.strokeStyle = "rgba(20,14,10,.75)"; c.lineWidth = 3.2;
    for (const [x, y] of [[214, 14], [232, 44], [226, 82], [186, 112], [182, 150], [168, 196], [132, 226], [84, 232]]) { c.beginPath(); c.moveTo(2, 128); c.quadraticCurveTo(x * 0.5, (y + 128) / 2 - 8, x, y); c.stroke(); }
    c.fillStyle = "#fff6e2";
    for (const [x, y, r] of [[226, 22, 5], [238, 42, 4], [235, 62, 4], [224, 84, 3.4], [192, 146, 3.6], [188, 166, 4], [176, 188, 4], [156, 206, 3.4], [128, 224, 3.4]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  })));
  return t;
}
const Wing = ({ color }: { color: string }) => <mesh geometry={wing()} castShadow><meshStandardMaterial map={wingCloth(color)} side={DoubleSide} roughness={0.6} emissive="#ffffff" emissiveMap={wingCloth(color)} emissiveIntensity={0.22} /></mesh>;

export function Butterfly({ color }: { color: string }) {
  return (
    <group rotation={[-0.55, 0, 0]}>
      <Ball at={[0, 0, 0.05]} r={[0.036, 0.036, 0.1]}><Clay c="#2a211b" /></Ball>
      <Ball at={[0, -0.012, -0.15]} r={[0.027, 0.027, 0.16]}><Clay c="#3a2c22" /></Ball>
      <Ball at={[0, 0.014, 0.17]} r={0.036}><Clay c="#2a211b" /></Ball>
      {[-1, 1].map((d) => (
        <React.Fragment key={d}>
          <Ball at={[d * 0.026, 0.024, 0.19]} r={0.016}><Paint c="#0c0908" shine={0.7} /></Ball>
          <Rod at={[d * 0.045, 0.075, 0.27]} r={0.0045} l={0.2} turn={[0.95, 0, d * -0.4]} sides={6}><Clay c="#2a211b" /></Rod>
          <Ball at={[d * 0.083, 0.132, 0.35]} r={0.011}><Clay c="#2a211b" /></Ball>
          <Beat side={d} live><group scale={[d, 1, 1]}><Wing color={color} /></group></Beat>
        </React.Fragment>
      ))}
    </group>
  );
}

/** For anyone who was never meant to fly. */
export const Wings = () => <group position={[0, 0.72, -0.12]} scale={1.25}>{[-1, 1].map((d) => <Beat key={d} side={d} speed={8} wide={0.6} live><group scale={[d, 1, 1]} rotation={[0.5, 0, 0]}><Wing color="#f4e7c8" /></group></Beat>)}</group>;

export function FlyingBird({ back, neck, beak }: { back: string; neck: string; beak: string }) {
  return (
    <group>
      <Ball at={[0, 0, 0]} r={[0.12, 0.11, 0.24]}><Clay c={back} /></Ball>
      <Ball at={[0, 0.08, 0.23]} r={0.088}><Clay c={neck} /></Ball>
      <mesh castShadow position={[0, 0.07, 0.35]} rotation={[Math.PI / 2, 0, 0]}><coneGeometry args={[0.028, 0.11, 14]} /><Paint c={beak} /></mesh>
      <Ball at={[0, 0.01, -0.3]} r={[0.075, 0.018, 0.17]}><Clay c={neck} /></Ball>
      {[-1, 1].map((d) => (
        <React.Fragment key={d}>
          <Ball at={[d * 0.06, 0.11, 0.29]} r={0.017}><Lit c="#000000" power={0} /></Ball>
          <Beat side={d} at={[d * 0.07, 0.05, 0.02]} speed={9} wide={0.7}><Ball at={[d * 0.2, 0, 0]} r={[0.22, 0.017, 0.12]}><Clay c={back} /></Ball><Ball at={[d * 0.4, 0, -0.05]} r={[0.17, 0.013, 0.075]}><Clay c={neck} /></Ball></Beat>
        </React.Fragment>
      ))}
    </group>
  );
}

const SKIN: [number, number][] = [[0.02, -0.02], [0.05, 0], [0.12, 0.1], [0.24, 0.26], [0.315, 0.44], [0.32, 0.58], [0.26, 0.73], [0.15, 0.82], [0, 0.85]];
export function Balloon({ color }: { color: string }) {
  const g = useRef<Group>(null), { loud } = useContext(Voice);
  useFrame(() => { if (g.current) g.current.scale.setScalar(1 + loud() * 0.13); });
  return (
    <group>
      <group ref={g} userData={JOINT} position={[0, 0.5, 0]}>
        <Turned profile={SKIN}><meshPhysicalMaterial color={color} roughness={0.16} clearcoat={1} clearcoatRoughness={0.05} sheen={0.4} emissive={color} emissiveIntensity={0.1} /></Turned>
        <mesh position={[0, -0.03, 0]}><coneGeometry args={[0.04, 0.05, 14]} /><Clay c={color} /></mesh>
      </group>
      <Rod at={[0, 0.02, 0]} r={0.006} l={0.95} sides={6}><Clay c="#efe6d2" /></Rod>
    </group>
  );
}

const diamond = once(() => new ShapeGeometry(new Shape().moveTo(0, 0.5).lineTo(0.42, 0.05).lineTo(0, -0.5).lineTo(-0.42, 0.05).closePath()));
export function Kite({ color }: { color: string }) {
  const tail = useRef<Group>(null), { still, loud } = useContext(Voice);
  useFrame(({ clock }) => tail.current?.children.forEach((c, i) => { const t = still ? 0 : clock.elapsedTime * (3 + loud() * 6); c.position.set(Math.sin(t - i * 0.6) * 0.045 * i, -0.55 - i * 0.13, 0); c.rotation.z = Math.sin(t - i * 0.6) * 0.7; }));
  return (
    <group rotation={[-0.25, 0, 0.18]}>
      <>
        <mesh geometry={diamond()} castShadow><Fabric c={color} two /></mesh>
        <mesh geometry={diamond()} position={[0, 0.02, 0.004]} scale={[0.52, 0.52, 1]}><Fabric c="#f6e7c4" two /></mesh>
        <Rod at={[0, 0, 0.012]} r={0.008} l={1}><Clay c="#6b472c" /></Rod>
        <Rod at={[0, 0.05, 0.012]} r={0.008} l={0.84} turn={[0, 0, Math.PI / 2]}><Clay c="#6b472c" /></Rod>
      </>
      <group ref={tail} userData={LIVE}>{Array.from({ length: 6 }, (_, i) => <mesh key={i} geometry={diamond()} scale={[0.17, 0.1, 1]}><meshStandardMaterial color={i % 2 ? "#f6e7c4" : color} side={DoubleSide} roughness={0.9} /></mesh>)}</group>
    </group>
  );
}
