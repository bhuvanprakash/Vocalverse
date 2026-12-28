"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { Color, type Group, type Mesh, type MeshStandardMaterial, type PointLight, type SpotLight, Vector3 } from "three";
import { vocalEngine } from "@/lib/audio/engine";
import type { Guest, SceneState } from "@/lib/director/scene";
import { settingOf, Surroundings } from "./built";
import { CastEnsemble } from "./cast";
import { Carriage } from "./carriage";
import { Country, LAMPS } from "./country";
import { Arcade } from "./facade";
import { Guests } from "./guests";
import { Drift, Mist } from "./nature";
import { heavenOf, OpenLight, Steady } from "./scenery";
import { Look } from "./look";
import {
  Bench, Box, ChaiStall, Curtain, Footlights, Ground, JOINT, LampPost, Livery, Locomotive, Merged, Rainfall, Rod, Shelter, Signal, StationBell, StationBoard, StationClock, Steam, Stuff, Track, Trunk,
} from "./props";
import { step } from "./paint";
import { closedStage, REVEAL_SECONDS, stagingAt } from "./staging";
import { Bird, Loudspeaker, Newspaper, SHOTS } from "./speakers";
import { THEME_PALETTES, type ThemePalette } from "./reveal";
import type { ActorId, ActorState, LightingTheme } from "@/lib/types";

const FLOORS = [0, 0.28];
const aim = new Vector3(), spot = new Vector3(), shotAim = new Vector3(), shotSpot = new Vector3(), up = new Vector3(0, 0.55, 0);

