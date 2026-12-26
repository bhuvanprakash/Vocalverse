"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, DoubleSide, type Group, type Mesh, type MeshStandardMaterial, type PointLight } from "three";
import type { Look } from "@/lib/project/looks";
import { BALD, Headgear, headgearScale, HIDES } from "./headgear";
import { vocalEngine } from "@/lib/audio/engine";
import { Box, Brass, Bulb, cottonGeometry, Iron, JOINT, Merged, Rod, Steel, Stuff, Turned, WARM } from "./props";
import { dyed, iris, onAir, surface } from "./textures";
import type { ActorId, ActorState } from "@/lib/types";
import { BODY_COLORS } from "@/lib/project/cast";
import type { Staging } from "./staging";

export type Vec3 = [number, number, number];

export interface VoiceActorProps {
  /** Key into the shared level map. */
  id: string;
  body: ActorId | null;
  /** What someone without a station body is dressed as. */
  dressed?: Look | null;
  position: Vec3;
  /** Where this performer moves to on their reveal cue. */
  to?: Vec3;
  /** Live x while a performer is walking during playback. */
  walk?: () => number | null;
  /** Which way to look now. */
  face?: () => number;
  cue?: keyof Staging;
  stage?: React.RefObject<Staging>;
  color: string;
  hatColor?: string;
  scale?: number;
  micScale?: number;
  bowTie?: boolean;
  selected: boolean;
  muted: boolean;
  /** Their voice is the one being heard. */
  speaking?: boolean;
  soloed?: boolean;
  /** Role or emotion; changes posture. */
  role: string;
  /** Offsets idle motion so a group never moves in unison. */
  phase?: number;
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
  id, body, dressed = null, position, to, walk, face: facing, cue, stage, color, hatColor, scale = 1, micScale = 1, bowTie = false, selected, muted, speaking = false,
  soloed = false, role, phase = 0, onSelect, onDragStart, reducedMotion,
}: VoiceActorProps) {
  const bodyRef = useRef<Group>(null);
  const headRef = useRef<Group>(null);
  const mouthRef = useRef<Group>(null);
  const leftEyeRef = useRef<Group>(null);
  const rightEyeRef = useRef<Group>(null);
  const leftArmRef = useRef<Group>(null);
  const rightArmRef = useRef<Group>(null);
  const leftBrowRef = useRef<Group>(null);
  const rightBrowRef = useRef<Group>(null);
  const haloRef = useRef<Mesh>(null);
  const placed = useRef(false);
  const pose = useRef(rest());
  const as = body ? null : dressed;
  const look = as && HIDES[as] ? face(HIDES[as], as === "ghost" ? "#c9d2d6" : "#231916", "#3c3a40", LOOKS.none.hat) : LOOKS[body ?? "none"];
  const hat = hatColor ?? look.hat;
  /** Everything that changes how the puppet is dressed. */
  const sig = [body, as, color, hat, bowTie, muted].join();
  const wool = useMemo(() => dyed(color), [color]);
  const sheen = useMemo(() => dyed(color).lerp(new Color("#ffffff"), 0.45), [color]);
  const cloth = <Stuff of="cloth" tile={2} color={wool} sheen={0.6} sheenRoughness={0.5} sheenColor={sheen} bump={0.8} />;
  const skin = <Skin color={look.skin} />;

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
    g.rotation.y += (p.turn + (facing?.() ?? 0) - g.rotation.y) * k * (facing ? 0.5 : 1);
    if (headRef.current) {
      headRef.current.rotation.x += (p.headX - headRef.current.rotation.x) * k;
      headRef.current.rotation.y += (p.headY - headRef.current.rotation.y) * k;
    }
    if (mouthRef.current) {
      mouthRef.current.scale.y += ((muted ? 0.12 : 0.16 + level * 1.5) - mouthRef.current.scale.y) * 0.35;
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
      const active = selected || speaking || level > 0.15;
      haloRef.current.visible = active;
      if (active) {
        const s = speaking ? 1.12 + level * 0.3 : selected ? 1.05 + (reducedMotion ? 0 : Math.sin(t * 4) * 0.05) : 0.88 + level * 0.22;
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
        <meshBasicMaterial color={selected && !speaking ? "#FFCA58" : "#54D6A5"} transparent opacity={0.85} />
      </mesh>

      <Merged sig={sig}>
      
      {/* Coat on a stitched body, with legs and polished shoes */}
      <Turned profile={COAT}>{cloth}</Turned>
      {[-0.09, 0.09].map((x) => (
        <group key={x}>
          <Rod at={[x, -0.3, 0]} r={0.05} r2={0.06} l={0.18}><Stuff of="cloth" tile={2} color={look.trousers} sheen={0.6} sheenRoughness={0.5} sheenColor={sheen} bump={0.8} /></Rod>
          <mesh castShadow position={[x, -0.375, 0.035]} scale={[0.062, 0.042, 0.1]}><sphereGeometry args={[1, 20, 14]} /><Stuff of="paint" color="#20140e" /></mesh>
        </group>
      ))}
      {[0.14, 0.04, -0.06].map((y, i) => (
        <mesh key={y} position={[0, y, [0.186, 0.212, 0.231][i]]} rotation={[Math.PI / 2 - 0.2, 0, 0]}><cylinderGeometry args={[0.017, 0.017, 0.012, 14]} /><Brass /></mesh>
      ))}
      {/* Knitted scarf */}
      <mesh castShadow position={[0, 0.262, 0.012]} rotation={[Math.PI / 2 + 0.12, 0, 0]}>
        <torusGeometry args={[0.128, 0.05, 14, 32]} />
        <Stuff of="knit" tile={3} tileY={0.8} color={hat} />
      </mesh>
      {!bowTie && <Box at={[0.075, 0.12, 0.2]} size={[0.075, 0.26, 0.03]} r={0.012} turn={[-0.16, 0, 0.1]}><Stuff of="knit" tile={5} color={hat} /></Box>}
      {bowTie && (
        <group position={[0, 0.24, 0.19]}>
          {[-1, 1].map((d) => <mesh key={d} castShadow position={[d * 0.05, 0, 0]} rotation={[0, 0, (d * Math.PI) / 2]}><coneGeometry args={[0.042, 0.09, 16]} /><Stuff of="cloth" tile={2} color="#A8782A" sheen={1} sheenColor="#ffe0a0" /></mesh>)}
        </group>
      )}

      {[-1, 1].map((d) => (
        <group key={d} ref={d < 0 ? leftArmRef : rightArmRef} userData={JOINT} position={[d * 0.18, 0.18, 0.02]} rotation={[0.2, 0, d * -0.35]}>
          <mesh castShadow position={[d * 0.05, -0.13, 0.02]}><capsuleGeometry args={[0.058, 0.2, 8, 18]} />{cloth}</mesh>
          <mesh castShadow position={[d * 0.05, -0.245, 0.02]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.046, 0.018, 10, 24]} /><Stuff of="knit" tile={2} color={hat} /></mesh>
          <mesh castShadow position={[d * 0.05, -0.3, 0.03]} scale={[0.042, 0.056, 0.034]}><sphereGeometry args={[1, 18, 14]} />{skin}</mesh>
          <mesh castShadow position={[d * 0.02, -0.29, 0.05]} rotation={[0, 0, d * 0.7]}><capsuleGeometry args={[0.012, 0.03, 6, 10]} />{skin}</mesh>
        </group>
      ))}

      <group ref={headRef} userData={JOINT} position={[0, 0.34, 0]}>
        <group position={[0, -0.34, 0]}>
          <Rod at={[0, 0.29, 0]} r={0.07} l={0.1}>{skin}</Rod>
          <mesh castShadow receiveShadow position={[0, 0.5, 0]} scale={[0.2, 0.225, 0.205]}><sphereGeometry args={[1, 40, 32]} />{skin}</mesh>
          <mesh castShadow position={[0, 0.42, 0.03]} scale={[0.158, 0.13, 0.165]}><sphereGeometry args={[1, 32, 24]} />{skin}</mesh>
          {[-1, 1].map((d) => (
            <group key={d}>
              <mesh castShadow position={[d * 0.198, 0.485, -0.005]} rotation={[0, d * 0.35, 0]} scale={[0.02, 0.048, 0.034]}><sphereGeometry args={[1, 16, 12]} />{skin}</mesh>
              {/* Socket, eye and lid */}
              <mesh position={[d * 0.074, 0.527, 0.164]} scale={[0.047, 0.036, 0.028]}><sphereGeometry args={[1, 20, 14]} /><Skin color={look.shade} /></mesh>
              <group userData={JOINT} ref={d < 0 ? leftEyeRef : rightEyeRef} position={[d * 0.074, 0.525, 0.17]}>
                <mesh rotation={[0, d * -0.06, 0]}><sphereGeometry args={[0.034, 24, 18]} /><meshPhysicalMaterial map={iris()} roughness={0.06} clearcoat={1} clearcoatRoughness={0.02} /></mesh>
              </group>
              <mesh position={[d * 0.074, 0.533, 0.168]} rotation={[-0.35, 0, d * -0.08]}><sphereGeometry args={[0.0385, 24, 10, 0, Math.PI * 2, 0, 1.12]} />{skin}</mesh>
              <mesh position={[d * 0.1, 0.43, 0.135]} scale={[0.045, 0.036, 0.03]}><sphereGeometry args={[1, 18, 14]} /><Skin color={look.blush} /></mesh>
            </group>
          ))}
          {body !== "pigeon" && (
            <>
              <mesh castShadow position={[0, 0.475, 0.2]} rotation={[-0.32, 0, 0]} scale={[0.024, 0.052, 0.032]}><sphereGeometry args={[1, 18, 14]} />{skin}</mesh>
              <mesh castShadow position={[0, 0.446, 0.214]} scale={[0.037, 0.024, 0.027]}><sphereGeometry args={[1, 18, 14]} />{skin}</mesh>
            </>
          )}
          <group ref={leftBrowRef} userData={JOINT} position={[-0.074, 0.58, 0.186]}>
            <mesh rotation={[0, -0.3, Math.PI / 2]}><capsuleGeometry args={[body === "pigeon" ? 0.018 : 0.01, 0.062, 6, 12]} /><Stuff of="knit" color={look.hair} /></mesh>
          </group>
          <group ref={rightBrowRef} userData={JOINT} position={[0.074, 0.58, 0.186]}>
            <mesh rotation={[0, 0.3, Math.PI / 2]}><capsuleGeometry args={[body === "pigeon" ? 0.018 : 0.01, 0.062, 6, 12]} /><Stuff of="knit" color={look.hair} /></mesh>
          </group>

          {/* Mouth: lips around a dark opening with a row of teeth */}
          <group position={[0, 0.378, 0.183]} rotation={[0.12, 0, 0]}>
            <group ref={mouthRef} userData={JOINT}>
              <mesh scale={[0.05, 0.052, 0.012]}><sphereGeometry args={[1, 20, 14]} /><meshStandardMaterial color="#1a0605" roughness={0.6} /></mesh>
              <mesh scale={[1, 1.04, 1]}><torusGeometry args={[0.05, 0.009, 10, 28]} /><Skin color={muted ? look.shade : look.lips} /></mesh>
              <mesh position={[0, 0.028, 0.008]} scale={[0.034, 0.012, 0.008]}><sphereGeometry args={[1, 14, 8]} /><meshStandardMaterial color="#e9dfcc" roughness={0.3} /></mesh>
            </group>
          </group>
          {look.moustache && [-1, 1].map((d) => <mesh key={d} castShadow position={[d * 0.036, 0.415, 0.21]} rotation={[0, d * 0.35, d * -0.32 + Math.PI / 2]}><capsuleGeometry args={[0.014, 0.052, 6, 12]} /><Stuff of="knit" tile={1.5} color={look.hair} /></mesh>)}

          {!(as && BALD.has(as)) && <Hair hair={look.hair} />}
          {as ? <group position={[0, 0.71, -0.01]} scale={headgearScale(as)}><Headgear look={as} /></group> : <Hat body={body} wool={wool} hat={hat} />}
          <Costume body={body} />
        </group>
      </group>

      {/* Condenser microphone on a weighted stand */}
      <group position={[0, 0, 0.44]} scale={micScale}>
        <Rod at={[0, 0, 0]} r={0.009} l={0.5} sides={14}><Steel /></Rod>
        <Rod at={[0, 0.28, 0]} r={0.026} r2={0.034} l={0.09}><Iron /></Rod>
        <mesh castShadow position={[0, 0.35, 0]} scale={[1, 1.18, 1]}>
          <sphereGeometry args={[0.052, 28, 20]} />
          <meshPhysicalMaterial normalMap={surface("cloth", 1).normalMap} normalScale={[2.2, 2.2]} color={muted ? "#4d4d52" : "#c9b48a"} metalness={1} roughness={0.38} emissive={WARM} emissiveIntensity={muted ? 0 : 0.05} />
        </mesh>
        <mesh position={[0, 0.345, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.053, 0.006, 8, 32]} /><Steel /></mesh>
        <Turned at={[0, -0.27, 0]} profile={STAND}><Iron /></Turned>
      </group>
      </Merged>
    </group>
  );
}

