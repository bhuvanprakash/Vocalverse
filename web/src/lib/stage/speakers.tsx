"use client";

import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { AdditiveBlending, DoubleSide, type Group, type Mesh, type MeshBasicMaterial, type PlaneGeometry } from "three";
import { vocalEngine } from "@/lib/audio/engine";
import type { ActorId } from "@/lib/types";
import { Ball, Fabric, Lit, Paint } from "./parts";
import { Box, JOINT, LIVE, Rod, Stuff, Turned, type V3 } from "./props";
import { draw, once } from "./textures";

/*
 * Before the reveal nobody is seen. The things themselves speak: the train through its smokebox door, the kettle through
 * its lid, the pigeon, the loudspeaker, the rain cloud and a newspaper in the wind.
 */

/** Where the camera stands for whoever is speaking, and what it looks at. */
export const SHOTS: Partial<Record<ActorId | "door", { at: V3; from: V3 }>> = {
  door: { at: [-1.9, 1.25, 0], from: [-1.3, 2.3, 10.4] },
  announcer: { at: [0.2, 1.7, 1.3], from: [-0.55, 1.5, 4.1] },
  chai: { at: [-1.02, 1.32, 0.4], from: [-0.66, 1.82, 2.45] },
  pigeon: { at: [3.36, 0.98, 1.3], from: [2.72, 1.12, 2.62] },
  train: { at: [-1.75, 1.0, 2.6], from: [1.15, 1.45, 5.1] },
  rain: { at: [0.45, 2.7, -1.2], from: [3, 3.45, 3.9] },
  wind: { at: [0.1, 1.5, 2.4], from: [-0.3, 2.1, 7.4] },
};
const level = (id: string) => Math.min(1, vocalEngine.levels[id] ?? 0);

type Props = { still: boolean; closed: () => boolean; onSelect: (id: ActorId) => void };
const pick = (onSelect: Props["onSelect"], id: ActorId) => (e: { stopPropagation(): void }) => { e.stopPropagation(); onSelect(id); };

