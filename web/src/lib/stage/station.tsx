"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, OrbitControls, Sparkles } from "@react-three/drei";
import { CanvasTexture, type Group, type Mesh, type SpotLight, type Vector3 } from "three";
import { vocalEngine } from "@/lib/audio/engine";
import { CastEnsemble } from "./cast";
import { closedStage, REVEAL_SECONDS, stagingAt } from "./staging";
import { THEME_PALETTES } from "./reveal";
import {
  createBallastTextures,
  createPlatformStoneTextures,
  createVelvetTexture,
  createWoodTextures,
} from "./textures";
import type { ActorId, ActorState, LightingTheme } from "@/lib/types";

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

function createSignTexture(line1: string, line2: string, bg: string, fg: string, border: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 144);
    ctx.strokeStyle = border;
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 128);
    ctx.fillStyle = fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "900 44px sans-serif";
    ctx.fillText(line1, 256, 54);
    ctx.font = "800 30px sans-serif";
    ctx.fillText(line2, 256, 102);
  }
  return new CanvasTexture(canvas);
}

function createBackdropTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 420;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    // Rich midnight theatre sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, 420);
    sky.addColorStop(0, "#121633");
    sky.addColorStop(0.55, "#232852");
    sky.addColorStop(1, "#3B2C52");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1024, 420);

    // Subtle twinkling stars
    ctx.fillStyle = "rgba(255, 241, 214, 0.72)";
    for (let i = 0; i < 65; i += 1) {
      const x = (i * 173 + 29) % 1024;
      const y = (i * 89 + 17) % 210;
      const r = i % 5 === 0 ? 2.2 : 1.2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Warm crescent moon
    ctx.save();
    ctx.fillStyle = "#FFCA58";
    ctx.beginPath();
    ctx.arc(760, 96, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#191E40";
    ctx.beginPath();
    ctx.arc(774, 86, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Soft distant hills
    ctx.fillStyle = "#191D3D";
    ctx.beginPath();
    ctx.moveTo(0, 420);
    ctx.lineTo(0, 260);
    ctx.quadraticCurveTo(210, 195, 420, 255);
    ctx.quadraticCurveTo(680, 185, 1024, 265);
    ctx.lineTo(1024, 420);
    ctx.closePath();
    ctx.fill();

    // Painted vintage railway archways across backstage wall
    ctx.strokeStyle = "rgba(255, 202, 88, 0.28)";
    ctx.lineWidth = 4;
    for (let i = 0; i < 5; i += 1) {
      const ax = 112 + i * 200;
      ctx.fillStyle = "rgba(21, 23, 43, 0.55)";
      ctx.beginPath();
      ctx.moveTo(ax - 62, 420);
      ctx.lineTo(ax - 62, 275);
      ctx.arc(ax, 275, 62, Math.PI, 0, false);
      ctx.lineTo(ax + 62, 420);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Warm distant lantern glow inside each arch
      const glow = ctx.createRadialGradient(ax, 290, 4, ax, 290, 44);
      glow.addColorStop(0, "rgba(255, 202, 88, 0.35)");
      glow.addColorStop(1, "rgba(255, 202, 88, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(ax, 290, 44, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return new CanvasTexture(canvas);
}

/**
 * Miniature Indian railway station toy theatre ("Platform Zero").
 * Rich handcrafted props: pleated velvet curtains, vintage lamps, railway sleepers,
 * puffing steam engine, chai stall with kulhads, station clock, falling rain streaks,
 * and a painted Hindi/English station sign board.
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
  const steamRefs = useRef<(Mesh | null)[]>([]);
  const rainRefs = useRef<(Mesh | null)[]>([]);
  const minuteHandRef = useRef<Mesh>(null);
  const signalLampRef = useRef<Mesh>(null);
  const actorsRef = useRef<ActorState[]>(actors);
  const captionActorRef = useRef<ActorId | null>(activeCaptionActor);
  const stage = useRef(closedStage());
  const trainFrontRef = useRef<Group>(null);
  const trainRearRef = useRef<Group>(null);
  const spotRef = useRef<SpotLight>(null);
  const seen = useRef(false);
  const castRef = useRef<Group>(null);

  const signTexture = useMemo(
    () => createSignTexture("प्लेटफ़ॉर्म ज़ीरो", "PLATFORM ZERO", "#FFCA58", "#15172B", "#15172B"),
    []
  );
  const chaiTexture = useMemo(
    () => createSignTexture("गरम चाय", "CHAI · ₹10", "#1E2238", "#FFCA58", "#FFCA58"),
    []
  );
  const backdropTexture = useMemo(() => createBackdropTexture(), []);
  const stoneMaps = useMemo(() => createPlatformStoneTextures(3, 2), []);
  const ballastMaps = useMemo(() => createBallastTextures(8, 1), []);
  const sleeperMaps = useMemo(() => createWoodTextures("#4A2F23", 1, 1), []);
  const stallWoodMaps = useMemo(() => createWoodTextures("#9E5428", 1, 1), []);
  const velvetTex = useMemo(() => createVelvetTexture(), []);

  const rainSeeds = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        x: -5.2 + ((i * 1.93) % 10.4),
        z: -2.2 + ((i * 2.17) % 5.2),
        speed: 4.5 + (i % 5) * 0.75,
        phase: i * 0.43,
      })),
    []
  );

  useEffect(() => {
    return () => {
      signTexture.dispose();
      chaiTexture.dispose();
      backdropTexture.dispose();
      stoneMaps.dispose();
      ballastMaps.dispose();
      sleeperMaps.dispose();
      stallWoodMaps.dispose();
      velvetTex.dispose();
    };
  }, [signTexture, chaiTexture, backdropTexture, stoneMaps, ballastMaps, sleeperMaps, stallWoodMaps, velvetTex]);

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
    if (rightFacadeRef.current) rightFacadeRef.current.position.x = s.open * 2.35;
    if (trainPropRef.current) trainPropRef.current.position.x = -2.5 + s.open * 1.5;
    if (trainFrontRef.current) trainFrontRef.current.position.x = s.train * 0.52;
    if (trainRearRef.current) trainRearRef.current.position.x = -s.train * 0.52;
    if (spotRef.current) spotRef.current.intensity = palette.spotIntensity * (1 + 1.6 * s.spot * (1 - s.camera));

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
      trainPropRef.current.position.y = 0.06 + chug;
    }

    // Animated clay steam puffs rising from the engine chimney
    steamRefs.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const active = !reducedMotion && !(trainActor?.mute ?? false);
      mesh.visible = active;
      if (!active) return;
      const cycle = (t * 0.65 + idx * 0.33) % 1;
      mesh.position.set(1.02 - cycle * 0.55, 2.0 + cycle * 1.45, Math.sin(cycle * 6 + idx) * 0.1);
      const s = 0.45 + cycle * 1.35;
      mesh.scale.set(s, s, s);
    });

    // Animated falling rain streaks scaled by rain actor mute/density
    rainRefs.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const density = rainActor?.density ?? 1;
      const show = !reducedMotion && !(rainActor?.mute ?? false) && idx < Math.round(density * 18);
      mesh.visible = show;
      if (!show) return;
      const seed = rainSeeds[idx];
      const y = 4.6 - (((t * seed.speed + seed.phase) % 4.5));
      mesh.position.set(seed.x, y, seed.z);
    });

    // Vintage clock hand ticks gently
    if (minuteHandRef.current && !reducedMotion) {
      minuteHandRef.current.rotation.z = -t * 0.6;
    }

    // Signal lamp pulses gently when train is running, switches steady red on mute/strike
    if (signalLampRef.current) {
      const mat = signalLampRef.current.material as { color?: { set: (c: string) => void }; emissive?: { set: (c: string) => void }; emissiveIntensity?: number };
      const stopped = Boolean(trainActor?.mute) || trainActor?.role === "strike";
      mat.color?.set(stopped ? "#E4414C" : "#54D6A5");
      mat.emissive?.set(stopped ? "#E4414C" : "#54D6A5");
      if (mat.emissiveIntensity !== undefined) {
        mat.emissiveIntensity = stopped ? 1.5 : 1.15 + Math.sin(t * 3) * 0.25;
      }
    }
  });

  const stripeColors = ["#E4414C", "#FFF1D6"];

  return (
    <>
      <color attach="background" args={[palette.bg]} />
      <fog attach="fog" args={[palette.fog, 15, 34]} />

      {/* Studio softbox reflection environment for realistic brass, steel, clearcoat & clay */}
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.2} position={[0, 6, 1]} rotation={[Math.PI / 2, 0, 0]} scale={[14, 6, 1]} color="#FFF1D6" />
        <Lightformer form="rect" intensity={2.8} position={[-7, 3.5, 4]} rotation={[0, Math.PI / 3, 0]} scale={[4, 6, 1]} color="#FFCA58" />
        <Lightformer form="ring" intensity={2.4} position={[6, 3, -4]} rotation={[0, -Math.PI / 4, 0]} scale={5} color={palette.rim} />
        <Lightformer form="rect" intensity={1.1} position={[0, -3, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[14, 10, 1]} color="#2B2E4A" />
      </Environment>

      <ambientLight color={palette.ambient} intensity={palette.ambientIntensity} />
      <directionalLight
        castShadow
        position={[6, 11, 8]}
        color={palette.key}
        intensity={palette.keyIntensity}
        shadow-mapSize={[1024, 1024]}
      />
      <directionalLight position={[-6, 5, -5]} color={palette.rim} intensity={1.15} />
      <spotLight
        ref={spotRef}
        position={[1.3, 6.8, 1.8]}
        angle={0.48}
        penumbra={0.7}
        color={palette.spot}
        intensity={palette.spotIntensity}
      />

      {/* Warm dust motes drifting inside the spotlight cone */}
      {!reducedMotion && (
        <Sparkles count={40} scale={[10, 4.5, 5]} position={[0, 2.2, 0]} size={1.6} speed={0.28} opacity={0.42} color="#FFCA58" />
      )}

      {/* Stage plinth with PBR stone slab texture */}
      <mesh receiveShadow position={[0, -0.35, 0]}>
        <boxGeometry args={[13.6, 0.7, 8.2]} />
        <meshStandardMaterial
          color={palette.floor}
          map={stoneMaps.map}
          bumpMap={stoneMaps.bumpMap}
          bumpScale={0.03}
          roughnessMap={stoneMaps.roughnessMap}
          roughness={0.78}
          metalness={0.08}
        />
      </mesh>

      {/* Dark gravel ballast bed underneath railway tracks */}
      <mesh receiveShadow position={[0, 0.012, 2.65]}>
        <boxGeometry args={[13.2, 0.024, 1.45]} />
        <meshStandardMaterial
          map={ballastMaps.map}
          bumpMap={ballastMaps.bumpMap}
          bumpScale={0.06}
          roughnessMap={ballastMaps.roughnessMap}
          roughness={0.95}
        />
      </mesh>

      {/* Soft contact shadows grounding props and cast */}
      <ContactShadows position={[0, 0.01, 0]} opacity={0.45} scale={13} blur={2.1} far={4} color="#060712" />

      {/* Backstage painted railway sky & archway theatre backdrop */}
      <mesh receiveShadow position={[0, 2.35, -3.55]}>
        <boxGeometry args={[13.6, 5.2, 0.28]} />
        <meshStandardMaterial color="#1C1F38" roughness={0.9} />
      </mesh>
      <mesh position={[0, 2.4, -3.39]}>
        <planeGeometry args={[13.2, 5.0]} />
        <meshBasicMaterial map={backdropTexture} />
      </mesh>
      <mesh position={[0, 4.88, -3.38]}>
        <boxGeometry args={[13.6, 0.16, 0.24]} />
        <meshStandardMaterial color="#FFCA58" metalness={0.45} roughness={0.38} />
      </mesh>

      {/* Gold proscenium front trim + miniature glowing theatre footlights */}
      <mesh position={[0, 0.02, 4.02]}>
        <boxGeometry args={[13.6, 0.12, 0.2]} />
        <meshStandardMaterial color="#FFCA58" roughness={0.35} metalness={0.55} />
      </mesh>
      {Array.from({ length: 13 }).map((_, i) => (
        <mesh key={i} position={[-5.4 + i * 0.9, 0.1, 3.92]}>
          <sphereGeometry args={[0.07, 10, 10]} />
          <meshStandardMaterial color="#FFF1D6" emissive="#FFCA58" emissiveIntensity={1.6} />
        </mesh>
      ))}

      {/* Miniature railway semaphore signal post (green = active, red = train strike/muted) */}
      <group position={[4.55, 0.28, 0.4]}>
        <mesh castShadow position={[0, 1.35, 0]}>
          <cylinderGeometry args={[0.045, 0.06, 2.7, 10]} />
          <meshStandardMaterial color="#2C2F4A" metalness={0.45} roughness={0.5} />
        </mesh>
        <mesh position={[0, 2.6, 0]}>
          <boxGeometry args={[0.32, 0.46, 0.2]} />
          <meshStandardMaterial color="#15172B" roughness={0.55} />
        </mesh>
        <mesh ref={signalLampRef} position={[0, 2.6, 0.12]}>
          <sphereGeometry args={[0.1, 14, 14]} />
          <meshStandardMaterial color="#54D6A5" emissive="#54D6A5" emissiveIntensity={1.3} />
        </mesh>
      </group>

      {/* Pleated velvet theatre curtains with fabric texture & sheen */}
      {[-6.2, -5.75, -5.3, 5.3, 5.75, 6.2].map((cx, i) => (
        <mesh key={i} castShadow position={[cx, 2.35, 2.85 + (i % 2) * 0.12]}>
          <cylinderGeometry args={[0.28, 0.34, 4.9, 18]} />
          <meshPhysicalMaterial
            map={velvetTex}
            color={i % 2 === 0 ? "#9C1E30" : "#B02539"}
            roughness={0.92}
            sheen={0.85}
            sheenRoughness={0.55}
            sheenColor="#FF9AA2"
          />
        </mesh>
      ))}
      {/* Top velvet valance */}
      <mesh position={[0, 4.82, 2.95]}>
        <boxGeometry args={[13.2, 0.55, 0.45]} />
        <meshPhysicalMaterial map={velvetTex} color="#941C2D" roughness={0.9} sheen={0.8} sheenColor="#FF9AA2" />
      </mesh>
      <mesh position={[0, 4.52, 3.12]}>
        <boxGeometry args={[13.2, 0.08, 0.16]} />
        <meshStandardMaterial color="#FFCA58" metalness={0.5} roughness={0.35} />
      </mesh>

      {/* Wooden railway sleepers (PBR wood) + brushed steel rails */}
      {Array.from({ length: 18 }).map((_, i) => (
        <mesh key={i} receiveShadow position={[-6.0 + i * 0.7, 0.032, 2.65]}>
          <boxGeometry args={[0.16, 0.04, 1.02]} />
          <meshStandardMaterial map={sleeperMaps.map} bumpMap={sleeperMaps.bumpMap} bumpScale={0.04} roughness={0.9} />
        </mesh>
      ))}
      <mesh castShadow position={[0, 0.068, 2.35]}>
        <boxGeometry args={[12.8, 0.048, 0.072]} />
        <meshStandardMaterial color="#CBD2E0" metalness={0.94} roughness={0.22} />
      </mesh>
      <mesh castShadow position={[0, 0.068, 2.95]}>
        <boxGeometry args={[12.8, 0.048, 0.072]} />
        <meshStandardMaterial color="#CBD2E0" metalness={0.94} roughness={0.22} />
      </mesh>

      {/* Mirror-wet reflective rainwater puddles */}
      {[
        [-1.9, 0.016, 1.9, 0.74],
        [1.05, 0.016, 2.02, 0.54],
        [3.15, 0.016, 1.75, 0.44],
      ].map(([px, py, pz, r], idx) => (
        <mesh key={idx} position={[px, py, pz]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[r, 32]} />
          <meshPhysicalMaterial
            color="#1E4A52"
            roughness={0.04}
            metalness={0.25}
            clearcoat={1}
            clearcoatRoughness={0.03}
            transparent
            opacity={0.72}
          />
        </mesh>
      ))}

      {/* Falling rain streaks */}
      {rainSeeds.map((_, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            rainRefs.current[idx] = el;
          }}
          visible={false}
        >
          <cylinderGeometry args={[0.008, 0.008, 0.36, 4]} />
          <meshBasicMaterial color="#9BE8CE" transparent opacity={0.45} />
        </mesh>
      ))}

      {/* Backstage cast ensemble revealed when the set splits */}
      {cast ?? <CastEnsemble
        groupRef={castRef}
        actors={actors}
        selectedActor={selectedActor}
        onSelect={onSelectActor}
        stage={stage}
        reducedMotion={reducedMotion}
      />}

      {/* LEFT HALF of front station set */}
      <group ref={leftFacadeRef}>
        <mesh receiveShadow position={[-2.2, 0.14, 0.6]}>
          <boxGeometry args={[4.4, 0.28, 2.6]} />
          <meshStandardMaterial
            map={stoneMaps.map}
            bumpMap={stoneMaps.bumpMap}
            bumpScale={0.03}
            roughnessMap={stoneMaps.roughnessMap}
            roughness={0.8}
          />
        </mesh>
        {/* Gold tactile warning edge */}
        <mesh position={[-2.2, 0.285, 1.82]}>
          <boxGeometry args={[4.4, 0.025, 0.14]} />
          <meshStandardMaterial color="#FFCA58" roughness={0.65} />
        </mesh>

        {/* Vintage station lamp post */}
        <group position={[-4.0, 0.28, 0.2]}>
          <mesh castShadow position={[0, 1.25, 0]}>
            <cylinderGeometry args={[0.045, 0.075, 2.5, 10]} />
            <meshStandardMaterial color="#15172B" metalness={0.4} roughness={0.5} />
          </mesh>
          <mesh position={[0, 2.55, 0]}>
            <sphereGeometry args={[0.18, 16, 16]} />
            <meshStandardMaterial color="#FFF1D6" emissive="#FFCA58" emissiveIntensity={1.6} />
          </mesh>
          <pointLight position={[0, 2.4, 0]} color="#FFCA58" intensity={4.2} distance={6.5} />
        </group>

        {/* Detailed toy train engine */}
        <group
          ref={trainPropRef}
          position={[-2.5, 0.06, 1.35]}
          onClick={(e) => {
            e.stopPropagation();
            onSelectActor("train");
          }}
        >
          <group ref={trainFrontRef}>
          <mesh castShadow position={[0.54, 0.72, 0]}>
            <boxGeometry args={[1.07, 0.88, 1.12]} />
            <meshPhysicalMaterial color="#D63642" roughness={0.26} metalness={0.18} clearcoat={0.9} clearcoatRoughness={0.14} />
          </mesh>
          {/* Boiler with brushed brass bands */}
          <mesh castShadow position={[0.72, 1.18, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.42, 0.42, 1.28, 28]} />
            <meshPhysicalMaterial color="#B82A36" roughness={0.24} metalness={0.22} clearcoat={0.92} clearcoatRoughness={0.12} />
          </mesh>
          {[0.32, 0.78, 1.18].map((bx, i) => (
            <mesh key={i} position={[bx, 1.18, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.435, 0.435, 0.06, 28]} />
              <meshPhysicalMaterial color="#E6B84C" metalness={0.92} roughness={0.2} clearcoat={0.4} />
            </mesh>
          ))}
          {/* Headlight glow + soft volumetric beam cone */}
          <mesh position={[1.38, 1.18, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.14, 0.16, 0.08, 18]} />
            <meshStandardMaterial color="#FFF1D6" emissive="#FFCA58" emissiveIntensity={2.1} />
          </mesh>
          <mesh position={[2.35, 1.05, 0]} rotation={[0, 0, -Math.PI / 2 - 0.12]}>
            <coneGeometry args={[0.78, 2.0, 20, 1, true]} />
            <meshBasicMaterial color="#FFCA58" transparent opacity={0.07} depthWrite={false} />
          </mesh>
          {/* Chimney */}
          <mesh castShadow position={[1.02, 1.7, 0]}>
            <cylinderGeometry args={[0.18, 0.12, 0.46, 16]} />
            <meshStandardMaterial color="#15172B" roughness={0.52} />
          </mesh>
          {/* Rising clay steam puffs */}
          {[0, 1, 2].map((i) => (
            <mesh
              key={i}
              ref={(el) => {
                steamRefs.current[i] = el;
              }}
            >
              <sphereGeometry args={[0.18, 12, 12]} />
              <meshStandardMaterial color="#FFF1D6" transparent opacity={0.72} roughness={0.95} />
            </mesh>
          ))}
          {/* Wheels with gold hubs */}
          {[0.32, 0.86].map((wx, i) => (
            <group key={i}>
              <mesh position={[wx, 0.28, 0.59]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.26, 0.26, 0.12, 18]} />
                <meshStandardMaterial color="#15172B" roughness={0.5} />
              </mesh>
              <mesh position={[wx, 0.28, 0.66]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.09, 0.09, 0.04, 12]} />
                <meshStandardMaterial color="#FFCA58" metalness={0.6} roughness={0.3} />
              </mesh>
              <mesh position={[wx, 0.28, -0.59]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.26, 0.26, 0.12, 18]} />
                <meshStandardMaterial color="#15172B" roughness={0.5} />
              </mesh>
            </group>
          ))}
          </group>
          <group ref={trainRearRef}>
          <mesh castShadow position={[-0.54, 0.72, 0]}>
            <boxGeometry args={[1.07, 0.88, 1.12]} />
            <meshPhysicalMaterial color="#D63642" roughness={0.26} metalness={0.18} clearcoat={0.9} clearcoatRoughness={0.14} />
          </mesh>
          {/* Engine cab, glowing window & roof */}
          <mesh castShadow position={[-0.55, 1.36, 0]}>
            <boxGeometry args={[0.96, 0.7, 1.06]} />
            <meshPhysicalMaterial color="#E8B84E" roughness={0.32} metalness={0.12} clearcoat={0.65} clearcoatRoughness={0.22} />
          </mesh>
          <mesh position={[-0.55, 1.4, 0.535]}>
            <planeGeometry args={[0.48, 0.34]} />
            <meshStandardMaterial color="#FFF1D6" emissive="#FFCA58" emissiveIntensity={0.85} />
          </mesh>
          {/* Steel wheel connecting rod */}
          <mesh position={[-0.54, 0.24, 0.69]}>
            <boxGeometry args={[0.8, 0.06, 0.03]} />
            <meshStandardMaterial color="#CBD2E0" metalness={0.92} roughness={0.24} />
          </mesh>
          <mesh castShadow position={[-0.55, 1.75, 0]}>
            <boxGeometry args={[1.12, 0.1, 1.22]} />
            <meshStandardMaterial color="#15172B" roughness={0.55} />
          </mesh>
          {/* Wheels with gold hubs */}
          {[-0.82, -0.26].map((wx, i) => (
            <group key={i}>
              <mesh position={[wx, 0.28, 0.59]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.26, 0.26, 0.12, 18]} />
                <meshStandardMaterial color="#15172B" roughness={0.5} />
              </mesh>
              <mesh position={[wx, 0.28, 0.66]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.09, 0.09, 0.04, 12]} />
                <meshStandardMaterial color="#FFCA58" metalness={0.6} roughness={0.3} />
              </mesh>
              <mesh position={[wx, 0.28, -0.59]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.26, 0.26, 0.12, 18]} />
                <meshStandardMaterial color="#15172B" roughness={0.5} />
              </mesh>
            </group>
          ))}
          </group>
        </group>

        {/* Detailed Chai Stall with glowing sign & kulhads */}
        <group
          position={[-0.78, 0.28, 0.35]}
          onClick={(e) => {
            e.stopPropagation();
            onSelectActor("chai");
          }}
        >
          <mesh castShadow position={[0, 0.48, 0]}>
            <boxGeometry args={[1.38, 0.96, 0.92]} />
            <meshStandardMaterial map={stallWoodMaps.map} bumpMap={stallWoodMaps.bumpMap} bumpScale={0.04} roughness={0.82} />
          </mesh>
          <mesh castShadow position={[0, 1.06, 0]}>
            <boxGeometry args={[1.58, 0.14, 1.12]} />
            <meshStandardMaterial color="#FFCA58" roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.97, 0.48]}>
            <planeGeometry args={[1.1, 0.3]} />
            <meshBasicMaterial map={chaiTexture} />
          </mesh>
          {/* Brass kettle & clay cups */}
          <mesh position={[-0.3, 1.24, 0.1]}>
            <sphereGeometry args={[0.11, 12, 12]} />
            <meshStandardMaterial color="#FFCA58" metalness={0.68} roughness={0.28} />
          </mesh>
          {[0.18, 0.32, 0.46].map((cx, i) => (
            <mesh key={i} position={[cx, 1.19, 0.18]}>
              <cylinderGeometry args={[0.045, 0.032, 0.1, 10]} />
              <meshStandardMaterial color="#D97B48" roughness={0.85} />
            </mesh>
          ))}
        </group>
      </group>

      {/* RIGHT HALF of front station set */}
      <group ref={rightFacadeRef}>
        <mesh receiveShadow position={[2.2, 0.14, 0.6]}>
          <boxGeometry args={[4.4, 0.28, 2.6]} />
          <meshStandardMaterial
            map={stoneMaps.map}
            bumpMap={stoneMaps.bumpMap}
            bumpScale={0.03}
            roughnessMap={stoneMaps.roughnessMap}
            roughness={0.8}
          />
        </mesh>
        <mesh position={[2.2, 0.285, 1.82]}>
          <boxGeometry args={[4.4, 0.025, 0.14]} />
          <meshStandardMaterial color="#FFCA58" roughness={0.65} />
        </mesh>

        {/* Striped awning roof */}
        <group position={[1.7, 2.38, 0.3]}>
          {Array.from({ length: 8 }).map((_, i) => (
            <mesh key={i} castShadow position={[-1.75 + i * 0.5, 0, 0]} rotation={[0.18, 0, 0]}>
              <boxGeometry args={[0.5, 0.14, 1.92]} />
              <meshStandardMaterial color={stripeColors[i % 2]} roughness={0.58} />
            </mesh>
          ))}
        </group>

        {/* Awning support pillars */}
        <mesh castShadow position={[0.15, 1.25, 0.7]}>
          <cylinderGeometry args={[0.07, 0.08, 2.25, 10]} />
          <meshStandardMaterial color="#15172B" roughness={0.5} />
        </mesh>
        <mesh castShadow position={[3.35, 1.25, 0.7]}>
          <cylinderGeometry args={[0.07, 0.08, 2.25, 10]} />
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

        {/* Vintage station clock */}
        <group
          position={[0.6, 2.86, 1.0]}
          onClick={(e) => {
            e.stopPropagation();
            onSelectActor("clock");
          }}
        >
          <mesh castShadow rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.32, 0.32, 0.14, 22]} />
            <meshStandardMaterial color="#15172B" metalness={0.4} roughness={0.45} />
          </mesh>
          <mesh position={[0, 0, 0.075]}>
            <circleGeometry args={[0.26, 22]} />
            <meshBasicMaterial color="#FFF1D6" />
          </mesh>
          <mesh ref={minuteHandRef} position={[0, 0, 0.09]}>
            <boxGeometry args={[0.025, 0.2, 0.01]} />
            <meshBasicMaterial color="#E4414C" />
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
            <coneGeometry args={[0.21, 0.35, 18]} />
            <meshStandardMaterial color="#FFCA58" metalness={0.72} roughness={0.26} />
          </mesh>
        </group>

        {/* Vintage station bench + miniature painted luggage */}
        <group position={[1.9, 0.28, 1.05]}>
          <mesh castShadow position={[0, 0.26, 0]}>
            <boxGeometry args={[1.15, 0.09, 0.42]} />
            <meshStandardMaterial color="#2D6A4F" roughness={0.78} />
          </mesh>
          <mesh castShadow position={[0, 0.5, -0.17]}>
            <boxGeometry args={[1.15, 0.34, 0.07]} />
            <meshStandardMaterial color="#2D6A4F" roughness={0.78} />
          </mesh>
          <mesh position={[-0.45, 0.12, 0]}>
            <boxGeometry args={[0.08, 0.24, 0.34]} />
            <meshStandardMaterial color="#15172B" />
          </mesh>
          <mesh position={[0.45, 0.12, 0]}>
            <boxGeometry args={[0.08, 0.24, 0.34]} />
            <meshStandardMaterial color="#15172B" />
          </mesh>
        </group>
        {/* Two miniature suitcases */}
        <mesh castShadow position={[3.35, 0.45, 1.25]} rotation={[0, -0.25, 0]}>
          <boxGeometry args={[0.42, 0.32, 0.22]} />
          <meshStandardMaterial color="#E4414C" roughness={0.65} />
        </mesh>
        <mesh castShadow position={[3.68, 0.39, 1.15]} rotation={[0, 0.3, 0]}>
          <boxGeometry args={[0.3, 0.22, 0.18]} />
          <meshStandardMaterial color="#FFCA58" roughness={0.68} />
        </mesh>
      </group>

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