const Skin = ({ color }: { color: string }) => <Stuff of="skin" color={color} sheen={0.35} sheenRoughness={0.45} sheenColor="#c98a68" clearcoat={0.15} clearcoatRoughness={0.45} />;

const COAT: [number, number][] = [[0, -0.24], [0.2, -0.25], [0.245, -0.262], [0.252, -0.24], [0.243, -0.14], [0.225, -0.02], [0.205, 0.08], [0.19, 0.16], [0.155, 0.235], [0.09, 0.275], [0, 0.285]];
const STAND: [number, number][] = [[0.13, -0.13], [0.135, -0.12], [0.12, -0.1], [0.03, -0.085], [0.016, -0.05], [0, -0.05]];

interface Face { skin: string; shade: string; blush: string; lips: string; hair: string; trousers: string; hat: string; moustache?: boolean }
const face = (skin: string, hair: string, trousers: string, hat: string, moustache = false): Face => {
  const c = new Color(skin);
  const to = (other: string, k: number) => `#${c.clone().lerp(new Color(other), k).getHexString()}`;
  return { skin, shade: to("#2a0f0a", 0.42), blush: to("#b84a36", 0.1), lips: to("#8a2626", 0.5), hair, trousers, hat, moustache };
};
const LOOKS: Record<ActorId | "none", Face> = {
  train: face("#9C6340", "#241a16", "#2f3540", "#23262e", true),
  rain: face("#B87D54", "#1b1513", "#3d5a52", "#2f6a60"),
  bell: face("#A86C49", "#2a1614", "#5a2230", "#8f2230"),
  pigeon: face("#8d8f9c", "#4a4c58", "#4d4f5c", "#6b6f86"),
  steps: face("#8A5535", "#1d1512", "#4a3a2c", "#5d4630"),
  thunder: face("#C08A60", "#2a1c16", "#3a2f55", "#4a3a78"),
  clock: face("#A97650", "#b9b4ac", "#4a4238", "#6b5a40", true),
  wind: face("#B98660", "#3a2a22", "#6c7f88", "#dcd6c8"),
  chai: face("#84502F", "#1a1311", "#cfc6b4", "#c9b48a", true),
  announcer: face("#AD7650", "#17110f", "#33254a", "#B98A3A"),
  none: face("#A56E48", "#231916", "#3c3a40", "#3b4152"),
};