const FLARE: [number, number][] = [[0.03, 0], [0.036, 0.09], [0.055, 0.18], [0.095, 0.27], [0.16, 0.335], [0.2, 0.355], [0.206, 0.362]];
/** Meera's loudspeakers: two tin horns on a post. The sound can be seen leaving them. */
export function Loudspeaker({ who = "announcer", at = [0.08, 0.28, 1.3], still, open, onSelect }: Omit<Props, "closed"> & { who?: string; at?: V3; open: () => number }) {
  const post = useRef<Group>(null);
  const horns = useRef<Group>(null), rings = useRef<(Mesh | null)[]>([]);
  const lamp = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    const v = level(who), t = clock.getElapsedTime();
    // Steps back beside the signal in the reveal, so nobody stands behind it.
    post.current?.position.set(at[0] + open() * 1.75, at[1], at[2] - open() * 1.95);
    horns.current?.scale.setScalar(1 + v * 0.05);
    if (horns.current && !still) horns.current.rotation.z = Math.sin(t * 47) * v * 0.012;
    if (lamp.current) lamp.current.scale.setScalar(v > 0.02 ? 1.25 : 0.8);
    rings.current.forEach((r, i) => {
      if (!r) return;
      const c = (t * 1.3 + i / 3) % 1;
      r.scale.setScalar(0.2 + c * 0.55);
      r.position.z = 0.38 + c * 0.75;
      (r.material as MeshBasicMaterial).opacity = still ? 0 : v * (1 - c) * 0.32;
    });
  });
  return (
    <group ref={post} userData={JOINT} position={at} onClick={pick(onSelect, "announcer")}>
      <Rod at={[0, 0.76, 0]} r={0.03} r2={0.024} l={1.52} sides={14}><Paint c="#33463c" /></Rod>
      <Rod at={[0, 0.02, 0]} r={0.08} l={0.04}><Paint c="#33463c" /></Rod>
      <Box at={[0, 1.2, 0.035]} size={[0.13, 0.17, 0.05]} r={0.01}><Paint c="#22282a" /></Box>
      <mesh ref={lamp} userData={LIVE} position={[0, 1.25, 0.064]}><sphereGeometry args={[0.011, 12, 10]} /><Lit c="#ff3a22" power={6} /></mesh>
      <group ref={horns} userData={JOINT} position={[0, 1.46, 0]}>
        {[-1, 1].map((d) => (
          <group key={d} rotation={[0, d * 0.55 - 0.1, 0]}>
            <Turned at={[0, 0, 0.05]} turn={[Math.PI / 2, 0, 0]} profile={FLARE}><Stuff of="paint" tile={1.1} color="#b9b6a8" metalness={0.45} side={DoubleSide} /></Turned>
            <mesh position={[0, 0, 0.412]}><torusGeometry args={[0.205, 0.009, 10, 48]} /><Paint c="#8f8c80" shine={0.6} /></mesh>
            <Rod at={[0, 0, 0.03]} r={0.062} l={0.1} turn={[Math.PI / 2, 0, 0]}><Paint c="#2c3330" shine={0.6} /></Rod>
            <Turned at={[0, 0, 0.14]} turn={[Math.PI / 2, 0, 0]} profile={[[0, 0], [0.045, 0.03], [0.05, 0.11], [0.03, 0.15], [0, 0.16]]}><Paint c="#8f8c80" /></Turned>
          </group>
        ))}
        <group rotation={[0, -0.22, 0]}>
          {[0, 1, 2].map((i) => <mesh key={i} ref={(el) => { rings.current[i] = el; }}><torusGeometry args={[1, 0.012, 6, 64]} /><meshBasicMaterial color="#ffd9a0" transparent opacity={0} blending={AdditiveBlending} depthWrite={false} /></mesh>)}
        </group>
      </group>
    </group>
  );
}

