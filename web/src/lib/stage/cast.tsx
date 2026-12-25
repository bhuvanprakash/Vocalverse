"use client";

import React, { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group, Mesh } from "three";
import { vocalEngine } from "@/lib/audio/engine";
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
  onSelect: (id: ActorId) => void;
  actorsRef: React.MutableRefObject<ActorState[]>;
  captionActorRef: React.MutableRefObject<ActorId | null>;
  reducedMotion: boolean;
}

/**
 * Handcrafted clay voice actor behind the railway prop.
 * Mouth scale, eyebrows, arms, blinking, and bobbing are driven directly
 * inside useFrame via refs — zero React setState.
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
  onSelect,
  actorsRef,
  captionActorRef,
  reducedMotion,
}: VoiceActorProps) {
  const bodyRef = useRef<Group>(null);
  const mouthRef = useRef<Mesh>(null);
  const leftEyeRef = useRef<Mesh>(null);
  const rightEyeRef = useRef<Mesh>(null);
  const leftArmRef = useRef<Mesh>(null);
  const rightArmRef = useRef<Mesh>(null);
  const leftBrowRef = useRef<Mesh>(null);
  const rightBrowRef = useRef<Mesh>(null);
  const haloRef = useRef<Mesh>(null);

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
        <ringGeometry args={[0.42, 0.54, 28]} />
        <meshBasicMaterial color={selected ? "#FFCA58" : "#54D6A5"} transparent opacity={0.85} />
      </mesh>

      {/* Clay body */}
      <mesh castShadow receiveShadow position={[0, 0.02, 0]}>
        <capsuleGeometry args={[0.26, 0.34, 10, 18]} />
        <meshStandardMaterial color={color} roughness={0.62} metalness={0.04} />
      </mesh>

      {/* Little scarf / collar */}
      <mesh position={[0, 0.26, 0.01]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.21, 0.042, 8, 18]} />
        <meshStandardMaterial color={hatColor} roughness={0.78} />
      </mesh>

      {/* Optional golden bow-tie for leading actor flair */}
      {bowTie && (
        <group position={[0, 0.25, 0.22]}>
          <mesh position={[-0.06, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <coneGeometry args={[0.045, 0.1, 8]} />
            <meshStandardMaterial color="#FFCA58" metalness={0.35} roughness={0.4} />
          </mesh>
          <mesh position={[0.06, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <coneGeometry args={[0.045, 0.1, 8]} />
            <meshStandardMaterial color="#FFCA58" metalness={0.35} roughness={0.4} />
          </mesh>
        </group>
      )}

      {/* Expressive clay arms */}
      <mesh ref={leftArmRef} castShadow position={[-0.31, 0.08, 0.05]} rotation={[0.2, 0, 0.35]}>
        <capsuleGeometry args={[0.075, 0.22, 6, 12]} />
        <meshStandardMaterial color={color} roughness={0.64} />
      </mesh>
      <mesh ref={rightArmRef} castShadow position={[0.31, 0.08, 0.05]} rotation={[0.2, 0, -0.35]}>
        <capsuleGeometry args={[0.075, 0.22, 6, 12]} />
        <meshStandardMaterial color={color} roughness={0.64} />
      </mesh>

      {/* Head */}
      <mesh castShadow position={[0, 0.49, 0]}>
        <sphereGeometry args={[0.235, 22, 22]} />
        <meshStandardMaterial color="#FFE2C2" roughness={0.58} />
      </mesh>

      {/* Rosy clay cheeks */}
      <mesh position={[-0.145, 0.44, 0.165]}>
        <sphereGeometry args={[0.036, 10, 10]} />
        <meshStandardMaterial color="#FF9E9E" transparent opacity={0.55} roughness={0.8} />
      </mesh>
      <mesh position={[0.145, 0.44, 0.165]}>
        <sphereGeometry args={[0.036, 10, 10]} />
        <meshStandardMaterial color="#FF9E9E" transparent opacity={0.55} roughness={0.8} />
      </mesh>

      {/* Little cap / beanie */}
      <mesh castShadow position={[0, 0.66, -0.02]} rotation={[0.14, 0, 0]}>
        <cylinderGeometry args={[0.16, 0.245, 0.14, 18]} />
        <meshStandardMaterial color={hatColor} roughness={0.72} />
      </mesh>
      <mesh position={[0, 0.74, -0.03]}>
        <sphereGeometry args={[0.05, 10, 10]} />
        <meshStandardMaterial color={color} roughness={0.75} />
      </mesh>

      {/* Eyebrows */}
      <mesh ref={leftBrowRef} position={[-0.08, 0.58, 0.2]}>
        <boxGeometry args={[0.075, 0.018, 0.02]} />
        <meshStandardMaterial color="#15172B" />
      </mesh>
      <mesh ref={rightBrowRef} position={[0.08, 0.58, 0.2]}>
        <boxGeometry args={[0.075, 0.018, 0.02]} />
        <meshStandardMaterial color="#15172B" />
      </mesh>

      {/* Eyes */}
      <mesh ref={leftEyeRef} position={[-0.08, 0.52, 0.205]}>
        <sphereGeometry args={[0.032, 10, 10]} />
        <meshStandardMaterial color="#15172B" />
      </mesh>
      <mesh ref={rightEyeRef} position={[0.08, 0.52, 0.205]}>
        <sphereGeometry args={[0.032, 10, 10]} />
        <meshStandardMaterial color="#15172B" />
      </mesh>

      {/* Optional round glasses for dramatic announcer */}
      {glasses && (
        <group position={[0, 0.52, 0.215]}>
          <mesh position={[-0.08, 0, 0]}>
            <torusGeometry args={[0.052, 0.009, 6, 16]} />
            <meshStandardMaterial color="#FFCA58" metalness={0.65} roughness={0.28} />
          </mesh>
          <mesh position={[0.08, 0, 0]}>
            <torusGeometry args={[0.052, 0.009, 6, 16]} />
            <meshStandardMaterial color="#FFCA58" metalness={0.65} roughness={0.28} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.06, 0.009, 0.009]} />
            <meshStandardMaterial color="#FFCA58" metalness={0.65} roughness={0.28} />
          </mesh>
        </group>
      )}

      {/* Mouth (animated post-mute in useFrame) */}
      <mesh ref={mouthRef} position={[0, 0.41, 0.218]}>
        <boxGeometry args={[0.115, 0.05, 0.04]} />
        <meshStandardMaterial color={muted ? "#7C7F99" : "#E4414C"} roughness={0.48} />
      </mesh>

      {/* Tiny/huge microphone stand */}
      <group position={[0, 0, 0.44]} scale={micScale}>
        <mesh position={[0, 0.16, 0]}>
          <cylinderGeometry args={[0.015, 0.018, 0.48, 8]} />
          <meshStandardMaterial color="#D5D8E6" metalness={0.72} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.43, 0]}>
          <sphereGeometry args={[0.068, 16, 16]} />
          <meshStandardMaterial
            color={muted ? "#4A4E69" : "#FFCA58"}
            metalness={0.55}
            roughness={0.32}
            emissive={muted ? "#000000" : "#FFCA58"}
            emissiveIntensity={muted ? 0 : 0.18}
          />
        </mesh>
        <mesh position={[0, -0.09, 0]}>
          <cylinderGeometry args={[0.11, 0.135, 0.045, 14]} />
          <meshStandardMaterial color="#2C2F4A" roughness={0.68} />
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

  return (
    <group position={[0, 0, -1.35 - revealOffset * 0.45]}>
      {/* Exhausted train actor behind the engine */}
      <VoiceActor
        id="train"
        position={[-1.95 - spread * 0.25, 0.44, -0.15]}
        color="#E4414C"
        hatColor="#15172B"
        scale={1.08}
        micScale={0.82}
        selected={selectedActor === "train"}
        muted={byId.train?.mute ?? false}
        role={byId.train?.role ?? "exhausted"}
        onSelect={onSelect}
        actorsRef={actorsRef}
        captionActorRef={captionActorRef}
        reducedMotion={reducedMotion}
      />

      {/* Three rain understudies whispering in shifts */}
      {[-0.4, 0.2, 0.8].map((rx, idx) => (
        <VoiceActor
          key={`rain-${idx}`}
          id="rain"
          position={[rx, 0.42, -0.68 - (idx % 2) * 0.35]}
          color="#54D6A5"
          hatColor="#244B5A"
          scale={0.78}
          micScale={0.75}
          selected={selectedActor === "rain"}
          muted={byId.rain?.mute ?? false}
          role={byId.rain?.role ?? "default"}
          onSelect={onSelect}
          actorsRef={actorsRef}
          captionActorRef={captionActorRef}
          reducedMotion={reducedMotion}
        />
      ))}

      {/* Tiny thunder actor hiding behind a huge mic */}
      <VoiceActor
        id="thunder"
        position={[2.5 + spread * 0.25, 0.38, -0.35]}
        color="#9B78FF"
        hatColor="#15172B"
        scale={0.74}
        micScale={1.95}
        selected={selectedActor === "thunder"}
        muted={byId.thunder?.mute ?? false}
        role={byId.thunder?.role ?? "shy"}
        onSelect={onSelect}
        actorsRef={actorsRef}
        captionActorRef={captionActorRef}
        reducedMotion={reducedMotion}
      />

      {/* Pigeon grabbing the spotlight */}
      <VoiceActor
        id="pigeon"
        position={[1.35, 0.48, 0.55 + revealOffset * 0.55]}
        color="#A6B1E1"
        hatColor="#FFCA58"
        bowTie={byId.pigeon?.role === "leading actor"}
        scale={byId.pigeon?.role === "leading actor" ? 1.18 : 0.9}
        micScale={1.12}
        selected={selectedActor === "pigeon"}
        muted={byId.pigeon?.mute ?? false}
        role={byId.pigeon?.role ?? "default"}
        onSelect={onSelect}
        actorsRef={actorsRef}
        captionActorRef={captionActorRef}
        reducedMotion={reducedMotion}
      />

      {/* Backstage ensemble */}
      <VoiceActor
        id="bell"
        position={[-1.0, 0.42, -0.82]}
        color="#FFCA58"
        hatColor="#E4414C"
        scale={0.86}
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
        color="#FF9F68"
        scale={0.84}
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
        color="#FFF1D6"
        hatColor="#9B78FF"
        scale={0.8}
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
        color="#74C7EC"
        scale={0.82}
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
        color="#F29E4C"
        hatColor="#FFF1D6"
        scale={0.86}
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
        color="#9B78FF"
        hatColor="#FFCA58"
        glasses
        bowTie
        scale={0.98}
        micScale={1.18}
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