function Hair({ hair }: { hair: string }) {
  return (
    <mesh castShadow position={[0, 0.53, -0.025]} rotation={[-0.42, 0, 0]} scale={[0.212, 0.222, 0.212]}>
      <sphereGeometry args={[1, 36, 20, 0, Math.PI * 2, 0, 1.5]} />
      <Stuff of="knit" tile={7} tileY={1.4} color={hair} />
    </mesh>
  );
}

/** Driver's cap, wool hats, a bun for Meera; Chintu and Tikku balance their props on bare hair. */
function Hat({ body, wool, hat }: { body: ActorId | null; wool: Color; hat: string }) {
  if (body === "chai" || body === "pigeon") return null;
  if (body === "announcer") {
    return <mesh castShadow position={[0, 0.7, -0.13]} scale={[0.09, 0.085, 0.09]}><sphereGeometry args={[1, 24, 18]} /><Stuff of="knit" tile={4} color="#17110f" /></mesh>;
  }
  if (body === "train") {
    return (
      <group position={[0, 0.63, 0]} rotation={[-0.06, 0, 0]}>
        <Turned profile={CAP}><Stuff of="cloth" tile={2} color="#2c303a" /></Turned>
        <mesh castShadow position={[0, 0.012, 0.14]} rotation={[0.22, 0, 0]} scale={[0.17, 0.012, 0.13]}><sphereGeometry args={[1, 28, 14]} /><Stuff of="paint" color="#17171a" clearcoat={0.6} /></mesh>
        <mesh position={[0, 0.05, 0.205]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.022, 0.022, 0.01, 20]} /><Brass /></mesh>
      </group>
    );
  }
  return (
    <group position={[0, 0.6, -0.02]} rotation={[-0.1, 0, 0]}>
      <Turned profile={BEANIE}><Stuff of="knit" tile={4} tileY={1.2} color={hat} /></Turned>
      <mesh castShadow position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.197, 0.026, 12, 40]} /><Stuff of="knit" tile={6} tileY={0.8} color={hat} /></mesh>
      {body !== "bell" && body !== "rain" && body !== "clock" && <mesh castShadow position={[0, 0.2, 0]} scale={0.045}><sphereGeometry args={[1, 18, 14]} /><Stuff of="cotton" color={wool} /></mesh>}
    </group>
  );
}
const BEANIE: [number, number][] = [[0.2, 0], [0.205, 0.05], [0.185, 0.11], [0.13, 0.165], [0.06, 0.19], [0, 0.195]];
const CAP: [number, number][] = [[0.2, 0], [0.202, 0.06], [0.235, 0.1], [0.225, 0.125], [0.12, 0.145], [0, 0.15]];