const feather = (color: string, metalness = 0) => <Stuff of="wall" tile={1.4} color={color} bump={0.35} roughness={0.72} metalness={metalness} />;
/** Pintu, as passengers know him. He looks about in little jerks and talks with his whole neck. */
export function Bird({ who = "pigeon", at = [3.36, 0.795, 1.29], size = 1, coat, still, closed, onSelect }: Props & { who?: string; at?: V3; size?: number; /** A crow or a parrot instead of a pigeon. */ coat?: { back: string; neck: string; beak: string; comb?: boolean } }) {
  const all = useRef<Group>(null), head = useRef<Group>(null), jaw = useRef<Group>(null), wings = useRef<(Group | null)[]>([]);
  useFrame(({ clock }) => {
    const v = level(who), t = clock.getElapsedTime();
    if (!all.current || !head.current || !jaw.current) return;
    all.current.visible = closed();
    const n = Math.floor(t * 0.9), glance = still ? 0 : (((n * 7) % 5) - 2) * 0.2;
    head.current.rotation.y += ((v > 0.03 ? 0 : glance) - head.current.rotation.y) * 0.3;
    head.current.position.z = 0.09 + (still ? 0 : Math.sin(t * 9) * v * 0.035);
    head.current.rotation.x = -v * 0.22;
    jaw.current.rotation.x = v * 0.75;
    all.current.position.y = at[1] + (still ? 0 : Math.abs(Math.sin(t * 8)) * v * 0.035);
    wings.current.forEach((w, i) => { if (w) w.rotation.z = (i ? 1 : -1) * (still ? 0 : v * 0.35 * (0.6 + 0.4 * Math.sin(t * 21))); });
  });
  return (
    <group ref={all} userData={JOINT} position={at} scale={size} rotation={[0, -0.75, 0]} onClick={pick(onSelect, "pigeon")}>
      <group position={[0, 0.17, -0.02]} rotation={[-0.32, 0, 0]}>
        <Ball at={[0, 0, 0]} r={[0.088, 0.092, 0.15]}>{feather(coat?.back ?? "#8d98a8")}</Ball>
        <Ball at={[0, 0.015, 0.075]} r={[0.074, 0.082, 0.085]}>{feather(coat?.neck ?? "#6f7f96")}</Ball>
        <Box at={[0, -0.005, -0.185]} size={[0.085, 0.018, 0.16]} r={0.008}>{feather(coat?.back ?? "#76818f")}</Box>
        <Box at={[0, -0.004, -0.25]} size={[0.087, 0.021, 0.03]} r={0.008}>{feather("#2d333c")}</Box>
        {/* A rooster's tail: long sickle feathers falling over backwards */}
        {coat?.comb && [-2, -1, 0, 1, 2].map((k) => <mesh key={k} castShadow position={[k * 0.012, 0.02, -0.2]} rotation={[0, Math.PI / 2 + k * 0.16, 0]}><torusGeometry args={[0.1 + (k % 2) * 0.015, 0.012, 8, 18, 2.4]} />{feather(k % 2 ? "#1f4a3c" : "#23262e")}</mesh>)}
        {[-1, 1].map((d, i) => (
          <group key={d} userData={JOINT} ref={(el) => { wings.current[i] = el; }} position={[d * 0.06, 0.05, 0]}>
            <Ball at={[d * 0.022, -0.035, -0.03]} r={[0.022, 0.066, 0.135]}>{feather(coat?.back ?? "#a4aebb")}</Ball>
            {[0, 1].map((k) => <Box key={k} at={[d * 0.036, -0.045, -0.05 - k * 0.045]} size={[0.018, 0.085, 0.017]} r={0.006} turn={[0.35, 0, 0]}>{feather("#2d333c")}</Box>)}
          </group>
        ))}
      </group>
      <group ref={head} userData={JOINT} position={[0, 0.24, 0.09]}>
        <Ball at={[0, -0.012, -0.002]} r={[0.052, 0.082, 0.056]}><Stuff of="wall" tile={1.4} color={coat?.neck ?? "#357a68"} bump={0.35} roughness={0.36} metalness={0.6} /></Ball>
        <Ball at={[0, 0.082, 0.018]} r={[0.041, 0.041, 0.048]}>{feather(coat?.neck ?? "#6c7789")}</Ball>
        {[-1, 1].map((d) => (
          <group key={d} position={[d * 0.036, 0.09, 0.034]}>
            <Ball at={[0, 0, 0]} r={0.0105}><Lit c="#ff7a22" power={0.7} /></Ball>
            <Ball at={[d * 0.006, 0, 0.004]} r={0.0062}><meshPhysicalMaterial color="#050505" roughness={0.08} clearcoat={1} /></Ball>
          </group>
        ))}
        {coat?.comb && <>{[-0.018, 0.008, 0.034].map((z, i) => <Ball key={z} at={[0, 0.132 - i * 0.004, z]} r={[0.008, 0.026, 0.017]}><Paint c="#c3261f" /></Ball>)}<Ball at={[0, 0.045, 0.066]} r={[0.01, 0.024, 0.012]}><Paint c="#c3261f" /></Ball></>}
        <Ball at={[0, 0.088, 0.064]} r={[0.013, 0.009, 0.011]}><Fabric c="#e8e2d8" /></Ball>
        <Rod at={[0, 0.079, 0.082]} r={0.0105} r2={0.002} l={0.045} turn={[Math.PI / 2 + 0.12, 0, 0]} sides={12}><Paint c={coat?.beak ?? "#3a3532"} /></Rod>
        <group ref={jaw} userData={JOINT} position={[0, 0.071, 0.06]}><Rod at={[0, -0.001, 0.018]} r={0.008} r2={0.002} l={0.036} turn={[Math.PI / 2 + 0.1, 0, 0]} sides={12}><Paint c={coat?.beak ?? "#4a413c"} /></Rod></group>
      </group>
      {[-0.032, 0.032].map((x) => (
        <group key={x} position={[x, 0, 0.005]}>
          <Rod at={[0, 0.045, 0]} r={0.007} l={0.09} sides={8}><Paint c="#b2453c" /></Rod>
          {[-0.5, 0, 0.5].map((a) => <Rod key={a} at={[Math.sin(a) * 0.022, 0.004, Math.cos(a) * 0.022]} r={0.0045} l={0.046} turn={[Math.PI / 2, 0, -a]} sides={6}><Paint c="#b2453c" /></Rod>)}
        </group>
      ))}
    </group>
  );
}

