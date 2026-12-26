"use client";

import React, { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { type Group, type Mesh, type MeshStandardMaterial, type SpotLight, type Vector3 } from "three";
import { vocalEngine } from "@/lib/audio/engine";
import { CastEnsemble } from "./cast";
import { Look } from "./look";
import {
  Arcade, Bench, Box, ChaiStall, Ground, JOINT, LampPost, Locomotive, Merged, Proscenium, Rainfall, Rod, Shelter, Signal, Sky, StationBell, StationBoard, StationClock, Steam, Stuff, Track, Trunk,
} from "./props";
import { closedStage, REVEAL_SECONDS, stagingAt } from "./staging";
import { THEME_PALETTES, type ThemePalette } from "./reveal";
import type { ActorId, ActorState, LightingTheme } from "@/lib/types";

const FLOORS = [0, 0.28];

/** Night light: a cool moon, a warm theatre lamp and dark reflections with a few bright windows in them. */
export function NightLight({ palette, spot }: { palette: ThemePalette; spot?: React.RefObject<SpotLight | null> }) {
  return (
    <>
      <color attach="background" args={[palette.bg]} />
      <fog attach="fog" args={[palette.fog, 13, 40]} />
      <Environment resolution={256} frames={1} environmentIntensity={0.34}>
        <color attach="background" args={["#0a0d18"]} />
        <Lightformer form="rect" intensity={1.6} position={[0, 7, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[12, 3, 1]} color="#8ea3d8" />
        <Lightformer form="rect" intensity={7} position={[-7, 2.5, 5]} rotation={[0, Math.PI / 2.6, 0]} scale={[1.2, 3.5, 1]} color="#ffbf7a" />
        <Lightformer form="rect" intensity={5} position={[3, 2, 8]} rotation={[0, Math.PI, 0]} scale={[5, 0.7, 1]} color="#ffd9a8" />
        <Lightformer form="rect" intensity={4} position={[7, 3, -3]} rotation={[0, -Math.PI / 2, 0]} scale={[2, 5, 1]} color={palette.rim} />
      </Environment>
      <ambientLight color={palette.ambient} intensity={palette.ambientIntensity * 0.22} />
      <hemisphereLight args={["#7f95d6", "#2a1a10", 0.35]} />
      <directionalLight
        castShadow position={[5, 9, 8]} color={palette.key} intensity={palette.keyIntensity * 0.6} shadow-mapSize={[2048, 2048]} shadow-normalBias={0.03} shadow-radius={5}
        shadow-camera-left={-8} shadow-camera-right={8} shadow-camera-top={7} shadow-camera-bottom={-5} shadow-camera-far={28}
      />
      <directionalLight position={[-1, 1.6, 9]} color="#ffcf9e" intensity={1.05} />
      <directionalLight position={[2, 6, -8]} color="#93a9ea" intensity={1.5} />
      <spotLight ref={spot} position={[1.3, 6.8, 4.2]} angle={0.5} penumbra={0.85} color={palette.spot} intensity={palette.spotIntensity * 1.6} />
    </>
  );
}

interface StationSceneProps {
  actors: ActorState[];
  lighting: LightingTheme;
  revealed: boolean;
  /** Seconds into the reveal, from the show transport. */
  revealSeconds: () => number;
  /** Replaces the Platform Zero ensemble, used by Studio. */
  cast?: React.ReactNode;
  selectedActor: ActorId | null;
  activeCaptionActor: ActorId | null;
  reducedMotion: boolean;
  onSelectActor: (id: ActorId) => void;
  onTickTransport: (dt: number) => void;
}

/**
 * Miniature Indian railway station toy theatre ("Platform Zero").
 * Lit and lensed like a night photograph of a real model. Props live in props.tsx, the camera in look.tsx.
 */
export function StationScene({
  actors,
  lighting,
  revealed,
  revealSeconds,
  cast,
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
  const minuteHandRef = useRef<Mesh>(null);
  const signalLampRef = useRef<Mesh>(null);
  const actorsRef = useRef<ActorState[]>(actors);
  const captionActorRef = useRef<ActorId | null>(activeCaptionActor);
  const stage = useRef(closedStage());
  const steamRef = useRef<Group>(null);
  const boardRef = useRef<Group>(null);
  const trainFrontRef = useRef<Group>(null);
  const trainRearRef = useRef<Group>(null);
  const spotRef = useRef<SpotLight>(null);
  const seen = useRef(false);
  const castRef = useRef<Group>(null);

  useEffect(() => {
    actorsRef.current = actors;
  }, [actors]);

  useEffect(() => {
    captionActorRef.current = activeCaptionActor;
  }, [activeCaptionActor]);

  useFrame(({ clock, camera, size, controls }, delta) => {
    const dt = Math.min(delta, 0.1);
    onTickTransport(dt);

    // The reveal runs on show time: pause freezes it, replay closes the set.
    const since = revealed && reducedMotion ? REVEAL_SECONDS : revealSeconds();
    const s = stagingAt(since, stage.current);
    if (castRef.current) castRef.current.visible = s.open > 0.01;
    if (leftFacadeRef.current) leftFacadeRef.current.position.x = -s.open * 2.35;
    // The board flies up like stage scenery, so nobody is hidden behind it.
    if (boardRef.current) boardRef.current.position.set(1.7 + s.open * 0.45, 1.78 + s.open * 1.22, 1.45);
    if (rightFacadeRef.current) rightFacadeRef.current.position.x = s.open * 2.35;
    if (trainPropRef.current) trainPropRef.current.position.x = -2.5 + s.open * 1.5;
    if (trainFrontRef.current) trainFrontRef.current.position.x = s.train * 0.52;
    if (steamRef.current) steamRef.current.position.x = s.train * 0.52;
    if (trainRearRef.current) trainRearRef.current.position.x = -s.train * 0.52;
    if (spotRef.current) spotRef.current.intensity = palette.spotIntensity * 1.6 * (1 + 1.6 * s.spot * (1 - s.camera));

    // Close on the station, then pull back to show who was making the noise. Afterwards the user owns the camera.
    if (since < REVEAL_SECONDS || !seen.current) {
      seen.current = since >= REVEAL_SECONDS;
      const narrow = Math.min(1.75, Math.max(1, 1.5 / (size.width / size.height)));
      const c = s.camera;
      camera.position.set(0, 2.9 + c * 1.55, (9.4 + c * 2.9) * narrow);
      camera.lookAt(0, 0.95 + c * 0.35, 0);
      const orbit = controls as unknown as { target: Vector3; update(): void } | null;
      orbit?.target?.set(0, 0.95 + c * 0.35, 0);
    }

    const t = clock.getElapsedTime();
    if (!cast) vocalEngine.sampleMouthLevels(actorsRef.current, captionActorRef.current, t);

    const trainActor = actorsRef.current.find((a) => a.id === "train");
    const rainActor = actorsRef.current.find((a) => a.id === "rain");

    if (trainPropRef.current) {
      const trainLevel = vocalEngine.levels.train ?? 0;
      const chug = reducedMotion || trainActor?.mute ? 0 : Math.sin(t * 7.5) * 0.018 + trainLevel * 0.07;
      trainPropRef.current.position.y = 0.165 + chug * 0.35;
    }

    // Vintage clock hand ticks gently
    if (minuteHandRef.current && !reducedMotion) {
      minuteHandRef.current.rotation.z = -t * 0.6;
    }

    // Signal lamp pulses gently when train is running, switches steady red on mute/strike
    if (signalLampRef.current) {
      const mat = signalLampRef.current.material as MeshStandardMaterial;
      const stopped = Boolean(trainActor?.mute) || trainActor?.role === "strike";
      mat.emissive.set(stopped ? "#ff2a1f" : "#2dff9a");
      mat.emissiveIntensity = 5 + (stopped || reducedMotion ? 0 : Math.sin(t * 3));
    }
  });

  const audible = (id: ActorId) => !reducedMotion && !(actorsRef.current.find((a) => a.id === id)?.mute ?? false);
  const pick = (id: ActorId) => (e: { stopPropagation(): void }) => {
    e.stopPropagation();
    onSelectActor(id);
  };

  return (
    <>
      <NightLight palette={palette} spot={spotRef} />
      <Sky />
      <Merged>
        <Arcade />
        <Track z={2.65} />
        <Proscenium />
        <group position={[4.95, 0.02, 1.98]} scale={0.8}><Signal lamp={signalLampRef} /></group>
      </Merged>
      <Ground height={0} thick={0.7} size={[13.6, 8.2]} at={[0, 0]} color="#a09aa0" />
      <Rainfall still={reducedMotion} floor={0.295} amount={() => (actorsRef.current.find((a) => a.id === "rain")?.mute ? 0 : actorsRef.current.find((a) => a.id === "rain")?.density ?? 1)} />

      {cast ?? <CastEnsemble
        groupRef={castRef}
        actors={actors}
        selectedActor={selectedActor}
        onSelect={onSelectActor}
        stage={stage}
        reducedMotion={reducedMotion}
      />}

      {/* LEFT HALF of the station: slides away in the reveal */}
      <group ref={leftFacadeRef}><Merged>
        <Ground height={0.28} thick={0.28} size={[4.4, 2.6]} at={[-2.2, 0.6]} />
        <Box at={[-2.2, 0.275, 1.8]} size={[4.4, 0.03, 0.16]}><Stuff of="paint" tile={1.2} color="#D9A227" /></Box>
        <LampPost at={[-3.55, 0.28, 0.9]} />
        <group ref={trainPropRef} userData={JOINT} position={[-2.5, 0.165, 2.65]} onClick={pick("train")}>
          <Locomotive front={trainFrontRef} rear={trainRearRef} />
          <group ref={steamRef}><Steam at={[1.16, 1.62, 0]} on={() => audible("train")} /></group>
        </group>
        <group position={[-0.95, 0.28, 0.35]} onClick={pick("chai")}><ChaiStall /></group>
      </Merged></group>

      {/* RIGHT HALF */}
      <group ref={rightFacadeRef}><Merged>
        <Ground height={0.28} thick={0.28} size={[4.4, 2.6]} at={[2.2, 0.6]} />
        <Box at={[2.2, 0.275, 1.8]} size={[4.4, 0.03, 0.16]}><Stuff of="paint" tile={1.2} color="#D9A227" /></Box>
        <Shelter />
        <group ref={boardRef} userData={JOINT} position={[1.7, 1.78, 1.45]}><StationBoard /></group>
        <group position={[0.6, 2.88, 1.15]} onClick={pick("clock")}><StationClock hand={minuteHandRef} /></group>
        <group position={[3.12, 1.42, 1.2]} onClick={pick("bell")}>
          <StationBell />
          <Rod at={[0, 0.62, 0]} r={0.008} l={0.5} sides={6}><Stuff of="cloth" color="#b79a6a" /></Rod>
        </group>
        <group position={[2.35, 0.28, 0.75]}><Bench /></group>
        <Trunk at={[3.35, 0.45, 1.3]} size={[0.5, 0.33, 0.28]} turn={-0.25} color="#7c2f28" />
        <Trunk at={[3.88, 0.4, 1.05]} size={[0.36, 0.24, 0.22]} turn={0.3} color="#6d5a35" />
        <Trunk at={[3.37, 0.71, 1.29]} size={[0.36, 0.17, 0.22]} turn={-0.1} color="#3d4f56" />
      </Merged></group>

      <Look floors={FLOORS} still={reducedMotion} grade={palette.key} />
      <OrbitControls
        makeDefault
        enablePan={false}
        minDistance={6.8}
        maxDistance={22}
        minPolarAngle={Math.PI / 5}
        maxPolarAngle={Math.PI / 2.2}
        minAzimuthAngle={-Math.PI / 3}
        maxAzimuthAngle={Math.PI / 3}
        target={[0, 1.3, 0]}
      />
    </>
  );
}