/** Night light: a cool moon, a warm theatre lamp and dark reflections with a few bright windows in them. */
export function NightLight({ palette, spot, far }: { palette: ThemePalette; /** The country lies behind it, so the air must be clear. */ far?: boolean; spot?: React.RefObject<SpotLight | null> }) {
  return (
    <>
      <color attach="background" args={[palette.bg]} />
<fog attach="fog" args={far ? [`#${new Color(palette.fog).lerp(new Color(heavenOf("night").low), 0.6).getHexString()}`, 24, 210] : [palette.fog, 13, 40]} />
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
  /** Whose moment it is before the reveal; the camera goes there. */
  focus?: () => ActorId | "door" | null;
  /** Somebody turning back into their object after the reveal, 0 to 1. The set closes round them as they go. */
  becoming?: () => { who: ActorId; amount: () => number; sky?: () => { rain: number; thunder: number } } | null;
  /** Replaces the Platform Zero ensemble, used by Studio. */
  cast?: React.ReactNode;
  selectedActor: ActorId | null;
  activeCaptionActor: ActorId | null;
  reducedMotion: boolean;
  onSelectActor: (id: ActorId) => void;
  onTickTransport: (dt: number) => void;
  /** Pieces of the set that somebody on stage is playing, so there are not two of them. */
  away?: ReadonlySet<ActorId | null>;
  /** What the director has changed about the stage. */
  scene?: SceneState;
  guestSpeaking?: string | null;
  onSelectGuest?: (g: Guest) => void;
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
  focus,
  becoming,
  cast,
  selectedActor,
  activeCaptionActor,
  reducedMotion,
  onSelectActor,
  onTickTransport,
  away,
  scene,
  guestSpeaking = null,
  onSelectGuest = () => {},
}: StationSceneProps) {
  const palette = THEME_PALETTES[lighting];
  // The painted night cloth is the station's own sky. Any other hour, or any other place, is built.
  const setting = useMemo(() => (scene?.place ? settingOf(scene.place, scene.sky, scene.weather) : null), [scene?.place, scene?.sky, scene?.weather]);
  const hour = setting || !scene?.sky || scene.sky === "night" ? null : scene.sky, airless = scene?.place === "moon" || scene?.place === "space" || scene?.place === "underwater";
  const mist = scene?.weather.includes("mist") ? 0.55 : (setting?.sky ?? hour) === "storm" ? 0.3 : scene?.place === "underwater" ? 0.6 : 0;
  const leftFacadeRef = useRef<Group>(null);
  const rightFacadeRef = useRef<Group>(null);
  const trainPropRef = useRef<Group>(null);
  const minuteHandRef = useRef<Mesh>(null);
  const signalLampRef = useRef<Mesh>(null);
  const actorsRef = useRef<ActorState[]>(actors);
  const captionActorRef = useRef<ActorId | null>(activeCaptionActor);
  const stage = useRef(closedStage());
  const steamRef = useRef<Group>(null), coachesRef = useRef<Group>(null), curtainRef = useRef<Group>(null), footRef = useRef<Group>(null);
  const boardRef = useRef<Group>(null);
  const trainFrontRef = useRef<Group>(null);
  const trainRearRef = useRef<Group>(null);
  const spotRef = useRef<SpotLight>(null);
  const seen = useRef(false);
  const turn = useRef<{ who: ActorId; on: number; far: number; rain: number; thunder: number }>({ who: "train", on: 0, far: 0, rain: 0, thunder: 0 });
  const castRef = useRef<Group>(null);
  const doorRef = useRef<Group>(null);
  const glowRef = useRef<PointLight>(null);
  const eye = useRef(new Vector3()), gaze = useRef(new Vector3());
  const closed = () => stage.current.open < 0.01;

  useEffect(() => {
    actorsRef.current = actors;
  }, [actors]);

  useEffect(() => {
    captionActorRef.current = activeCaptionActor;
  }, [activeCaptionActor]);

  const round = !setting || setting.round, wide = !setting;
  const light = setting?.sky ?? hour ?? "night", grade = light === "void" ? "#f4f6ff" : light === "night" ? palette.key : `#${new Color(palette.key).lerp(new Color("#ffffff"), 0.85).getHexString()}`;
  // New scenery is looked at from lower down, where its horizon and sky are. The lights are out while the camera moves.
  const view = setting ? `${scene!.place}` : hour ? "sky" : "", viewed = useRef("");

  useFrame(({ clock, camera, size, controls }, delta) => {
    const dt = Math.min(delta, 0.1);
    onTickTransport(dt);

    // The reveal runs on show time: pause freezes it, replay closes the set.
    const now = revealed && !reducedMotion ? becoming?.() ?? null : null, back = turn.current;
    if (now) back.who = now.who;
    back.on += ((now ? 1 : 0) - back.on) * (1 - Math.exp(-dt * 3));
    back.far += ((now?.amount() ?? 0) - back.far) * (1 - Math.exp(-dt * 6));
    const turning = back.on > 0.01, sky = now?.sky?.();
    back.rain = sky?.rain ?? (now?.who === "rain" ? back.far : 0);
    back.thunder = sky?.thunder ?? (turning && back.who === "thunder" ? back.far : 0);
    const since = turning ? 7.2 * (1 - back.far) ** 1.7 : revealed && reducedMotion ? REVEAL_SECONDS : revealSeconds();
    const s = stagingAt(since, stage.current);
    if (castRef.current) castRef.current.visible = s.open > 0.01;
    const flown = round ? s.open : 0;
    if (curtainRef.current) { curtainRef.current.position.y = flown * 7; curtainRef.current.visible = flown < 0.98; }
    if (footRef.current) { footRef.current.position.y = flown * -0.4; footRef.current.visible = flown < 0.98; }
    if (leftFacadeRef.current) leftFacadeRef.current.position.x = -s.open * 2.35;
    // The board flies up like stage scenery, so nobody is hidden behind it.
    if (boardRef.current) boardRef.current.position.set(1.7 + s.open * 0.45, 1.78 + s.open * 1.22, 1.45);
    if (rightFacadeRef.current) rightFacadeRef.current.position.x = s.open * 2.35;
    if (trainPropRef.current) trainPropRef.current.position.x = -2.5 + s.open * 1.5;
    const split = s.train * 0.52;
    if (trainFrontRef.current) trainFrontRef.current.position.x = split;
    if (steamRef.current) steamRef.current.position.x = split;
    if (trainRearRef.current) trainRearRef.current.position.x = -split;
    // The coaches are coupled on, so they go where the engine goes.
    if (coachesRef.current && trainPropRef.current && leftFacadeRef.current) coachesRef.current.position.x = leftFacadeRef.current.position.x + trainPropRef.current.position.x - split - 1.1;
    if (spotRef.current) spotRef.current.intensity = palette.spotIntensity * 1.6 * (1 + 1.6 * s.spot * (1 - s.camera));

    // Close on the station, then pull back to show who was making the noise. Afterwards the user owns the camera.
    if (cast ? !seen.current : since < REVEAL_SECONDS || !seen.current) {
      // Coming back from a replay: start from wherever the viewer had left the camera.
      if (seen.current) eye.current.copy(camera.position);
      seen.current = since >= REVEAL_SECONDS;
      const narrow = Math.min(1.75, Math.max(1, 1.5 / (size.width / size.height)));
      const c = turning ? 1 : s.camera;
      const who = turning || since > 0 ? null : focus?.() ?? null;
      const shot = who && (who === "door" ? size.width > size.height : !reducedMotion) ? SHOTS[who] : undefined;
      // On a phone the words are below the picture, so the station moves up.
      const low = who === "door" && !shot ? 2.1 : 0;
      if (shot) { aim.fromArray(shot.at); spot.fromArray(shot.from).sub(aim).multiplyScalar(narrow).add(aim); }
      else { aim.set(0, 0.95 + c * (round ? 0.75 : 0.35) - low, 0); spot.set(-c * (wide ? 2.6 : 0), 2.9 + c * (round ? 0.75 : 1.55), (9.4 + c * (wide ? 5 : 2.9)) * narrow); }
      if (turning) {
        // Closer and closer to the one who is changing.
        const near = SHOTS[back.who] ?? SHOTS.rain!, close = back.on * (0.4 + 0.6 * back.far);
        aim.lerp(shotAim.fromArray(near.at), close);
        spot.lerp(shotSpot.fromArray(near.from).sub(shotAim).multiplyScalar(narrow * (1.15 + 0.35 * (1 - back.far))).add(shotAim), close);
      }
      const k = seen.current || reducedMotion || !eye.current.z ? 1 : 1 - Math.exp(-dt * (since > 0 ? 5 : shot && who !== "door" ? 3.2 : 1.8));
      camera.position.copy(eye.current.lerp(spot, k));
      camera.lookAt(gaze.current.lerp(aim, k));
      (controls as unknown as { target: Vector3 } | null)?.target?.copy(gaze.current);
      if (glowRef.current) {
        const storm = turning && back.thunder > 0.01, loud = vocalEngine.levels.thunder ?? 0;
        glowRef.current.color.set(storm ? "#9db4ff" : "#ffd2a0");
        glowRef.current.distance = storm ? 40 : 5;
        // Lightning is over long before its thunder: only the crack is bright.
        if (storm) { glowRef.current.position.set(1.5, 6.5, 4.5); glowRef.current.intensity += (back.thunder * loud ** 3 * 230 - glowRef.current.intensity) * (1 - Math.exp(-dt * 16)); }
        const lit = shot && who !== "door";
        if (!storm) glowRef.current.intensity += ((lit ? 3 + (vocalEngine.levels[who as ActorId] ?? 0) * 7 : 0) - glowRef.current.intensity) * (1 - Math.exp(-dt * 6));
        if (lit) glowRef.current.position.lerpVectors(aim, spot, 0.45).add(up);
      }
    }

    else if (viewed.current !== view && controls) {
      viewed.current = view;
      const far = Math.min(1.75, Math.max(1, 1.5 / (size.width / size.height)));
      (controls as unknown as { target: Vector3 }).target.set(0, 1.7, 0);
      camera.position.set(wide ? -2.6 : 0, wide ? 3.65 : 2.75, (wide ? 14.4 : 11.9) * far);
    }

    // From behind, the camera keeps clear of the station building, or of the trees.
    if (controls && seen.current) {
      const orbit = controls as unknown as { minDistance: number; target: Vector3 }, dx = camera.position.x - orbit.target.x, dz = camera.position.z - orbit.target.z, flat = Math.hypot(dx, dz) || 1, near = cast ? 3 : 6.8;
      orbit.minDistance = near + ((wide ? 19 : 15) - near) * step(0.05, 0.75, -dz / flat);
    }

    const t = clock.getElapsedTime();
    if (!cast) vocalEngine.sampleMouthLevels(actorsRef.current, captionActorRef.current, t);

    const trainActor = actorsRef.current.find((a) => a.id === "train");
    const rainActor = actorsRef.current.find((a) => a.id === "rain");

    if (trainPropRef.current) {
      const trainLevel = vocalEngine.levels.train ?? 0;
      const chug = reducedMotion || trainActor?.mute ? 0 : Math.sin(t * 7.5) * 0.018 + trainLevel * 0.07;
      trainPropRef.current.position.y = 0.165 + chug * 0.35;
      if (!cast) trainPropRef.current.rotation.z = reducedMotion ? 0 : Math.sin(t * 19) * trainLevel * 0.008;
      // The engine speaks through its smokebox door, until its driver is seen.
      if (doorRef.current) doorRef.current.rotation.y += ((cast ? 0 : (1 - s.open) * Math.min(1, trainLevel * 1.5) * 0.95) - doorRef.current.rotation.y) * 0.45;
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

  const here = (id: ActorId) => (away?.has(id) ? 0.0001 : 1);
  const audible = (id: ActorId) => !reducedMotion && !(actorsRef.current.find((a) => a.id === id)?.mute ?? false);
  const pick = (id: ActorId) => (e: { stopPropagation(): void }) => {
    e.stopPropagation();
    onSelectActor(id);
  };

  return (
    <Steady.Provider value>
      {setting ? <OpenLight key={`${setting.sky}${setting.indoors}`} sky={setting.sky} palette={palette} indoors={setting.indoors} glow="natural" mist={mist} polished={false} />
        : hour ? <OpenLight key={hour} sky={hour} palette={palette} indoors={false} glow="natural" mist={mist} polished /> : <NightLight palette={palette} spot={spotRef} far />}
      {setting ? <Surroundings place={scene!.place!} setting={setting} still={reducedMotion} /> : <Country sky={hour ?? "night"} still={reducedMotion} />}
      {setting ? [-2.7, 2.7].map((x) => <pointLight key={x} position={[x, 2.2, -1.6]} color="#ffd9a8" intensity={setting.indoors ? 5 : 0} distance={8} decay={2} />) : <Merged><Arcade /></Merged>}
      {scene?.weather.map((k) => (k === "rain" ? null : k === "mist" ? <Mist key={k} color={(setting?.sky ?? hour ?? "night") === "night" ? "#5c6a90" : "#dfe6ea"} thick={1} still={reducedMotion} /> : <Drift key={k} of={k} still={reducedMotion} amount={1.4} />))}
      {scene && <Guests guests={scene.guests} speaking={guestSpeaking} view={view} still={reducedMotion} onSelect={onSelectGuest} />}
      <Merged>
        <Track z={2.65} />
        <group position={[4.95, 0.02, 1.98]} scale={0.8}><Signal lamp={signalLampRef} /></group>
      </Merged>
      {/* The theatre stays round the closed set. Out of doors it flies away in the reveal, and the world goes all the way round. */}
      <group ref={curtainRef}><Merged><Curtain /></Merged></group>
      <group ref={footRef}><Merged><Footlights /></Merged></group>
      {!setting && <Ground height={0} thick={0.7} size={[13.6, 8.2]} at={[0, 0]} color="#a09aa0" />}
      <Rainfall still={reducedMotion} floor={0.295} amount={() => (scene?.weather.includes("rain") ? 2.6 : scene?.weather.includes("snow") ? -0.8 : hour === "storm" ? 1.6 : 0) + (airless ? 0 : 1) * (actorsRef.current.find((a) => a.id === "rain")?.mute ? 0 : actorsRef.current.find((a) => a.id === "rain")?.density ?? 1) + (vocalEngine.levels.rain ?? 0) * (cast ? 0 : 2) + turn.current.rain * 2.4} />

      {cast ?? <CastEnsemble
        groupRef={castRef}
        actors={actors}
        selectedActor={selectedActor}
        onSelect={onSelectActor}
        stage={stage}
        reducedMotion={reducedMotion}
      />}

      {!cast && <><pointLight ref={glowRef} color="#ffd2a0" intensity={0} distance={5} decay={2} /><Newspaper still={reducedMotion} closed={closed} speaking={() => focus?.() === "wind"} onSelect={onSelectActor} /></>}

      {/* LEFT HALF of the station: slides away in the reveal */}
      <group ref={leftFacadeRef}><Livery.Provider value={scene?.paint ?? "#8A1A1E"}><Merged sig={scene?.paint ?? ""}>
        <Ground height={0.28} thick={0.28} size={[4.4, 2.6]} at={[-2.2, 0.6]} />
        <Box at={[-2.2, 0.275, 1.8]} size={[4.4, 0.03, 0.16]}><Stuff of="paint" tile={1.2} color="#D9A227" /></Box>
        <LampPost at={[-3.55, 0.28, 0.9]} />
        <group ref={trainPropRef} userData={JOINT} scale={here("train")} position={[-2.5, 0.165, 2.65]} onClick={pick("train")}>
          <Locomotive front={trainFrontRef} rear={trainRearRef} door={doorRef} />
          <group ref={steamRef}><Steam at={[1.16, 1.62, 0]} on={() => audible("train")} /></group>
        </group>
        <group userData={JOINT} scale={here("chai")} position={[-0.95, 0.28, 0.35]} onClick={pick("chai")}><ChaiStall talk={cast ? undefined : () => vocalEngine.levels.chai ?? 0} /></group>
      </Merged></Livery.Provider></group>

      {wide && !away?.has("train") && <group ref={coachesRef} position={[-3.6, 0, 2.65]}><Livery.Provider value={scene?.paint ?? "#8A1A1E"}><Merged sig={`${scene?.paint}${light}`}>
        {[0, 1, 2].map((i) => <group key={i} position={[-2.42 - i * 4.86, 0, 0]}><Carriage n={i} on={LAMPS[light] ?? 0} /></group>)}
      </Merged></Livery.Provider></group>}

      {/* RIGHT HALF */}
      <group ref={rightFacadeRef}><Merged>
        <Ground height={0.28} thick={0.28} size={[4.4, 2.6]} at={[2.2, 0.6]} />
        <Box at={[2.2, 0.275, 1.8]} size={[4.4, 0.03, 0.16]}><Stuff of="paint" tile={1.2} color="#D9A227" /></Box>
        <Shelter />
        <group ref={boardRef} userData={JOINT} position={[1.7, 1.78, 1.45]}><StationBoard /></group>
        <group userData={JOINT} scale={here("clock")} position={[0.6, 2.88, 1.15]} onClick={pick("clock")}><StationClock hand={minuteHandRef} /></group>
        <group userData={JOINT} scale={here("bell")} position={[3.12, 1.42, 1.2]} onClick={pick("bell")}>
          <StationBell />
          <Rod at={[0, 0.62, 0]} r={0.008} l={0.5} sides={6}><Stuff of="cloth" color="#b79a6a" /></Rod>
        </group>
        <group position={[2.35, 0.28, 0.75]}><Bench /></group>
        <Trunk at={[3.35, 0.45, 1.3]} size={[0.5, 0.33, 0.28]} turn={-0.25} color="#7c2f28" />
        <Trunk at={[3.88, 0.4, 1.05]} size={[0.36, 0.24, 0.22]} turn={0.3} color="#6d5a35" />
        <Trunk at={[3.37, 0.71, 1.29]} size={[0.36, 0.17, 0.22]} turn={-0.1} color="#3d4f56" />
      </Merged>
      {!cast && <><Loudspeaker still={reducedMotion} open={() => stage.current.open} onSelect={onSelectActor} /><Bird still={reducedMotion} closed={closed} onSelect={onSelectActor} /></>}
      </group>

      <Look floors={FLOORS} still={reducedMotion} aperture={setting ? 0.009 : revealed ? 0.007 : undefined} grade={grade} />
      <OrbitControls
        makeDefault
        enablePan={false}
        maxDistance={wide ? 28 : 22}
        minPolarAngle={Math.PI / 5}
        maxPolarAngle={Math.PI / 2.2}
        minAzimuthAngle={round ? -Infinity : -Math.PI / 3}
        maxAzimuthAngle={round ? Infinity : Math.PI / 3}
        target={[0, 1.3, 0]}
      />
    </Steady.Provider>
  );
}
