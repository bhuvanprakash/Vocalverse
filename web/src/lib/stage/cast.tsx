"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, type CanvasTexture, type Group, type Mesh, type MeshStandardMaterial, type PointLight } from "three";
import { vocalEngine } from "@/lib/audio/engine";
import { createClayBumpTexture } from "./textures";
import type { ActorId, ActorState } from "@/lib/types";
import { BODY_COLORS } from "@/lib/project/cast";
import type { Staging } from "./staging";

export type Vec3 = [number, number, number];

export interface VoiceActorProps {
  /** Key into the shared level map. */
  id: string;
  body: ActorId | null;
  position: Vec3;
  /** Where this performer moves to on their reveal cue. */
  to?: Vec3;
  /** Live x while a performer is walking during playback. */
  walk?: () => number | null;
  cue?: keyof Staging;
  stage?: React.RefObject<Staging>;
  color: string;
  hatColor?: string;
  scale?: number;
  micScale?: number;
  bowTie?: boolean;
  selected: boolean;
  muted: boolean;
  soloed?: boolean;
  /** Role or emotion; changes posture. */
  role: string;
  /** Offsets idle motion so a group never moves in unison. */
  phase?: number;
  clayBump: CanvasTexture;
  onSelect: (id: string) => void;
  onDragStart?: (id: string) => void;
  reducedMotion: boolean;
}

interface Pose {
  y: number;
  lean: number;
  turn: number;
  headX: number;
  headY: number;
  armL: number;
  armR: number;
  lid: number;
}

const rest = (): Pose => ({ y: 0, lean: 0, turn: 0, headX: 0, headY: 0, armL: 0.35, armR: 0.35, lid: 1 });

/** Every performer idles and speaks in their own way. t = seconds, v = voice level 0..1. */
const HABITS: Record<ActorId, (p: Pose, t: number, v: number, l: Record<string, number>) => void> = {
  // Raghu slumps, shoulders heaving, and pumps his arms like pistons when he has to work.
  train: (p, t, v) => {
    p.lean = 0.1; p.headX = 0.16 + Math.sin(t * 0.9) * 0.05; p.lid = 0.5;
    p.armL = 0.2 + v * (0.6 + Math.sin(t * 12) * 0.5); p.armR = 0.2 + v * (0.6 - Math.sin(t * 12) * 0.5);
    p.y = v * 0.06;
  },
  // Dangling in the cloud, each on their own swing.
  rain: (p, t, v) => { p.lean = Math.sin(t * 1.4) * 0.14; p.headX = v * 0.35; p.armL = 1.2 + v * 0.4; p.armR = 1.2 + v * 0.4; p.y = Math.sin(t * 1.4) * 0.05; },
  // Struts and pecks.
  pigeon: (p, t, v) => {
    p.headX = Math.max(0, Math.sin(t * 5)) * 0.16 - v * 0.25; p.headY = Math.sin(t * 0.8) * 0.5; p.lean = -0.06;
    p.armL = 0.9 + v * 0.9; p.armR = 0.9 + v * 0.9; p.y = Math.abs(Math.sin(t * 2.5)) * 0.03 + v * 0.14;
  },
  // Hides behind the microphone until it is time, then jumps at his own voice.
  thunder: (p, t, v) => { p.y = -0.12 + v * 0.3; p.headX = 0.3 - v * 0.5; p.turn = 0.35 - v * 0.35; p.armL = 0.05 + v * 1.4; p.armR = 0.05 + v * 1.4; },
  // Straight-backed; glares at the pigeon whenever he speaks.
  announcer: (p, t, v, l) => { p.headY = (l.pigeon ?? 0) > 0.15 ? 0.9 : Math.sin(t * 0.4) * 0.12; p.headX = -0.05; p.armR = 0.35 + v * 0.8; },
  // Moves only on the second.
  clock: (p, t) => { const s = Math.floor(t) % 2 ? 1 : -1; p.lean = s * 0.09; p.headX = 0.12; p.lid = 0.35; p.armL = s > 0 ? 0.9 : 0.2; p.armR = s > 0 ? 0.2 : 0.9; },
  // Never stops selling.
  chai: (p, t, v) => { p.lean = -0.12 + Math.sin(t * 1.8) * 0.06; p.armR = 1.6 + Math.sin(t * 6) * 0.35 * (0.3 + v); p.headY = Math.sin(t * 1.1) * 0.45; },
  // Drifts.
  wind: (p, t, v) => { p.lean = Math.sin(t * 0.7) * 0.24; p.y = 0.1 + Math.sin(t * 0.9) * 0.09; p.armL = 1 + Math.sin(t * 0.7) * 0.6 + v * 0.4; p.armR = 1 - Math.sin(t * 0.7) * 0.6 + v * 0.4; },
  // Chin up, arms out for the top note.
  bell: (p, t, v) => { p.headX = -0.16 - v * 0.25; p.armL = 0.4 + v * 1.5; p.armR = 0.4 + v * 1.5; p.lean = Math.sin(t * 3) * 0.04 + Math.sin(t * 9) * v * 0.16; },
  // Always jogging on the spot, checking the time.
  steps: (p, t, v) => { p.y = Math.abs(Math.sin(t * 5)) * 0.07; p.armL = 0.4 + Math.sin(t * 5) * 0.5; p.armR = 0.4 - Math.sin(t * 5) * 0.5; p.headY = Math.sin(t * 0.7) * 0.7; p.lean = v * 0.08; },
};

