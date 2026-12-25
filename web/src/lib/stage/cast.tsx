"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, type CanvasTexture, type Group, type Mesh } from "three";
import { vocalEngine } from "@/lib/audio/engine";
import { createClayBumpTexture } from "./textures";
import type { ActorId, ActorState } from "@/lib/types";

interface VoiceActorProps {
  id: ActorId;
  position: [number, number, number];
  color: string;
  hatColor?: string;
  scale?: number;
  micScale?: number;
  glasses?: boolean;
  bowTie?: boolean;
  selected: boolean;
  muted: boolean;
  role: string;
  clayBump: CanvasTexture;
  onSelect: (id: ActorId) => void;
  actorsRef: React.MutableRefObject<ActorState[]>;
  captionActorRef: React.MutableRefObject<ActorId | null>;
  reducedMotion: boolean;
}

/**
 * Handcrafted sculpted clay voice actor behind the railway prop.
 * Uses meshPhysicalMaterial with subtle sheen and a procedural fingerprint
 * micro-bump map for a tactile stop-motion Plasticine look.
 */
export function VoiceActor({
  id,
  position,
  color,
  hatColor = "#15172B",
  scale = 1,
  micScale = 1,
  glasses = false,
  bowTie = false,
  selected,
  muted,
  role,
  clayBump,
  onSelect,
  actorsRef,
  captionActorRef,
  reducedMotion,
}: VoiceActorProps) {
  const bodyRef = useRef<Group>(null);
  const mouthRef = useRef<Mesh>(null);
  const leftEyeRef = useRef<Group>(null);
  const rightEyeRef = useRef<Group>(null);
  const leftArmRef = useRef<Mesh>(null);
  const rightArmRef = useRef<Mesh>(null);
  const leftBrowRef = useRef<Mesh>(null);
  const rightBrowRef = useRef<Mesh>(null);
  const haloRef = useRef<Mesh>(null);
  const sheenColor = useMemo(() => new Color(color).lerp(new Color("#FFF1D6"), 0.35), [color]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const level = vocalEngine.levels[id] ?? 0;
    const isMuted = muted;

    if (mouthRef.current) {
      const targetY = isMuted ? 0.16 : 0.28 + level * 1.45;
      const targetX = isMuted ? 0.85 : 0.92 + level * 0.28;
      mouthRef.current.scale.y += (targetY - mouthRef.current.scale.y) * 0.28;
      mouthRef.current.scale.x += (targetX - mouthRef.current.scale.x) * 0.28;
    }

    if (bodyRef.current) {
      const bounce = reducedMotion || isMuted ? 0 : Math.sin(t * 5.0 + position[0] * 1.3) * 0.025 + level * 0.13;
      bodyRef.current.position.y = position[1] + bounce;
      const lean =
        role === "exhausted" || role === "strike"
          ? 0.22
          : role === "shy" || role === "stage fright"
          ? -0.14
          : 0;
      bodyRef.current.rotation.z += (lean - bodyRef.current.rotation.z) * 0.1;
    }

    if (leftArmRef.current && rightArmRef.current && !reducedMotion) {
      const gesture = isMuted ? 0 : level * 0.55 + Math.sin(t * 3.1 + position[0]) * 0.06;
      leftArmRef.current.rotation.z = 0.35 + gesture * 0.5;
      rightArmRef.current.rotation.z = -0.35 - gesture * 0.65;
    }

    if (leftBrowRef.current && rightBrowRef.current) {
      const tilt =
        role === "shy" || role === "stage fright"
          ? 0.32
          : role === "leading actor" || role === "cheerful"
          ? -0.22
          : role === "exhausted" || role === "strike"
          ? 0.18
          : 0;
      leftBrowRef.current.rotation.z = tilt;
      rightBrowRef.current.rotation.z = -tilt;
      leftBrowRef.current.position.y = 0.58 + (level > 0.2 ? 0.015 : 0);
      rightBrowRef.current.position.y = 0.58 + (level > 0.2 ? 0.015 : 0);
    }

    if (leftEyeRef.current && rightEyeRef.current) {
      const blink = Math.sin(t * 1.65 + position[2] * 3.1) > 0.972 ? 0.14 : isMuted ? 0.45 : 1;
      leftEyeRef.current.scale.y = blink;
      rightEyeRef.current.scale.y = blink;
    }

    if (haloRef.current) {
      const active = selected || level > 0.15;
      haloRef.current.visible = active;
      if (active) {
        const s = selected ? 1.05 + Math.sin(t * 4) * 0.05 : 0.88 + level * 0.22;
        haloRef.current.scale.set(s, s, 1);
      }
    }

    void actorsRef.current;
    void captionActorRef.current;
  });

  return (
    <group
      ref={bodyRef}
      position={position}
      scale={scale}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(id);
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
        <boxGeometry args={[0.075, 0.018, 0.02]} />
        <meshStandardMaterial color="#15172B" roughness={0.75} />
      </mesh>
      <mesh ref={rightBrowRef} position={[0.08, 0.58, 0.2]}>
        <boxGeometry args={[0.075, 0.018, 0.02]} />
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

export function CastEnsemble({
  actors,
  selectedActor,
  onSelect,
  actorsRef,
  captionActorRef,
  revealOffset,
  reducedMotion,
}: {
  actors: ActorState[];
  selectedActor: ActorId | null;
  onSelect: (id: ActorId) => void;
  actorsRef: React.MutableRefObject<ActorState[]>;
  captionActorRef: React.MutableRefObject<ActorId | null>;
  revealOffset: number;
  reducedMotion: boolean;
}) {
  const byId = Object.fromEntries(actors.map((a) => [a.id, a])) as Record<ActorId, ActorState>;
  const spread = revealOffset * 1.1;
  const clayBump = useMemo(() => createClayBumpTexture(), []);

  useEffect(() => {
    return () => {
      clayBump.dispose();
    };
  }, [clayBump]);

  return (
    <group position={[0, 0, -1.35 - revealOffset * 0.45]}>
      <VoiceActor
        id="train"
        position={[-1.95 - spread * 0.25, 0.44, -0.15]}
        color="#D93D48"
        hatColor="#15172B"
        scale={1.08}
        micScale={0.82}
        clayBump={clayBump}
        selected={selectedActor === "train"}
        muted={byId.train?.mute ?? false}
        role={byId.train?.role ?? "exhausted"}
        onSelect={onSelect}
        actorsRef={actorsRef}
        captionActorRef={captionActorRef}
        reducedMotion={reducedMotion}
      />
      {[-0.4, 0.2, 0.8].map((rx, idx) => (
        <VoiceActor
          key={`rain-${idx}`}
          id="rain"
          position={[rx, 0.42, -0.68 - (idx % 2) * 0.35]}
          color="#4CC99B"
          hatColor="#244B5A"
          scale={0.78}
          micScale={0.75}
          clayBump={clayBump}
          selected={selectedActor === "rain"}
          muted={byId.rain?.mute ?? false}
          role={byId.rain?.role ?? "default"}
          onSelect={onSelect}
          actorsRef={actorsRef}
          captionActorRef={captionActorRef}
          reducedMotion={reducedMotion}
        />
      ))}
      <VoiceActor
        id="thunder"
        position={[2.5 + spread * 0.25, 0.38, -0.35]}
        color="#906DF2"
        hatColor="#15172B"
        scale={0.74}
        micScale={1.95}
        clayBump={clayBump}
        selected={selectedActor === "thunder"}
        muted={byId.thunder?.mute ?? false}
        role={byId.thunder?.role ?? "shy"}
        onSelect={onSelect}
        actorsRef={actorsRef}
        captionActorRef={captionActorRef}
        reducedMotion={reducedMotion}
      />
      <VoiceActor
        id="pigeon"
        position={[1.35, 0.48, 0.55 + revealOffset * 0.55]}
        color="#9AA6DB"
        hatColor="#E8BE54"
        bowTie={byId.pigeon?.role === "leading actor"}
        scale={byId.pigeon?.role === "leading actor" ? 1.18 : 0.9}
        micScale={1.12}
        clayBump={clayBump}
        selected={selectedActor === "pigeon"}
        muted={byId.pigeon?.mute ?? false}
        role={byId.pigeon?.role ?? "default"}
        onSelect={onSelect}
        actorsRef={actorsRef}
        captionActorRef={captionActorRef}
        reducedMotion={reducedMotion}
      />
      <VoiceActor
        id="bell"
        position={[-1.0, 0.42, -0.82]}
        color="#F2BC4B"
        hatColor="#D93D48"
        scale={0.86}
        clayBump={clayBump}
        selected={selectedActor === "bell"}
        muted={byId.bell?.mute ?? false}
        role={byId.bell?.role ?? "opera diva"}
        onSelect={onSelect}
        actorsRef={actorsRef}
        captionActorRef={captionActorRef}
        reducedMotion={reducedMotion}
      />
      <VoiceActor
        id="steps"
        position={[-3.25 - spread * 0.22, 0.42, 0.12]}
        color="#F2945E"
        scale={0.84}
        clayBump={clayBump}
        selected={selectedActor === "steps"}
        muted={byId.steps?.mute ?? false}
        role={byId.steps?.role ?? "default"}
        onSelect={onSelect}
        actorsRef={actorsRef}
        captionActorRef={captionActorRef}
        reducedMotion={reducedMotion}
      />
      <VoiceActor
        id="clock"
        position={[-2.6, 0.42, -1.05]}
        color="#F5E5C9"
        hatColor="#906DF2"
        scale={0.8}
        clayBump={clayBump}
        selected={selectedActor === "clock"}
        muted={byId.clock?.mute ?? false}
        role={byId.clock?.role ?? "default"}
        onSelect={onSelect}
        actorsRef={actorsRef}
        captionActorRef={captionActorRef}
        reducedMotion={reducedMotion}
      />
      <VoiceActor
        id="wind"
        position={[1.7, 0.42, -1.02]}
        color="#6BBBE0"
        scale={0.82}
        clayBump={clayBump}
        selected={selectedActor === "wind"}
        muted={byId.wind?.mute ?? false}
        role={byId.wind?.role ?? "default"}
        onSelect={onSelect}
        actorsRef={actorsRef}
        captionActorRef={captionActorRef}
        reducedMotion={reducedMotion}
      />
      <VoiceActor
        id="chai"
        position={[-1.4, 0.42, 0.7 + revealOffset * 0.3]}
        color="#E69245"
        hatColor="#F5E5C9"
        scale={0.86}
        clayBump={clayBump}
        selected={selectedActor === "chai"}
        muted={byId.chai?.mute ?? false}
        role={byId.chai?.role ?? "default"}
        onSelect={onSelect}
        actorsRef={actorsRef}
        captionActorRef={captionActorRef}
        reducedMotion={reducedMotion}
      />
      <VoiceActor
        id="announcer"
        position={[0.2, 0.48, 0.32]}
        color="#906DF2"
        hatColor="#E8BE54"
        glasses
        bowTie
        scale={0.98}
        micScale={1.18}
        clayBump={clayBump}
        selected={selectedActor === "announcer"}
        muted={byId.announcer?.mute ?? false}
        role={byId.announcer?.role ?? "default"}
        onSelect={onSelect}
        actorsRef={actorsRef}
        captionActorRef={captionActorRef}
        reducedMotion={reducedMotion}
      />
    </group>
  );
}
