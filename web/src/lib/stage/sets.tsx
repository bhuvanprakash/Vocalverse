"use client";

import React, { useMemo, useRef, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import { ContactShadows, OrbitControls } from "@react-three/drei";
import type { Group, Mesh } from "three";
import { THEME_PALETTES } from "./reveal";
import { createPlatformStoneTextures, createVelvetTexture, createWoodTextures } from "./textures";
import type { LightingTheme } from "@/lib/types";

/** Box with a painted-wood finish; the sets are built from these like a real model theatre. */
function Block({ at, size, color, glow = 0, turn = 0 }: { at: [number, number, number]; size: [number, number, number]; color: string; glow?: number; turn?: number }) {
  return (
    <mesh castShadow receiveShadow position={at} rotation={[0, turn, 0]}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.8} emissive={glow ? color : "#000000"} emissiveIntensity={glow} />
    </mesh>
  );
}

function Shell({ lighting, floor, children }: { lighting: LightingTheme; floor: React.ReactNode; children: React.ReactNode }) {
  const p = THEME_PALETTES[lighting];
  const velvet = useMemo(() => createVelvetTexture(), []);
  useEffect(() => () => velvet.dispose(), [velvet]);
  return (
    <>
      <color attach="background" args={[p.bg]} />
      <fog attach="fog" args={[p.fog, 16, 34]} />
      <ambientLight color={p.ambient} intensity={p.ambientIntensity + 0.35} />
      <hemisphereLight args={["#FFF1D6", p.floor, 0.5]} />
      <directionalLight castShadow position={[5, 10, 8]} color={p.key} intensity={p.keyIntensity} shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-6, 5, -5]} color={p.rim} intensity={1.1} />
      <spotLight position={[0, 7, 4]} angle={0.55} penumbra={0.8} color={p.spot} intensity={p.spotIntensity * 1.6} />
      {floor}
      <ContactShadows position={[0, 0.012, 0]} opacity={0.45} scale={13} blur={2.1} far={4} color="#060712" />
      {[-6.2, -5.75, 5.75, 6.2].map((x, i) => (
        <mesh key={x} castShadow position={[x, 2.35, 2.85 + (i % 2) * 0.12]}>
          <cylinderGeometry args={[0.28, 0.34, 4.9, 18]} />
          <meshStandardMaterial map={velvet} color={i % 2 ? "#B02539" : "#9C1E30"} roughness={0.92} />
        </mesh>
      ))}
      <mesh position={[0, 4.82, 2.95]}>
        <boxGeometry args={[13.2, 0.55, 0.45]} />
        <meshStandardMaterial map={velvet} color="#941C2D" roughness={0.9} />
      </mesh>
      <Block at={[0, 0.02, 4.02]} size={[13.6, 0.12, 0.2]} color="#FFCA58" />
      {children}
      <OrbitControls makeDefault enablePan={false} minDistance={6.8} maxDistance={22} minPolarAngle={Math.PI / 6} maxPolarAngle={Math.PI / 2.2} minAzimuthAngle={-Math.PI / 3} maxAzimuthAngle={Math.PI / 3} target={[0, 1.2, 0]} />
    </>
  );
}

function Rain({ density, still }: { density: number; still: boolean }) {
  const drops = useRef<(Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    drops.current.forEach((m, i) => {
      if (!m) return;
      m.visible = i < density * 22;
      m.position.set(-5.4 + ((i * 1.93) % 10.8), 4.4 - (still ? (i * 0.7) % 4.3 : (t * (5 + (i % 5)) + i * 0.43) % 4.4), -2.8 + ((i * 2.17) % 6));
    });
  });
  return (
    <>
      {Array.from({ length: 48 }, (_, i) => (
        <mesh key={i} ref={(el) => { drops.current[i] = el; }}>
          <cylinderGeometry args={[0.008, 0.008, 0.34, 4]} />
          <meshBasicMaterial color="#9BE8CE" transparent opacity={0.5} />
        </mesh>
      ))}
    </>
  );
}

const HOUSES: [number, number, string, string][] = [
  [-4.7, 2.7, "#C4604A", "#FFCA58"], [-2.7, 3.5, "#3F7F78", "#FFF1D6"], [-0.6, 2.4, "#D9A441", "#FFCA58"], [1.4, 3.2, "#6C5AA8", "#FFF1D6"], [3.6, 2.6, "#B5476A", "#FFCA58"], [5.3, 3.4, "#4A6B9B", "#FFCA58"],
];