const LEAN: Record<string, number> = { exhausted: 0.12, strike: 0.12, tired: 0.14, sad: 0.12, shy: -0.14, "stage fright": -0.14, nervous: -0.08, scared: -0.16, angry: -0.05 };
const BROW: Record<string, number> = { shy: 0.32, "stage fright": 0.32, nervous: 0.32, scared: 0.4, sad: 0.3, exhausted: 0.2, tired: 0.22, strike: 0.2, "leading actor": -0.24, proud: -0.24, cheerful: -0.16, angry: -0.45, suspicious: -0.32, dramatic: 0.18 };

/**
 * Handcrafted sculpted clay voice actor. Mouth and gestures follow the performer's real, post-mute audio level.
 */
export function VoiceActor({
  id, body, position, to, walk, cue, stage, color, hatColor = "#15172B", scale = 1, micScale = 1, bowTie = false, selected, muted,
  soloed = false, role, phase = 0, clayBump, onSelect, onDragStart, reducedMotion,
}: VoiceActorProps) {
  const bodyRef = useRef<Group>(null);
  const headRef = useRef<Group>(null);
  const mouthRef = useRef<Mesh>(null);
  const leftEyeRef = useRef<Group>(null);
  const rightEyeRef = useRef<Group>(null);
  const leftArmRef = useRef<Mesh>(null);
  const rightArmRef = useRef<Mesh>(null);
  const leftBrowRef = useRef<Mesh>(null);
  const rightBrowRef = useRef<Mesh>(null);
  const haloRef = useRef<Mesh>(null);
  const placed = useRef(false);
  const pose = useRef(rest());
  const glasses = body === "announcer";
  const sheenColor = useMemo(() => new Color(color).lerp(new Color("#FFF1D6"), 0.35), [color]);

  useFrame(({ clock }, delta) => {
    const g = bodyRef.current;
    if (!g) return;
    const t = clock.getElapsedTime() + phase;
    const levels = vocalEngine.levels;
    const level = muted ? 0 : levels[id] ?? 0;
    const k = 1 - Math.exp(-Math.min(delta, 0.1) * 9);

    const p = Object.assign(pose.current, rest());
    if (!reducedMotion) {
      if (muted) {
        p.headX = 0.42; p.headY = 0.5; p.lid = 0.3; p.armL = 0.1; p.armR = 0.1;
      } else {
        p.y = Math.sin(t * 1.8) * 0.012 + level * 0.05;
        p.armL += level * 0.5;
        p.armR += level * 0.6;
        if (body) HABITS[body](p, t, level, levels);
        p.lean += LEAN[role] ?? 0;
        if (soloed) p.y += Math.abs(Math.sin(t * 4)) * 0.05;
      }
    }

    const move = to && cue && stage ? stage.current[cue] : 0;
    const x = walk?.() ?? position[0] + (to ? (to[0] - position[0]) * move : 0);
    const y = position[1] + (to ? (to[1] - position[1]) * move + Math.sin(move * Math.PI) * 0.25 : 0);
    const z = position[2] + (to ? (to[2] - position[2]) * move : 0);
    // First frame snaps; later moves (dragging, directing) glide.
    const glide = placed.current ? k : 1;
    placed.current = true;
    g.position.x += (x - g.position.x) * glide;
    g.position.z += (z - g.position.z) * glide;
    g.position.y = y + p.y;
    g.rotation.z += (p.lean - g.rotation.z) * k;
    g.rotation.y += (p.turn - g.rotation.y) * k;
    if (headRef.current) {
      headRef.current.rotation.x += (p.headX - headRef.current.rotation.x) * k;
      headRef.current.rotation.y += (p.headY - headRef.current.rotation.y) * k;
    }
    if (mouthRef.current) {
      mouthRef.current.scale.y += ((muted ? 0.16 : 0.28 + level * 1.7) - mouthRef.current.scale.y) * 0.35;
      mouthRef.current.scale.x += ((muted ? 0.85 : 0.92 + level * 0.28) - mouthRef.current.scale.x) * 0.35;
    }
    if (leftArmRef.current && rightArmRef.current) {
      leftArmRef.current.rotation.z += (-p.armL - leftArmRef.current.rotation.z) * k;
      rightArmRef.current.rotation.z += (p.armR - rightArmRef.current.rotation.z) * k;
    }
    if (leftBrowRef.current && rightBrowRef.current) {
      const tilt = BROW[role] ?? 0;
      leftBrowRef.current.rotation.z = tilt;
      rightBrowRef.current.rotation.z = -tilt;
      const lift = 0.58 + level * 0.03 + (body === "pigeon" && !muted ? Math.max(0, Math.sin(t * 2.1)) * 0.02 : 0);
      leftBrowRef.current.position.y = lift;
      rightBrowRef.current.position.y = lift;
    }
    if (leftEyeRef.current && rightEyeRef.current) {
      const blink = !reducedMotion && (t * 0.31 + phase) % 1 < 0.035 ? 0.1 : p.lid;
      leftEyeRef.current.scale.y = blink;
      rightEyeRef.current.scale.y = blink;
    }
    if (haloRef.current) {
      const active = selected || level > 0.15;
      haloRef.current.visible = active;
      if (active) {
        const s = selected ? 1.05 + (reducedMotion ? 0 : Math.sin(t * 4) * 0.05) : 0.88 + level * 0.22;
        haloRef.current.scale.set(s, s, 1);
      }
    }
  });

  return (
    <group
      ref={bodyRef}
      scale={scale}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(id);
      }}
      onPointerDown={(e) => {
        if (!onDragStart) return;
        e.stopPropagation();
        onSelect(id);
        onDragStart(id);
      }}
    >
      {/* Active / selection floor ring */}
      <mesh ref={haloRef} position={[0, -0.34, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={selected}>
        <ringGeometry args={[0.42, 0.54, 32]} />
        <meshBasicMaterial color={selected ? "#FFCA58" : "#54D6A5"} transparent opacity={0.85} />
      </mesh>

      {/* Sculpted clay body with Plasticine sheen + micro-bump */}
      <mesh castShadow receiveShadow position={[0, 0.02, 0]}>
        <capsuleGeometry args={[0.26, 0.34, 14, 24]} />
        <meshPhysicalMaterial
          color={color}
          roughness={0.62}
          metalness={0.02}
          sheen={0.45}
          sheenRoughness={0.65}
          sheenColor={sheenColor}
          bumpMap={clayBump}
          bumpScale={0.014}
        />
      </mesh>

      {/* Knitted scarf / collar */}
      <mesh castShadow position={[0, 0.26, 0.01]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.21, 0.044, 12, 24]} />
        <meshStandardMaterial color={hatColor} roughness={0.88} bumpMap={clayBump} bumpScale={0.02} />
      </mesh>

      {/* Golden bow-tie flair */}
      {bowTie && (
        <group position={[0, 0.25, 0.225]}>
          <mesh position={[-0.06, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <coneGeometry args={[0.045, 0.1, 10]} />
            <meshPhysicalMaterial color="#FFCA58" metalness={0.45} roughness={0.3} clearcoat={0.5} />
          </mesh>
          <mesh position={[0.06, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[0.045, 0.1, 10]} />
            <meshPhysicalMaterial color="#FFCA58" metalness={0.45} roughness={0.3} clearcoat={0.5} />
          </mesh>
        </group>
      )}

      {/* Expressive clay arms */}
      <mesh ref={leftArmRef} castShadow position={[-0.31, 0.08, 0.05]} rotation={[0.2, 0, 0.35]}>
        <capsuleGeometry args={[0.075, 0.22, 8, 16]} />
        <meshPhysicalMaterial color={color} roughness={0.62} sheen={0.38} sheenColor={sheenColor} bumpMap={clayBump} bumpScale={0.012} />
      </mesh>
      <mesh ref={rightArmRef} castShadow position={[0.31, 0.08, 0.05]} rotation={[0.2, 0, -0.35]}>
        <capsuleGeometry args={[0.075, 0.22, 8, 16]} />
        <meshPhysicalMaterial color={color} roughness={0.62} sheen={0.38} sheenColor={sheenColor} bumpMap={clayBump} bumpScale={0.012} />
      </mesh>

      <group ref={headRef} position={[0, 0.34, 0]}>
      <group position={[0, -0.34, 0]}>
      {/* Sculpted clay head */}
      <mesh castShadow receiveShadow position={[0, 0.49, 0]}>
        <sphereGeometry args={[0.235, 28, 28]} />
        <meshPhysicalMaterial
          color="#F5D3B3"
          roughness={0.56}
          sheen={0.28}
          sheenRoughness={0.7}
          sheenColor="#FFE8D6"
          bumpMap={clayBump}
          bumpScale={0.01}
        />
      </mesh>

      {/* Rosy clay cheeks */}
      <mesh position={[-0.145, 0.44, 0.165]}>
        <sphereGeometry args={[0.036, 12, 12]} />
        <meshStandardMaterial color="#F28B8B" transparent opacity={0.52} roughness={0.8} />
      </mesh>
      <mesh position={[0.145, 0.44, 0.165]}>
        <sphereGeometry args={[0.036, 12, 12]} />
        <meshStandardMaterial color="#F28B8B" transparent opacity={0.52} roughness={0.8} />
      </mesh>

      {/* Beanie + bobble */}
      <mesh castShadow position={[0, 0.66, -0.02]} rotation={[0.14, 0, 0]}>
        <cylinderGeometry args={[0.16, 0.245, 0.14, 22]} />
        <meshStandardMaterial color={hatColor} roughness={0.88} bumpMap={clayBump} bumpScale={0.022} />
      </mesh>
      <mesh castShadow position={[0, 0.74, -0.03]}>
        <sphereGeometry args={[0.052, 14, 14]} />
        <meshStandardMaterial color={color} roughness={0.85} bumpMap={clayBump} bumpScale={0.02} />
      </mesh>

      {/* Eyebrows */}
      <mesh ref={leftBrowRef} position={[-0.08, 0.58, 0.2]}>
        <boxGeometry args={body === "pigeon" ? [0.1, 0.038, 0.03] : [0.075, 0.018, 0.02]} />
        <meshStandardMaterial color="#15172B" roughness={0.75} />
      </mesh>
      <mesh ref={rightBrowRef} position={[0.08, 0.58, 0.2]}>
        <boxGeometry args={body === "pigeon" ? [0.1, 0.038, 0.03] : [0.075, 0.018, 0.02]} />
        <meshStandardMaterial color="#15172B" roughness={0.75} />
      </mesh>

      {/* Glossy stop-motion bead eyes with white specular catchlights */}
      <group ref={leftEyeRef} position={[-0.08, 0.52, 0.205]}>
        <mesh>
          <sphereGeometry args={[0.033, 14, 14]} />
          <meshPhysicalMaterial color="#10121E" roughness={0.08} clearcoat={1} clearcoatRoughness={0.05} />
        </mesh>
        <mesh position={[0.012, 0.012, 0.028]}>
          <sphereGeometry args={[0.0085, 8, 8]} />
          <meshBasicMaterial color="#FFFFFF" />
        </mesh>
      </group>
      <group ref={rightEyeRef} position={[0.08, 0.52, 0.205]}>
        <mesh>
          <sphereGeometry args={[0.033, 14, 14]} />
          <meshPhysicalMaterial color="#10121E" roughness={0.08} clearcoat={1} clearcoatRoughness={0.05} />
        </mesh>
        <mesh position={[0.012, 0.012, 0.028]}>
          <sphereGeometry args={[0.0085, 8, 8]} />
          <meshBasicMaterial color="#FFFFFF" />
        </mesh>
      </group>

      {/* Round brass glasses for announcer */}
      {glasses && (
        <group position={[0, 0.52, 0.215]}>
          <mesh position={[-0.08, 0, 0]}>
            <torusGeometry args={[0.052, 0.009, 8, 20]} />
            <meshPhysicalMaterial color="#E6B84C" metalness={0.9} roughness={0.22} />
          </mesh>
          <mesh position={[0.08, 0, 0]}>
            <torusGeometry args={[0.052, 0.009, 8, 20]} />
            <meshPhysicalMaterial color="#E6B84C" metalness={0.9} roughness={0.22} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.06, 0.009, 0.009]} />
            <meshPhysicalMaterial color="#E6B84C" metalness={0.9} roughness={0.22} />
          </mesh>
        </group>
      )}

      {/* Animated mouth */}
      <mesh ref={mouthRef} position={[0, 0.41, 0.218]}>
        <boxGeometry args={[0.115, 0.05, 0.04]} />
        <meshStandardMaterial color={muted ? "#7C7F99" : "#D63A46"} roughness={0.45} />
      </mesh>

      <Costume body={body} />
      </group>
      </group>

      {/* Metallic studio condenser microphone stand */}
      <group position={[0, 0, 0.44]} scale={micScale}>
        <mesh castShadow position={[0, 0.16, 0]}>
          <cylinderGeometry args={[0.015, 0.018, 0.48, 12]} />
          <meshStandardMaterial color="#D5D8E6" metalness={0.92} roughness={0.2} />
        </mesh>
        <mesh castShadow position={[0, 0.43, 0]}>
          <sphereGeometry args={[0.068, 20, 20]} />
          <meshPhysicalMaterial
            color={muted ? "#4A4E69" : "#E8BE54"}
            metalness={0.85}
            roughness={0.22}
            emissive={muted ? "#000000" : "#FFCA58"}
            emissiveIntensity={muted ? 0 : 0.14}
          />
        </mesh>
        <mesh receiveShadow position={[0, -0.09, 0]}>
          <cylinderGeometry args={[0.11, 0.135, 0.045, 20]} />
          <meshStandardMaterial color="#24273D" metalness={0.65} roughness={0.38} />
        </mesh>
      </group>
    </group>
  );
}