/** The one object each performer refuses to work without. */
function Costume({ body }: { body: ActorId | null }) {
  switch (body) {
    case "train":
      return (
        <group position={[0, 0.5, 0]}>
          <mesh castShadow><torusGeometry args={[0.268, 0.014, 10, 36, Math.PI]} /><Steel /></mesh>
          {[-1, 1].map((d) => (
            <group key={d} position={[d * 0.235, -0.01, 0]} rotation={[0, 0, Math.PI / 2]}>
              <Rod r={0.074} l={0.05}><Stuff of="paint" color="#C98F1E" /></Rod>
              <mesh castShadow position={[0, d * 0.03, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.056, 0.022, 12, 28]} /><Stuff of="cloth" color="#201c1a" /></mesh>
            </group>
          ))}
        </group>
      );
    case "pigeon":
      return (
        <group>
          <mesh castShadow position={[0, 0.462, 0.245]} rotation={[Math.PI / 2 + 0.14, 0, 0]} scale={[1, 1, 0.7]}><coneGeometry args={[0.036, 0.15, 20]} /><Stuff of="paint" color="#6a5548" clearcoat={0.5} /></mesh>
          <mesh castShadow position={[0, 0.49, 0.205]} scale={[0.036, 0.02, 0.026]}><sphereGeometry args={[1, 16, 12]} /><Stuff of="plaster" color="#e6e0d8" /></mesh>
          {/* Iridescent neck feathers */}
          <mesh castShadow position={[0, 0.3, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.13, 0.052, 14, 36]} /><Stuff of="knit" tile={6} tileY={2} color="#3f6b5e" metalness={0.55} roughness={0.5} iridescence={1} iridescenceIOR={1.9} /></mesh>
          {[-0.05, 0, 0.05].map((x) => <mesh key={x} castShadow position={[x, 0.74 - Math.abs(x) * 0.6, -0.06]} rotation={[-0.5, 0, -x * 6]} scale={[0.014, 0.07, 0.03]}><sphereGeometry args={[1, 14, 10]} /><Stuff of="cotton" color="#70748a" /></mesh>)}
        </group>
      );
    case "rain":
      return <Turned at={[0, 0.76, -0.03]} profile={DROP}><meshPhysicalMaterial color="#9fd4cf" transparent opacity={0.62} roughness={0.04} clearcoat={1} /></Turned>;
    case "bell":
      return <group position={[0.06, 0.76, -0.04]} rotation={[0, 0, -0.35]}>{[0, 1, 2].map((i) => <mesh key={i} castShadow position={[(i - 1) * 0.03, 0.12 - Math.abs(i - 1) * 0.02, 0]} rotation={[0, 0, (1 - i) * 0.24]} scale={[0.026, 0.15, 0.012]}><sphereGeometry args={[1, 16, 14]} /><Stuff of="cotton" color="#A3202A" side={DoubleSide} /></mesh>)}</group>;
    case "clock":
      return (
        <group position={[0, 0.88, 0.02]}>
          <Rod r={0.1} l={0.055} turn={[Math.PI / 2, 0, 0]} sides={36}><Brass /></Rod>
          <mesh position={[0, 0, 0.029]}><circleGeometry args={[0.084, 32]} /><meshStandardMaterial color="#e8dcc0" roughness={0.5} /></mesh>
          <Box at={[0, 0.026, 0.034]} size={[0.008, 0.056, 0.004]}><Iron /></Box>
          <Box at={[0.02, 0, 0.034]} size={[0.04, 0.008, 0.004]}><Iron /></Box>
          <mesh position={[0, 0.115, 0]}><torusGeometry args={[0.024, 0.007, 8, 20]} /><Brass /></mesh>
        </group>
      );
    case "chai":
      return <group position={[0, 0.735, -0.01]}>{[0, 0.045, 0.09].map((y) => <Turned key={y} at={[0, y, 0]} scale={1.7} profile={CUP}><Stuff of="plaster" color="#A4553A" side={DoubleSide} /></Turned>)}</group>;
    case "announcer":
      return (
        <group position={[0, 0.527, 0.2]}>
          {[-0.074, 0.074].map((x) => <mesh key={x} castShadow position={[x, 0, 0]}><torusGeometry args={[0.049, 0.0055, 10, 36]} /><Brass /></mesh>)}
          {[-0.074, 0.074].map((x) => <mesh key={`g${x}`} position={[x, 0, 0]}><circleGeometry args={[0.047, 28]} /><meshPhysicalMaterial transparent opacity={0.1} roughness={0.02} clearcoat={1} /></mesh>)}
          <Rod r={0.0045} l={0.05} turn={[0, 0, Math.PI / 2]} sides={8}><Brass /></Rod>
        </group>
      );
    case "wind":
      return <Box at={[-0.16, 0.2, -0.16]} size={[0.13, 0.55, 0.014]} r={0.006} turn={[0.35, 0.3, 0.7]}><Stuff of="cloth" color="#d8d2c4" side={DoubleSide} /></Box>;
    default:
      return null;
  }
}
const DROP: [number, number][] = [[0, 0], [0.05, 0.012], [0.07, 0.055], [0.055, 0.1], [0.02, 0.17], [0, 0.2]];
const CUP: [number, number][] = [[0, 0], [0.026, 0], [0.033, 0.04], [0.042, 0.06], [0.036, 0.06], [0.028, 0.012], [0, 0.01]];