const news = once(() => draw(512, 704, (c) => {
  c.fillStyle = "#e4dac2"; c.fillRect(0, 0, 512, 704);
  c.fillStyle = "#1d1914"; c.textAlign = "center"; c.font = "700 54px 'Baloo 2', serif"; c.fillText("प्लेटफ़ॉर्म समाचार", 256, 66);
  c.fillRect(28, 88, 456, 3); c.font = "700 34px Georgia, serif"; c.fillText("TRAIN REFUSES TO", 256, 138); c.fillText("MAKE TRAIN NOISES", 256, 176);
  c.fillStyle = "#8d8472"; c.fillRect(40, 204, 210, 160); c.fillStyle = "#4a4338"; c.beginPath(); c.ellipse(145, 300, 62, 40, 0, 0, 7); c.fill(); c.fillRect(190, 238, 18, 50);
  c.fillStyle = "#5d5546";
  for (let i = 0; i < 74; i += 1) { const col = i < 14 ? 1 : i % 2, y = i < 14 ? 208 + i * 12 : 384 + Math.floor((i - 14) / 2) * 10.4; c.fillRect(col ? 268 : 40, y, 204 - ((i * 37) % 46), 4); }
}));
/** Hawa has no body, so she borrows a newspaper. It lies on the platform until she speaks. */
export function Newspaper({ who = "wind", rest = [0.95, 0.31, 1.62], fly = [-0.85, 1.25, 1.5], still, closed, speaking, onSelect }: Props & { who?: string; /** Where it lies. */ rest?: V3; /** How far it is carried. */ fly?: V3; speaking: () => boolean }) {
  const page = useRef<Mesh>(null), up = useRef(0);
  const map = useMemo(() => news(), []);
  useFrame(({ clock }, dt) => {
    const m = page.current;
    if (!m) return;
    m.visible = closed();
    const v = level(who), t = still ? 0 : clock.getElapsedTime();
    up.current += ((speaking() ? 1 : 0) - up.current) * (1 - Math.exp(-dt * 2.2));
    const f = up.current;
    m.position.set(rest[0] + f * (fly[0] + Math.sin(t * 0.9) * 0.4), rest[1] + f * (fly[1] + Math.sin(t * 1.3) * 0.14), rest[2] + f * (fly[2] + Math.cos(t * 0.7) * 0.2));
    m.rotation.set(-Math.PI / 2 + f * (1.42 + Math.sin(t * 1.7) * 0.22), f * Math.sin(t * 0.9) * 0.5, 0.5 - f * (0.45 + Math.cos(t * 1.1) * 0.2));
    if (f < 0.01) return;
    const p = (m.geometry as PlaneGeometry).attributes.position;
    for (let i = 0; i < p.count; i += 1) p.setZ(i, f * (0.018 + v * 0.07) * Math.sin(p.getX(i) * 9 + p.getY(i) * 6 + t * 7));
    p.needsUpdate = true;
    m.geometry.computeVertexNormals();
  });
  return <mesh ref={page} userData={LIVE} castShadow receiveShadow onClick={pick(onSelect, "wind")}><planeGeometry args={[0.46, 0.63, 12, 16]} /><meshStandardMaterial map={map} roughness={0.92} side={DoubleSide} /></mesh>;
}