/** The one object each performer refuses to work without. */
function Costume({ body }: { body: ActorId | null }) {
  switch (body) {
    case "train":
      return (
        <group position={[0, 0.5, 0]}>
          <mesh rotation={[0, 0, 0]}>
            <torusGeometry args={[0.27, 0.022, 8, 24, Math.PI]} />
            <meshStandardMaterial color="#15172B" roughness={0.4} />
          </mesh>
          {[-0.26, 0.26].map((x) => (
            <mesh key={x} position={[x, -0.01, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.09, 0.09, 0.07, 18]} />
              <meshStandardMaterial color="#FFCA58" roughness={0.45} />
            </mesh>
          ))}
          {[-0.08, 0.08].map((x) => (
            <mesh key={x} position={[x, -0.035, 0.212]} rotation={[0, 0, x > 0 ? 0.2 : -0.2]}>
              <boxGeometry args={[0.07, 0.012, 0.012]} />
              <meshStandardMaterial color="#B98A78" roughness={0.9} />
            </mesh>
          ))}
        </group>
      );
    case "pigeon":
      return (
        <mesh position={[0, 0.46, 0.27]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.045, 0.14, 12]} />
          <meshStandardMaterial color="#F2945E" roughness={0.6} />
        </mesh>
      );
    case "rain":
      return (
        <mesh position={[0, 0.84, -0.03]}>
          <coneGeometry args={[0.07, 0.2, 14]} />
          <meshStandardMaterial color="#9BE8CE" roughness={0.3} />
        </mesh>
      );
    case "bell":
      return (
        <mesh position={[0.1, 0.86, -0.05]} rotation={[0, 0, -0.4]}>
          <coneGeometry args={[0.05, 0.36, 10]} />
          <meshStandardMaterial color="#E4414C" roughness={0.8} />
        </mesh>
      );
    case "clock":
      return (
        <group position={[0, 0.8, 0.02]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.12, 0.12, 0.05, 20]} />
            <meshStandardMaterial color="#FFCA58" metalness={0.5} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.03, 0.03]}>
            <boxGeometry args={[0.014, 0.07, 0.01]} />
            <meshStandardMaterial color="#15172B" />
          </mesh>
        </group>
      );
    case "chai":
      return (
        <mesh position={[0, 0.8, 0]}>
          <cylinderGeometry args={[0.09, 0.06, 0.13, 14]} />
          <meshStandardMaterial color="#B5623A" roughness={0.9} />
        </mesh>
      );
    case "wind":
      return (
        <mesh position={[-0.3, 0.3, -0.1]} rotation={[0.2, 0.3, 1.2]}>
          <boxGeometry args={[0.1, 0.55, 0.02]} />
          <meshStandardMaterial color="#FFF1D6" roughness={0.9} />
        </mesh>
      );
    default:
      return null;
  }
}

