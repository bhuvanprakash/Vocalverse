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
 * Mouth scale and subtle bobbing are driven directly inside useFrame via refs,
 * completely bypassing React's render cycle.
 */
export function VoiceActor({
  id,
  position,
  color,
  hatColor = "#15172B",
  scale = 1,
  micScale = 1,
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

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const level = vocalEngine.levels[id] ?? 0;
    const isMuted = muted;

    if (mouthRef.current) {
      const targetY = isMuted ? 0.15 : 0.25 + level * 1.4;
      const targetX = isMuted ? 0.85 : 0.9 + level * 0.25;
      mouthRef.current.scale.y += (targetY - mouthRef.current.scale.y) * 0.28;
      mouthRef.current.scale.x += (targetX - mouthRef.current.scale.x) * 0.28;
    }

    if (bodyRef.current) {
      const bounce = reducedMotion || isMuted ? 0 : Math.sin(t * 5.2 + position[0]) * 0.03 + level * 0.12;
      bodyRef.current.position.y = position[1] + bounce;
      const lean = role === "exhausted" || role === "strike" ? 0.22 : role === "shy" || role === "stage fright" ? -0.14 : 0;
      bodyRef.current.rotation.z += (lean - bodyRef.current.rotation.z) * 0.1;
    }

    if (leftEyeRef.current && rightEyeRef.current) {
      const blink = Math.sin(t * 1.7 + position[2] * 3) > 0.97 ? 0.15 : isMuted ? 0.5 : 1;
      leftEyeRef.current.scale.y = blink;
      rightEyeRef.current.scale.y = blink;
    }

    // Keep ref read alive so lint/ts knows props stay synced outside React state.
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
      {/* Selection halo */}
      {selected && (
        <mesh position={[0, -0.35, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.42, 0.54, 24]} />
          <meshBasicMaterial color="#FFCA58" />
        </mesh>
      )}

      {/* Clay body */}
      <mesh castShadow receiveShadow position={[0, 0.02, 0]}>
        <capsuleGeometry args={[0.26, 0.34, 8, 16]} />
        <meshStandardMaterial color={color} roughness={0.68} metalness={0.05} />
      </mesh>

      {/* Head */}
      <mesh castShadow position={[0, 0.48, 0]}>
        <sphereGeometry args={[0.23, 20, 20]} />
        <meshStandardMaterial color="#FFE2C2" roughness={0.62} />
      </mesh>

      {/* Little cap / beanie */}
      <mesh castShadow position={[0, 0.65, -0.02]} rotation={[0.12, 0, 0]}>
        <cylinderGeometry args={[0.16, 0.24, 0.14, 16]} />
        <meshStandardMaterial color={hatColor} roughness={0.75} />
      </mesh>

      {/* Eyes */}
      <mesh ref={leftEyeRef} position={[-0.08, 0.52, 0.2]}>
        <sphereGeometry args={[0.032, 10, 10]} />
        <meshStandardMaterial color="#15172B" />
      </mesh>
      <mesh ref={rightEyeRef} position={[0.08, 0.52, 0.2]}>
        <sphereGeometry args={[0.032, 10, 10]} />
        <meshStandardMaterial color="#15172B" />
      </mesh>

      {/* Mouth (animated post-mute in useFrame) */}
      <mesh ref={mouthRef} position={[0, 0.41, 0.215]}>
        <boxGeometry args={[0.11, 0.05, 0.04]} />
        <meshStandardMaterial color={muted ? "#7C7F99" : "#E4414C"} roughness={0.5} />
      </mesh>

      {/* Tiny/huge microphone stand */}
      <group position={[0, 0, 0.42]} scale={micScale}>
        <mesh position={[0, 0.16, 0]}>
          <cylinderGeometry args={[0.015, 0.018, 0.46, 8]} />
          <meshStandardMaterial color="#C8CBD9" metalness={0.65} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.42, 0]}>
          <sphereGeometry args={[0.065, 14, 14]} />
          <meshStandardMaterial color={muted ? "#4A4E69" : "#FFCA58"} metalness={0.5} roughness={0.35} />
        </mesh>
        <mesh position={[0, -0.08, 0]}>
          <cylinderGeometry args={[0.11, 0.13, 0.04, 14]} />
          <meshStandardMaterial color="#2C2F4A" roughness={0.7} />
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
  const spread = revealOffset * 1.15;

  return (
    <group position={[0, 0, -1.6 - revealOffset * 0.55]}>
      {/* Exhausted train actor behind the engine */}
      <VoiceActor
        id="train"
        position={[-1.9 - spread * 0.25, 0.45, -0.2]}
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
      {[-0.35, 0.2, 0.75].map((rx, idx) => (
        <VoiceActor
          key={`rain-${idx}`}
          id="rain"
          position={[rx, 0.42, -0.65 - (idx % 2) * 0.35]}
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
        position={[2.55 + spread * 0.3, 0.38, -0.35]}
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
        position={[1.3, 0.48, 0.55 + revealOffset * 0.65]}
        color="#A6B1E1"
        hatColor="#FFCA58"
        scale={byId.pigeon?.role === "leading actor" ? 1.15 : 0.88}
        micScale={1.1}
        selected={selectedActor === "pigeon"}
        muted={byId.pigeon?.mute ?? false}
        role={byId.pigeon?.role ?? "default"}
        onSelect={onSelect}
        actorsRef={actorsRef}
        captionActorRef={captionActorRef}
        reducedMotion={reducedMotion}
      />

      {/* Remaining backstage ensemble */}
      <VoiceActor
        id="bell"
        position={[-0.95, 0.42, -0.8]}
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
        position={[-3.3 - spread * 0.25, 0.42, 0.15]}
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
        position={[1.7, 0.42, -1.0]}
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
        position={[-1.4, 0.42, 0.72 + revealOffset * 0.35]}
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
        position={[0.2, 0.48, 0.35]}
        color="#9B78FF"
        hatColor="#FFCA58"
        scale={0.98}
        micScale={1.15}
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
