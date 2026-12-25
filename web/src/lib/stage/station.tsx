"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import gsap from "gsap";
import { CanvasTexture, type Group } from "three";
import { vocalEngine } from "@/lib/audio/engine";
import { CastEnsemble } from "./cast";
import { THEME_PALETTES } from "./reveal";
import type { ActorId, ActorState, LightingTheme } from "@/lib/types";

interface StationSceneProps {
  actors: ActorState[];
  lighting: LightingTheme;
  revealed: boolean;
  selectedActor: ActorId | null;
  activeCaptionActor: ActorId | null;
  reducedMotion: boolean;
  onSelectActor: (id: ActorId) => void;
  onTickTransport: (dt: number) => void;
}

/**
 * Miniature Indian railway station toy theatre ("Platform Zero").
 * Front props slide smoothly apart via GSAP when revealed, exposing the
 * cast of human voice actors leaning over tiny microphones.
 */
export function StationScene({
  actors,
  lighting,
  revealed,
  selectedActor,
  activeCaptionActor,
  reducedMotion,
  onSelectActor,
  onTickTransport,
}: StationSceneProps) {
  const palette = THEME_PALETTES[lighting];
  const leftFacadeRef = useRef<Group>(null);
  const rightFacadeRef = useRef<Group>(null);
  const trainPropRef = useRef<Group>(null);
  const actorsRef = useRef<ActorState[]>(actors);
  const captionActorRef = useRef<ActorId | null>(activeCaptionActor);
  const revealObj = useRef({ value: revealed ? 1 : 0 });

  const signTexture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 144;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#FFCA58";
      ctx.fillRect(0, 0, 512, 144);
      ctx.strokeStyle = "#15172B";
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, 496, 128);
      ctx.fillStyle = "#15172B";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "900 44px sans-serif";
      ctx.fillText("प्लेटफ़ॉर्म ज़ीरो", 256, 54);
      ctx.font = "800 32px sans-serif";
      ctx.fillText("PLATFORM ZERO", 256, 102);
    }
    return new CanvasTexture(canvas);
  }, []);

  useEffect(() => {
    return () => {
      signTexture.dispose();
    };
  }, [signTexture]);

  useEffect(() => {
    actorsRef.current = actors;
  }, [actors]);

  useEffect(() => {
    captionActorRef.current = activeCaptionActor;
  }, [activeCaptionActor]);

  useEffect(() => {
    if (reducedMotion) {
      revealObj.current.value = revealed ? 1 : 0;
      if (leftFacadeRef.current) leftFacadeRef.current.position.x = revealed ? -2.35 : 0;
      if (rightFacadeRef.current) rightFacadeRef.current.position.x = revealed ? 2.35 : 0;
      return;
    }
    const tween = gsap.to(revealObj.current, {
      value: revealed ? 1 : 0,
      duration: 1.05,
      ease: "power3.inOut",
      onUpdate: () => {
        const v = revealObj.current.value;
        if (leftFacadeRef.current) leftFacadeRef.current.position.x = -v * 2.35;
        if (rightFacadeRef.current) rightFacadeRef.current.position.x = v * 2.35;
      },
    });
    return () => {
      tween.kill();
    };
  }, [revealed, reducedMotion]);

  useFrame(({ clock }, delta) => {
    onTickTransport(Math.min(delta, 0.1));
    const t = clock.getElapsedTime();
    vocalEngine.sampleMouthLevels(actorsRef.current, captionActorRef.current, t);

    if (trainPropRef.current) {
      const trainLevel = vocalEngine.levels.train ?? 0;
      const chug = reducedMotion ? 0 : Math.sin(t * 7) * 0.02 + trainLevel * 0.08;
      trainPropRef.current.position.y = 0.05 + chug;
    }
  });

  const stripeColors = ["#E4414C", "#FFF1D6"];

  return (
    <>
      <color attach="background" args={[palette.bg]} />
      <fog attach="fog" args={[palette.fog, 14, 30]} />

      <ambientLight color={palette.ambient} intensity={palette.ambientIntensity} />
      <directionalLight
        castShadow
        position={[6, 10, 7]}
        color={palette.key}
        intensity={palette.keyIntensity}
        shadow-mapSize={[1024, 1024]}
      />
      <directionalLight position={[-6, 5, -5]} color={palette.rim} intensity={1.1} />
      <spotLight
        position={[1.3, 6.2, 1.5]}
        angle={0.48}
        penumbra={0.6}
        color={palette.spot}
        intensity={palette.spotIntensity}
      />

      {/* Stage plinth */}
      <mesh receiveShadow position={[0, -0.35, 0]}>
        <boxGeometry args={[12.5, 0.7, 7.6]} />
        <meshStandardMaterial color={palette.floor} roughness={0.78} metalness={0.08} />
      </mesh>

      {/* Gold proscenium trim */}
      <mesh position={[0, 0.01, 3.72]}>
        <boxGeometry args={[12.5, 0.08, 0.16]} />
        <meshStandardMaterial color="#FFCA58" roughness={0.4} metalness={0.45} />
      </mesh>

      {/* Velvet theatre curtains on left & right wings */}
      <mesh castShadow position={[-5.75, 2.1, 2.6]}>
        <cylinderGeometry args={[0.45, 0.55, 4.4, 12]} />
        <meshStandardMaterial color="#8F1D2C" roughness={0.85} />
      </mesh>
      <mesh castShadow position={[5.75, 2.1, 2.6]}>
        <cylinderGeometry args={[0.45, 0.55, 4.4, 12]} />
        <meshStandardMaterial color="#8F1D2C" roughness={0.85} />
      </mesh>

      {/* Puddles on platform */}
      {[
        [-1.8, 0.015, 2.2, 0.75],
        [1.1, 0.015, 2.4, 0.55],
        [3.1, 0.015, 1.85, 0.45],
      ].map(([px, py, pz, r], idx) => (
        <mesh key={idx} position={[px, py, pz]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[r, 24]} />
          <meshStandardMaterial color="#54D6A5" roughness={0.12} metalness={0.65} transparent opacity={0.38} />
        </mesh>
      ))}

      {/* Backstage cast ensemble revealed when the set splits */}
      <CastEnsemble
        actors={actors}
        selectedActor={selectedActor}
        onSelect={onSelectActor}
        actorsRef={actorsRef}
        captionActorRef={captionActorRef}
        revealOffset={revealed ? 1 : 0}
        reducedMotion={reducedMotion}
      />

      {/* LEFT HALF of front station set (slides left on reveal) */}
      <group ref={leftFacadeRef}>
        {/* Railway platform base */}
        <mesh receiveShadow position={[-2.2, 0.14, 0.6]}>
          <boxGeometry args={[4.4, 0.28, 2.6]} />
          <meshStandardMaterial color="#3A3E63" roughness={0.8} />
        </mesh>

        {/* Bright red toy train engine */}
        <group
          ref={trainPropRef}
          position={[-2.5, 0.05, 1.35]}
          onClick={(e) => {
            e.stopPropagation();
            onSelectActor("train");
          }}
        >
          <mesh castShadow position={[0, 0.72, 0]}>
            <boxGeometry args={[2.1, 0.9, 1.1]} />
            <meshStandardMaterial color="#E4414C" roughness={0.48} />
          </mesh>
          <mesh castShadow position={[0.7, 1.18, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.42, 0.42, 1.25, 20]} />
            <meshStandardMaterial color="#C8323D" roughness={0.45} />
          </mesh>
          <mesh castShadow position={[-0.55, 1.35, 0]}>
            <boxGeometry args={[0.92, 0.68, 1.05]} />
            <meshStandardMaterial color="#FFCA58" roughness={0.5} />
          </mesh>
          {/* Chimney */}
          <mesh castShadow position={[1.05, 1.68, 0]}>
            <cylinderGeometry args={[0.16, 0.12, 0.42, 14]} />
            <meshStandardMaterial color="#15172B" roughness={0.6} />
          </mesh>
          {/* Wheels */}
          {[-0.65, 0.05, 0.78].map((wx, i) => (
            <group key={i}>
              <mesh position={[wx, 0.28, 0.58]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.26, 0.26, 0.12, 16]} />
                <meshStandardMaterial color="#15172B" roughness={0.55} />
              </mesh>
              <mesh position={[wx, 0.28, -0.58]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.26, 0.26, 0.12, 16]} />
                <meshStandardMaterial color="#15172B" roughness={0.55} />
              </mesh>
            </group>
          ))}
        </group>

        {/* Chai stall */}
        <group
          position={[-0.85, 0.28, 0.35]}
          onClick={(e) => {
            e.stopPropagation();
            onSelectActor("chai");
          }}
        >
          <mesh castShadow position={[0, 0.48, 0]}>
            <boxGeometry args={[1.35, 0.96, 0.9]} />
            <meshStandardMaterial color="#D97736" roughness={0.75} />
          </mesh>
          <mesh castShadow position={[0, 1.05, 0]}>
            <boxGeometry args={[1.55, 0.14, 1.1]} />
            <meshStandardMaterial color="#FFCA58" roughness={0.6} />
          </mesh>
        </group>
      </group>

      {/* RIGHT HALF of front station set (slides right on reveal) */}
      <group ref={rightFacadeRef}>
        <mesh receiveShadow position={[2.2, 0.14, 0.6]}>
          <boxGeometry args={[4.4, 0.28, 2.6]} />
          <meshStandardMaterial color="#3A3E63" roughness={0.8} />
        </mesh>

        {/* Striped awning roof */}
        <group position={[1.7, 2.35, 0.3]}>
          {Array.from({ length: 8 }).map((_, i) => (
            <mesh key={i} castShadow position={[-1.75 + i * 0.5, 0, 0]} rotation={[0.18, 0, 0]}>
              <boxGeometry args={[0.5, 0.14, 1.9]} />
              <meshStandardMaterial color={stripeColors[i % 2]} roughness={0.6} />
            </mesh>
          ))}
        </group>

        {/* Awning support pillars */}
        <mesh castShadow position={[0.15, 1.25, 0.7]}>
          <cylinderGeometry args={[0.07, 0.08, 2.2, 10]} />
          <meshStandardMaterial color="#15172B" roughness={0.5} />
        </mesh>
        <mesh castShadow position={[3.35, 1.25, 0.7]}>
          <cylinderGeometry args={[0.07, 0.08, 2.2, 10]} />
          <meshStandardMaterial color="#15172B" roughness={0.5} />
        </mesh>

        {/* Classic Hindi & English station sign board */}
        <group position={[1.7, 1.85, 1.18]}>
          <mesh castShadow>
            <boxGeometry args={[2.55, 0.72, 0.12]} />
            <meshStandardMaterial color="#FFCA58" roughness={0.45} />
          </mesh>
          <mesh position={[0, 0, 0.068]}>
            <planeGeometry args={[2.46, 0.66]} />
            <meshBasicMaterial map={signTexture} />
          </mesh>
        </group>

        {/* Brass station bell */}
        <group
          position={[3.05, 1.5, 0.9]}
          onClick={(e) => {
            e.stopPropagation();
            onSelectActor("bell");
          }}
        >
          <mesh castShadow>
            <coneGeometry args={[0.2, 0.34, 16]} />
            <meshStandardMaterial color="#FFCA58" metalness={0.7} roughness={0.28} />
          </mesh>
        </group>
      </group>

      <OrbitControls
        makeDefault
        enablePan={false}
        minDistance={6.5}
        maxDistance={14.5}
        minPolarAngle={Math.PI / 5}
        maxPolarAngle={Math.PI / 2.2}
        minAzimuthAngle={-Math.PI / 3}
        maxAzimuthAngle={Math.PI / 3}
        target={[0, 0.8, 0]}
      />
    </>
  );
}