interface Spot {
  position: Vec3;
  to?: Vec3;
  cue?: keyof Staging;
  hat?: string;
  scale: number;
  mic?: number;
}

/** Marks on the stage floor, before and after the reveal. */
const MARKS: Record<Exclude<ActorId, "rain">, Spot> = {
  train: { position: [-2.7, 0.44, -1.2], to: [-3.35, 0.36, 1.35], cue: "train", scale: 1.05, mic: 0.82 },
  steps: { position: [-4.3, 0.42, -1.6], scale: 0.84 },
  clock: { position: [-2.05, 0.42, -2.3], scale: 0.8 },
  bell: { position: [-1.0, 0.42, -1.4], hat: "#D93D48", scale: 0.86 },
  chai: { position: [-1.25, 0.42, -0.5], to: [-1.35, 0.42, 0.75], cue: "open", hat: "#F5E5C9", scale: 0.86 },
  announcer: { position: [2.55, 0.62, -1.75], hat: "#E8BE54", scale: 0.92, mic: 1.1 },
  pigeon: { position: [1.0, 0.48, -1.1], to: [0.75, 0.42, 1.7], cue: "pigeon", hat: "#E8BE54", scale: 0.95, mic: 1.12 },
  thunder: { position: [4.35, 0.42, -1.0], scale: 0.78, mic: 1.95 },
  wind: { position: [4.0, 0.42, -2.4], hat: "#FFF1D6", scale: 0.84 },
};
const CLOUD: Vec3 = [0.35, 2.95, -1.35];