interface Spot {
  position: Vec3;
  to?: Vec3;
  cue?: keyof Staging;
  scale: number;
  mic?: number;
}

/** Marks on the stage floor, before and after the reveal. */
const MARKS: Record<Exclude<ActorId, "rain">, Spot> = {
  train: { position: [-2.7, 0.44, -1.2], to: [-3.35, 1, 2.62], cue: "train", scale: 0.98, mic: 0.82 },
  steps: { position: [0.1, 0.42, -2.35], scale: 0.84 },
  clock: { position: [-2.05, 0.42, -2.3], scale: 0.8 },
  bell: { position: [-1.0, 0.42, -1.4], scale: 0.86 },
  chai: { position: [-1.25, 0.42, -0.5], to: [-1.35, 0.42, 0.75], cue: "open", scale: 0.86 },
  announcer: { position: [2.55, 0.62, -1.75], scale: 0.92, mic: 1.1 },
  pigeon: { position: [1.0, 0.48, -1.1], to: [0.75, 0.42, 1.7], cue: "pigeon", scale: 0.95, mic: 1.12 },
  thunder: { position: [3.6, 0.42, -0.95], scale: 0.78, mic: 1.95 },
  wind: { position: [4.95, 0.42, -2.2], scale: 0.84 },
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
  const select = onSelect as (id: string) => void;

  return (
    <group>
      <group ref={groupRef}>
      {actors.map((a) => {
        const common = {
          id: a.id, body: a.id, color: BODY_COLORS[a.id], selected: selectedActor === a.id, muted: a.mute, soloed: a.solo, role: a.role,
          onSelect: select, stage, reducedMotion,
        };
        if (a.id === "rain") {
          return [-0.75, 0, 0.75].map((dx, i) => (
            <VoiceActor
              key={`rain-${i}`} {...common} scale={0.62} micScale={0.7} phase={i * 1.7}
              position={[CLOUD[0] + dx * 0.35, CLOUD[1] + 0.1, CLOUD[2] - 0.2]} to={[CLOUD[0] + dx, CLOUD[1] - 0.28 - (i % 2) * 0.12, CLOUD[2] + 0.25]} cue="cloud"
            />
          ));
        }
        const m = MARKS[a.id];
        const lead = a.id === "pigeon" && a.role === "leading actor";
        return (
          <VoiceActor
            key={a.id} {...common} position={m.position} to={m.to} cue={m.cue} micScale={m.mic}
            scale={lead ? 1.2 : m.scale} bowTie={lead || a.id === "announcer"} phase={m.position[0]}
          />
        );
      })}
      <Booth stage={stage} onSelect={() => onSelect("announcer")} />
      {[-0.75, 0, 0.75].map((dx) => (
        <mesh key={dx} position={[CLOUD[0] + dx, CLOUD[1] + 1.05, CLOUD[2]]}>
          <cylinderGeometry args={[0.007, 0.007, 1.9, 6]} />
          <meshStandardMaterial color="#8d7a5c" roughness={0.9} />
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
  const tufts = useMemo(() => [cottonGeometry(1), cottonGeometry(4), cottonGeometry(7)], []);
  useEffect(() => () => tufts.forEach((g) => g.dispose()), [tufts]);
  const all = useRef<Group>(null);
  useFrame(() => {
    const v = stage.current.cloud;
    // While it is still only a cloud, the cloud does the talking.
    const said = (vocalEngine.levels.rain ?? 0) * (1 - stage.current.open);
    all.current?.scale.set(1 + said * 0.1, 1 - said * 0.13, 1 + said * 0.1);
    puffs.current.forEach((m, i) => {
      if (!m) return;
      const [x, y, z, r] = PUFFS[i];
      m.position.set(CLOUD[0] + x * (1 + v * 0.75), CLOUD[1] + y + v * 0.42, CLOUD[2] + z - v * 0.45);
      m.scale.setScalar(r * (1 - v * 0.22) * (1 + said * 0.12 * Math.sin(i * 2.1)));
    });
  });
  return (
    <group position={CLOUD}><group ref={all}><group position={[-CLOUD[0], -CLOUD[1], -CLOUD[2]]} onClick={(e) => { e.stopPropagation(); onSelect(); }}>
      {PUFFS.map((_, i) => (
        <mesh key={i} castShadow receiveShadow geometry={tufts[i % 3]} rotation={[i, i * 2, 0]} ref={(el) => { puffs.current[i] = el; }}>
          <Stuff of="cotton" tile={3} color="#b9bfd2" sheen={1} sheenRoughness={0.6} sheenColor="#aebbe0" />
        </mesh>
      ))}
    </group></group></group>
  );
}

/** Meera's announcement booth: dark until her cue, then the lamp and ON AIR sign come up. */
function Booth({ stage, onSelect }: { stage: React.RefObject<Staging>; onSelect: () => void }) {
  const sign = useRef<Mesh>(null);
  const lamp = useRef<PointLight>(null);
  useFrame(() => {
    const v = stage.current.booth;
    if (sign.current) (sign.current.material as MeshStandardMaterial).emissiveIntensity = v * 5;
    if (lamp.current) lamp.current.intensity = v * 7;
  });
  return (
    <group position={[2.55, 0, -1.95]} onClick={(e) => { e.stopPropagation(); onSelect(); }}>
      <Merged>
      <Box at={[0, 1.05, -0.42]} size={[1.5, 2.1, 0.06]}><Stuff of="cloth" tile={2} color="#5a4a78" /></Box>
      {[-0.74, 0.74].map((x) => <Box key={x} at={[x, 1.05, 0]} size={[0.07, 2.1, 0.85]}><Stuff of="planks" tile={0.8} color="#a88058" /></Box>)}
      <Box at={[0, 2.14, 0.02]} size={[1.66, 0.09, 1]}><Stuff of="planks" tile={0.8} color="#c09a6c" /></Box>
      <Box at={[-0.36, 1.96, 0.46]} size={[0.74, 0.24, 0.05]}><Stuff of="paint" color="#26262a" metalness={0.5} /></Box>
      </Merged>
      <mesh ref={sign} position={[-0.36, 1.96, 0.49]}>
        <planeGeometry args={[0.66, 0.17]} />
        <meshStandardMaterial color="#1a0504" emissive="#ff2f20" emissiveMap={onAir()} emissiveIntensity={0} />
      </mesh>
      <Bulb at={[0.5, 1.98, 0.1]} size={0.035} power={2} />
      <pointLight ref={lamp} position={[0, 1.75, 0.35]} color={WARM} intensity={0} distance={3.2} />
    </group>
  );
}