export function StreetSet({ lighting, rain, still, children }: { lighting: LightingTheme; rain: number; still: boolean; children: React.ReactNode }) {
  const stone = useMemo(() => createPlatformStoneTextures(5, 3), []);
  useEffect(() => () => stone.dispose(), [stone]);
  return (
    <Shell
      lighting={lighting}
      floor={
        <mesh receiveShadow position={[0, -0.35, 0]}>
          <boxGeometry args={[13.6, 0.7, 8.2]} />
          <meshStandardMaterial color="#2B3048" map={stone.map} bumpMap={stone.bumpMap} bumpScale={0.03} roughness={0.35} metalness={0.2} />
        </mesh>
      }
    >
      <Block at={[0, 2.35, -3.9]} size={[13.6, 5.2, 0.2]} color="#1A1E3C" />
      {HOUSES.map(([x, h, wall, lamp], i) => (
        <group key={x}>
          <Block at={[x, h / 2, -3.35]} size={[1.9, h, 0.7]} color={wall} />
          <Block at={[x, h + 0.06, -3.3]} size={[2.05, 0.12, 0.9]} color="#15172B" />
          {[0.75, 1.75].map((y) => y < h - 0.4 && [-0.45, 0.45].map((dx) => (
            <Block key={`${y}${dx}`} at={[x + dx, y + 0.25, -2.98]} size={[0.42, 0.55, 0.04]} color={lamp} glow={(i + dx + y) % 0.5 > 0.2 ? 0.9 : 0.12} />
          )))}
          {i % 2 === 0 && <Block at={[x, 1.15, -2.75]} size={[1.7, 0.08, 0.6]} color="#E4414C" />}
        </group>
      ))}
      <group position={[-5, 0, 0.4]}>
        <Block at={[0, 1.6, 0]} size={[0.09, 3.2, 0.09]} color="#15172B" />
        <Block at={[0.35, 3.15, 0]} size={[0.8, 0.07, 0.07]} color="#15172B" />
        <Block at={[0.7, 3.02, 0]} size={[0.28, 0.16, 0.2]} color="#FFCA58" glow={2} />
        <pointLight position={[0.7, 2.8, 0.2]} color="#FFCA58" intensity={12} distance={8} />
      </group>
      <group position={[4.6, 0, -1.7]} rotation={[0, -0.5, 0]}>
        <Block at={[0, 0.62, 0]} size={[1.5, 0.62, 0.9]} color="#54A06A" />
        <Block at={[-0.1, 1.28, 0]} size={[1.3, 0.1, 0.96]} color="#FFCA58" />
        <Block at={[-0.65, 0.98, 0]} size={[0.08, 0.6, 0.9]} color="#FFCA58" />
        <Block at={[0.55, 0.98, 0]} size={[0.05, 0.6, 0.8]} color="#15172B" />
        {[[-0.5, 0.45], [-0.5, -0.45], [0.62, 0]].map(([x, z]) => (
          <mesh key={`${x}${z}`} position={[x, 0.22, z]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.22, 0.22, 0.1, 18]} />
            <meshStandardMaterial color="#15172B" />
          </mesh>
        ))}
      </group>
      {[[-1.8, 1.9, 0.8], [1.7, 2.4, 0.55], [3.4, 1.4, 0.4]].map(([x, z, r]) => (
        <mesh key={x} position={[x, 0.014, z]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[r, 32]} />
          <meshStandardMaterial color="#3C6E86" roughness={0.05} metalness={0.6} transparent opacity={0.7} />
        </mesh>
      ))}
      <Rain density={rain} still={still} />
      {children}
    </Shell>
  );
}

export function TheatreSet({ lighting, still, children }: { lighting: LightingTheme; still: boolean; children: React.ReactNode }) {
  const wood = useMemo(() => createWoodTextures("#7A4326", 4, 2), []);
  const lamps = useRef<Group>(null);
  useEffect(() => () => wood.dispose(), [wood]);
  useFrame(({ clock }) => {
    if (lamps.current && !still) lamps.current.children.forEach((c, i) => { c.rotation.z = Math.sin(clock.getElapsedTime() * 0.8 + i) * 0.05; });
  });
  return (
    <Shell
      lighting={lighting}
      floor={
        <mesh receiveShadow position={[0, -0.35, 0]}>
          <boxGeometry args={[13.6, 0.7, 8.2]} />
          <meshStandardMaterial map={wood.map} bumpMap={wood.bumpMap} bumpScale={0.03} roughness={0.55} />
        </mesh>
      }
    >
      {/* Painted canvas flats, held up from behind like the real thing */}
      <Block at={[0, 2.35, -3.9]} size={[13.6, 5.2, 0.2]} color="#2A1B33" />
      {[[-3.6, "#C4604A"], [0, "#E0B65A"], [3.6, "#3F7F78"]].map(([x, c]) => (
        <group key={String(x)} position={[Number(x), 0, -3.35]}>
          <Block at={[0, 1.45, 0]} size={[3, 2.9, 0.08]} color={String(c)} />
          <mesh position={[0, 1.55, 0.06]}>
            <circleGeometry args={[0.95, 40, 0, Math.PI]} />
            <meshStandardMaterial color="#15172B" roughness={0.9} />
          </mesh>
          <Block at={[0, 0.78, 0.055]} size={[1.9, 1.56, 0.02]} color="#15172B" />
        </group>
      ))}
      <group ref={lamps}>
        {[-3.8, -1.3, 1.3, 3.8].map((x) => (
          <group key={x} position={[x, 4.7, 0.6]}>
            <Block at={[0, -0.3, 0]} size={[0.03, 0.6, 0.03]} color="#15172B" />
            <mesh position={[0, -0.72, 0]}>
              <coneGeometry args={[0.24, 0.34, 18, 1, true]} />
              <meshStandardMaterial color="#15172B" side={2} />
            </mesh>
            <mesh position={[0, -0.82, 0]}>
              <sphereGeometry args={[0.11, 14, 14]} />
              <meshStandardMaterial color="#FFF1D6" emissive="#FFCA58" emissiveIntensity={2} />
            </mesh>
          </group>
        ))}
      </group>
      {Array.from({ length: 11 }, (_, i) => (
        <mesh key={i} position={[-5 + i, 0.1, 3.8]}>
          <sphereGeometry args={[0.08, 10, 10]} />
          <meshStandardMaterial color="#FFF1D6" emissive="#FFCA58" emissiveIntensity={1.6} />
        </mesh>
      ))}
      {[[-5, "#E4414C", 0.5], [-4.5, "#FFCA58", 0.34], [4.9, "#9B78FF", 0.55]].map(([x, c, h]) => (
        <Block key={String(x)} at={[Number(x), Number(h) / 2, -2.2]} size={[0.6, Number(h), 0.5]} color={String(c)} turn={Number(x)} />
      ))}
      {children}
    </Shell>
  );
}