export function CastEnsemble({
  actors, selectedActor, onSelect, stage, reducedMotion, groupRef,
}: {
  /** People and props that must stay hidden until the set opens. */
  groupRef: React.RefObject<Group | null>;
  actors: ActorState[];
  selectedActor: ActorId | null;
  onSelect: (id: ActorId) => void;
  stage: React.RefObject<Staging>;
  reducedMotion: boolean;
}) {
  const clayBump = useMemo(() => createClayBumpTexture(), []);
  useEffect(() => () => clayBump.dispose(), [clayBump]);
  const select = onSelect as (id: string) => void;

  return (
    <group>
      <group ref={groupRef}>
      {actors.map((a) => {
        const common = {
          id: a.id, body: a.id, color: BODY_COLORS[a.id], selected: selectedActor === a.id, muted: a.mute, soloed: a.solo, role: a.role,
          clayBump, onSelect: select, stage, reducedMotion,
        };
        if (a.id === "rain") {
          return [-0.75, 0, 0.75].map((dx, i) => (
            <VoiceActor
              key={`rain-${i}`} {...common} hatColor="#244B5A" scale={0.62} micScale={0.7} phase={i * 1.7}
              position={[CLOUD[0] + dx * 0.35, CLOUD[1] + 0.1, CLOUD[2] - 0.2]} to={[CLOUD[0] + dx, CLOUD[1] - 0.28 - (i % 2) * 0.12, CLOUD[2] + 0.25]} cue="cloud"
            />
          ));
        }
        const m = MARKS[a.id];
        const lead = a.id === "pigeon" && a.role === "leading actor";
        return (
          <VoiceActor
            key={a.id} {...common} position={m.position} to={m.to} cue={m.cue} hatColor={m.hat} micScale={m.mic}
            scale={lead ? 1.2 : m.scale} bowTie={lead || a.id === "announcer"} phase={m.position[0]}
          />
        );
      })}
      <Booth stage={stage} onSelect={() => onSelect("announcer")} />
      {[-0.75, 0, 0.75].map((dx) => (
        <mesh key={dx} position={[CLOUD[0] + dx, CLOUD[1] + 1.05, CLOUD[2]]}>
          <cylinderGeometry args={[0.01, 0.01, 1.9, 6]} />
          <meshStandardMaterial color="#FFF1D6" roughness={0.9} />
        </mesh>
      ))}
      </group>
      <Cloud stage={stage} onSelect={() => onSelect("rain")} />
    </group>
  );
}

const PUFFS: [number, number, number, number][] = [
  [-0.95, 0.02, 0.1, 0.42], [-0.45, 0.24, 0.05, 0.5], [0.1, 0.05, 0.3, 0.46], [0.5, 0.26, 0, 0.5], [0.98, 0.02, 0.1, 0.42], [-0.2, -0.12, 0.34, 0.38], [0.55, -0.1, 0.32, 0.36],
];

/** Solid until its cue, then the puffs part and three people are hanging inside it. */
function Cloud({ stage, onSelect }: { stage: React.RefObject<Staging>; onSelect: () => void }) {
  const puffs = useRef<(Mesh | null)[]>([]);
  useFrame(() => {
    const v = stage.current.cloud;
    puffs.current.forEach((m, i) => {
      if (!m) return;
      const [x, y, z, r] = PUFFS[i];
      m.position.set(CLOUD[0] + x * (1 + v * 0.75), CLOUD[1] + y + v * 0.42, CLOUD[2] + z - v * 0.45);
      m.scale.setScalar(r * (1 - v * 0.22));
    });
  });
  return (
    <group onClick={(e) => { e.stopPropagation(); onSelect(); }}>
      {PUFFS.map((_, i) => (
        <mesh key={i} castShadow ref={(el) => { puffs.current[i] = el; }}>
          <sphereGeometry args={[1, 20, 16]} />
          <meshStandardMaterial color="#8F97C9" roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
}

/** Meera's announcement booth: dark until her cue, then the lamp and ON AIR sign come up. */
function Booth({ stage, onSelect }: { stage: React.RefObject<Staging>; onSelect: () => void }) {
  const sign = useRef<Mesh>(null);
  const lamp = useRef<PointLight>(null);
  useFrame(() => {
    const v = stage.current.booth;
    if (sign.current) (sign.current.material as MeshStandardMaterial).emissiveIntensity = v * 2.2;
    if (lamp.current) lamp.current.intensity = v * 7;
  });
  return (
    <group position={[2.55, 0, -1.95]} onClick={(e) => { e.stopPropagation(); onSelect(); }}>
      <mesh receiveShadow castShadow position={[0, 1.05, -0.42]}>
        <boxGeometry args={[1.5, 2.1, 0.08]} />
        <meshStandardMaterial color="#3A2D5C" roughness={0.85} />
      </mesh>
      {[-0.74, 0.74].map((x) => (
        <mesh key={x} castShadow position={[x, 1.05, 0]}>
          <boxGeometry args={[0.07, 2.1, 0.85]} />
          <meshStandardMaterial color="#4A3A73" roughness={0.85} />
        </mesh>
      ))}
      <mesh castShadow position={[0, 2.14, 0.02]}>
        <boxGeometry args={[1.66, 0.1, 1]} />
        <meshStandardMaterial color="#FFCA58" roughness={0.5} />
      </mesh>
      <mesh ref={sign} position={[0, 1.96, 0.5]}>
        <boxGeometry args={[0.62, 0.16, 0.05]} />
        <meshStandardMaterial color="#E4414C" emissive="#E4414C" emissiveIntensity={0} />
      </mesh>
      <pointLight ref={lamp} position={[0, 1.75, 0.35]} color="#FFCA58" intensity={0} distance={3.2} />
    </group>
  );
}
