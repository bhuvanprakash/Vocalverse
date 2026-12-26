"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Object3D, Vector3, type Group, type PerspectiveCamera, type SpotLight } from "three";
import { player } from "@/lib/audio/player";
import { vocalEngine } from "@/lib/audio/engine";
import { speakerAt, xAt } from "@/lib/project/events";
import { clamp, X, Z, type Performer, type Project } from "@/lib/project/schema";

import { lookOf } from "@/lib/project/looks";
import { setAt } from "@/lib/project/world";
import { useShowStore } from "@/lib/store/show";
import type { ActorState } from "@/lib/types";
import { setStageCanvas } from "./tap";
import { VoiceActor } from "./cast";
import { headgearScale } from "./headgear";
import { Brass, Rod, Stuff } from "./props";
import { StationScene } from "./station";
import { BuiltSet } from "./built";
import { StreetSet, TheatreSet } from "./sets";

/** Project metres to stage units and back. */
const sx = (x: number) => x * 0.6;
const sz = (z: number) => ((z - Z.min) / (Z.max - Z.min)) * 5.2 - 2.9;
const px = (x: number) => clamp(Math.round((x / 0.6) * 10) / 10, X.min, X.max);
const pz = (z: number) => clamp(Math.round((((z + 2.9) / 5.2) * (Z.max - Z.min) + Z.min) * 10) / 10, Z.min, Z.max);

export interface StudioStageProps {
  project: Project;
  selected: string | null;
  reducedMotion: boolean;
  /** Let the camera turn to whoever is speaking. */
  follow: boolean;
  onSelect: (id: string | null) => void;
  onMove: (id: string, x: number, z: number) => void;
}

/** Where a performer has moved to at the playhead, or null when they are standing still. */
function walkingX(p: Project, id: string): number | null {
  if (!player.playing && player.position === 0) return null;
  const x = xAt(p, id, player.position);
  return x === p.performers.find((a) => a.id === id)?.x ? null : x;
}

const speakerNow = () => (player.playing && player.performing ? speakerAt(player.performing, player.position) : null);
/** Who is being heard right now. Re-renders only when that changes. */
function useSpeaker(): string | null {
  const [who, setWho] = useState<string | null>(null);
  useEffect(() => {
    let frame = 0;
    const look = () => { setWho(speakerNow()); frame = requestAnimationFrame(look); };
    look();
    return () => cancelAnimationFrame(frame);
  }, []);
  return who;
}

/** The time to read the set at. Changes only when the story moves, so the stage is not redrawn every frame. */
function useSetIndex(p: Project): number {
  const [at, setAtTime] = useState(0);
  const latest = useRef(p);
  latest.current = p;
  const moves = p.setChanges.length > 0;
  useEffect(() => {
    if (!moves) return setAtTime(0);
    let frame = 0;
    const tick = () => {
      const q = player.playing ? player.performing ?? latest.current : latest.current, t = player.position;
      setAtTime(Math.max(0, ...q.setChanges.flatMap((k) => { const s = q.clips.find((c) => c.id === k.clipId)?.start; return s !== undefined && s <= t + 0.01 ? [latest.current.clips.find((c) => c.id === k.clipId)?.start ?? 0] : []; })));
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [moves]);
  return at;
}

const WIDE = 36;
/** Metres of stage the picture shows from top to bottom when it is on one speaker. */
const CLOSE = 3.9;
/**
 * A follow spot on whoever is speaking, and a camera that turns and zooms to them and back again.
 * It moves the lens and the point being looked at, never the camera itself, so dragging the view still works while it follows.
 */
function Follow({ project, on, still }: { project: Project; on: boolean; still: boolean }) {
  const rig = useRef<Group>(null), light = useRef<SpotLight>(null);
  const aim = useMemo(() => new Object3D(), []);
  const home = useRef<Vector3 | null>(null);
  const goal = useRef(new Vector3());
  const latest = useRef(project);
  latest.current = project;
  useFrame(({ camera, controls }, dt) => {
    const id = speakerNow(), p = player.performing ?? latest.current;
    // Where they stand comes from the open project, so dragging someone who is speaking works too.
    const a = id ? latest.current.performers.find((k) => k.id === id) : undefined;
    const x = a ? sx(walkingX(p, a.id) ?? a.x) : 0, z = a ? sz(a.z) : 0;
    const ease = (speed: number) => (still ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * speed));
    if (rig.current && light.current) {
      if (a) {
        // A dark lamp jumps to the next speaker; a lit one swings.
        const k = light.current.intensity < 1 ? 1 : ease(7);
        rig.current.position.x += (x - rig.current.position.x) * k;
        rig.current.position.z += (z - rig.current.position.z) * k;
      }
      light.current.intensity += ((a ? 95 : 0) - light.current.intensity) * ease(5);
    }
    const target = (controls as unknown as { target?: Vector3 } | null)?.target, lens = camera as PerspectiveCamera;
    if (!target) return;
    const following = Boolean(a) && on && !still;
    if (following) home.current ??= target.clone();
    if (!home.current) return;
    target.lerp(following ? goal.current.set(x, 0.95, z) : home.current, ease(2.6));
    const close = Math.min(WIDE, Math.max(12, (2 * Math.atan(CLOSE / 2 / camera.position.distanceTo(target)) * 180) / Math.PI));
    lens.fov += ((following ? close : WIDE) - lens.fov) * ease(2.6);
    if (!following && target.distanceTo(home.current) < 0.004 && Math.abs(lens.fov - WIDE) < 0.03) {
      target.copy(home.current);
      lens.fov = WIDE;
      home.current = null;
    }
    lens.updateProjectionMatrix();
  });
  return (
    <group ref={rig}>
      <spotLight ref={light} position={[0.7, 5, 3]} angle={0.2} penumbra={0.55} color="#ffe9c4" intensity={0} distance={12} decay={2} target={aim} />
      <primitive object={aim} position={[0, 0.5, 0]} />
    </group>
  );
}

const spot = new Vector3();

/** Names over the performers. `Cast` moves them with the picture. */
function Names({ project, selected, tags }: { project: Project; selected: string | null; tags: React.RefObject<HTMLDivElement | null> }) {
  const speaker = useSpeaker();
  // A full stage has no room for ten labels; the cast list names everyone.
  const shown = project.performers.filter((a) => project.performers.length <= 5 || selected === a.id || speaker === a.id);
  return (
    <div ref={tags} className="pointer-events-none absolute inset-0 overflow-hidden">
      {shown.map((a) => (
        <span
          key={a.id} data-who={a.id} data-speaking={speaker === a.id || undefined}
          className={`absolute left-0 top-0 whitespace-nowrap rounded px-1.5 py-0.5 font-bold ${speaker === a.id ? "bg-[#54D6A5] text-sm text-[#15172B]" : `text-[10px] ${selected === a.id ? "bg-[#FFCA58] text-[#15172B]" : "bg-[#15172B]/75 text-[#FFF1D6]/85"}`}`}
        >{a.name}</span>
      ))}
    </div>
  );
}

function Cast({ project, selected, reducedMotion, follow, onSelect, onMove, tags }: StudioStageProps & { tags: React.RefObject<HTMLDivElement | null> }) {
  const speaker = useSpeaker();
  const [dragging, setDragging] = useState<string | null>(null);
  const controls = useThree((s) => s.controls) as { enabled: boolean } | null;
  const latest = useRef(project);
  latest.current = project;

  useEffect(() => {
    if (!dragging || !controls) return;
    controls.enabled = false;
    const drop = () => setDragging(null);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", drop);
    return () => {
      controls.enabled = true;
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", drop);
    };
  }, [dragging, controls]);

  useFrame(({ camera, size }) => {
    player.sampleLevels(vocalEngine.levels);
    for (const tag of tags.current?.children ?? []) {
      const a = latest.current.performers.find((k) => k.id === (tag as HTMLElement).dataset.who);
      if (!a) continue;
      const x = walkingX(player.playing ? player.performing ?? latest.current : latest.current, a.id) ?? a.x;
      const as = a.body ? null : lookOf(a);
      spot.set(sx(x), as && headgearScale(as) > 1 ? 1.95 : 1.42, sz(a.z)).project(camera);
      (tag as HTMLElement).style.transform = `translate(-50%, -50%) translate(${((spot.x + 1) * size.width) / 2}px, ${((1 - spot.y) * size.height) / 2}px)`;
    }
  });

  return (
    <>
      <Follow project={project} on={follow && !dragging} still={reducedMotion} />
      {dragging && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.45, 0]}
          visible={false}
          onPointerMove={(e) => {
            e.stopPropagation();
            onMove(dragging, px(e.point.x), pz(e.point.z));
          }}
        >
          <planeGeometry args={[40, 40]} />
        </mesh>
      )}
      {project.performers.map((a, i) => (
          <VoiceActor
            key={a.id} id={a.id} body={a.body} dressed={lookOf(a)} position={[sx(a.x), 0.42, sz(a.z)]} color={a.color} selected={selected === a.id} muted={a.mute} speaking={speaker === a.id} soloed={a.solo}
            role={a.emotion} phase={i * 1.3} scale={a.body === "rain" ? 0.8 : 0.92} micScale={a.body === "thunder" ? 1.9 : 1} bowTie={a.emotion === "proud"}
            walk={() => {
              // While playing, follow the scene with its events carried out, so bodies move with the sound.
              const x = walkingX(player.playing ? player.performing ?? latest.current : latest.current, a.id);
              return x === null ? null : sx(x);
            }}
            onSelect={onSelect} onDragStart={setDragging} reducedMotion={reducedMotion}
          />
      ))}
      <Listener x={project.listener.x} z={project.listener.z} onDragStart={() => setDragging("listener")} />
    </>
  );
}

/** You: a pair of headphones on a stand. Drag it to hear the scene from somewhere else. */
function Listener({ x, z, onDragStart }: { x: number; z: number; onDragStart: () => void }) {
  return (
    <group position={[sx(x), 0.1, sz(Math.min(z, Z.max)) + 0.75]} onPointerDown={(e) => { e.stopPropagation(); onDragStart(); }}>
      {/* A pair of headphones on a brass stand: this is where the audience hears from. */}
      <Rod at={[0, -0.08, 0]} r={0.13} r2={0.11} l={0.035}><Brass /></Rod>
      <Rod at={[0, 0.24, 0]} r={0.012} l={0.62}><Brass /></Rod>
      <mesh castShadow position={[0, 0.42, 0]}>
        <torusGeometry args={[0.17, 0.02, 12, 36, Math.PI]} />
        <Stuff of="cloth" color="#54D6A5" />
      </mesh>
      {[-1, 1].map((d) => (
        <group key={d} position={[d * 0.17, 0.4, 0]} rotation={[0, 0, Math.PI / 2]}>
          <Rod r={0.08} l={0.045}><Stuff of="paint" color="#54D6A5" clearcoat={0.5} /></Rod>
          <mesh castShadow position={[0, d * 0.03, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.056, 0.024, 12, 28]} /><Stuff of="cloth" color="#2a2622" /></mesh>
        </group>
      ))}
    </group>
  );
}

/** Pulls back far enough that a tall phone screen still shows the whole stage. */
function Framing() {
  const { camera, size } = useThree();
  useEffect(() => {
    const k = Math.min(1.7, Math.max(1, 1.55 / (size.width / size.height)));
    camera.position.set(0, 4.4 * Math.min(1.2, k), 11.4 * k);
  }, [camera, size.width, size.height]);
  return null;
}

/** Top-down plan of the stage. Used without WebGL, and works with a keyboard. */
export function StagePlan({ project, selected, onSelect, onMove }: StudioStageProps) {
  const speaker = useSpeaker();
  const box = useRef<SVGSVGElement>(null);
  const drag = useRef<string | null>(null);
  const W = X.max - X.min;
  const H = Z.max - Z.min;
  const point = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return [clamp(((e.clientX - r.left) / r.width) * W + X.min, X.min, X.max), clamp(((e.clientY - r.top) / r.height) * H + Z.min, Z.min, Z.max)].map((n) => Math.round(n * 10) / 10);
  };
  const dot = (a: Pick<Performer, "id" | "name" | "x" | "z" | "color">, isSelected: boolean) => (
    <g
      key={a.id} transform={`translate(${a.x - X.min} ${a.z - Z.min})`} tabIndex={0} role="button" aria-label={`${a.name}, position ${a.x}, ${a.z}. Arrow keys move.`}
      className="cursor-grab outline-none focus-visible:[&>circle]:stroke-[#FFF1D6]"
      onPointerDown={(e) => {
        drag.current = a.id;
        onSelect(a.id === "listener" ? null : a.id);
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (drag.current !== a.id) return;
        const [x, z] = point(e);
        onMove(a.id, x, z);
      }}
      onPointerUp={() => { drag.current = null; }}
      onKeyDown={(e) => {
        const step = { ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5] }[e.key];
        if (!step) return;
        e.preventDefault();
        e.stopPropagation();
        onMove(a.id, clamp(a.x + step[0], X.min, X.max), clamp(a.z + step[1], Z.min, Z.max));
      }}
    >
      <circle r={speaker === a.id ? 0.62 : 0.48} fill={a.color} stroke={speaker === a.id ? "#54D6A5" : isSelected ? "#FFCA58" : "#15172B"} strokeWidth={speaker === a.id ? 0.2 : 0.12} />
      <text y={1.05} textAnchor="middle" fontSize={0.5} fontWeight={700} fill="#FFF1D6">{a.name}</text>
    </g>
  );
  return (
    <svg ref={box} viewBox={`0 0 ${W} ${H}`} className="h-full w-full touch-none bg-[#1C2040]" role="group" aria-label="Stage plan from above">
      <rect width={W} height={H} fill="none" stroke="#FFCA58" strokeWidth={0.06} />
      {[2, 4, 6].map((r) => <circle key={r} cx={project.listener.x - X.min} cy={project.listener.z - Z.min} r={r} fill="none" stroke="#54D6A5" strokeOpacity={0.25} strokeWidth={0.04} />)}
      {dot({ id: "listener", name: "You", x: project.listener.x, z: Math.min(project.listener.z, Z.max), color: "#54D6A5" }, false)}
      {project.performers.map((a) => dot(a, selected === a.id))}
    </svg>
  );
}

const never = () => {};
const revealed = () => 99;

export default function StudioStage(props: StudioStageProps) {
  const { project, reducedMotion } = props;
  const seed = useShowStore((s) => s.actors);
  const [webgl, setWebgl] = useState(true);
  const tags = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const c = document.createElement("canvas");
    setWebgl(Boolean(c.getContext("webgl2") ?? c.getContext("webgl")));
  }, []);
  if (!webgl) return <StagePlan {...props} />;

  return <Staged {...props} tags={tags} seed={seed} />;
}

/** The set for this moment of the story, and everyone on it. */
function Staged({ tags, seed, ...props }: StudioStageProps & { tags: React.RefObject<HTMLDivElement | null>; seed: ActorState[] }) {
  const { reducedMotion } = props;
  const at = useSetIndex(props.project);
  const project = useMemo(() => ({ ...props.project, ...setAt(props.project, at) }), [props.project, at]);
  const cast = <Cast {...props} tags={tags} />;
  // The station set reacts to its train and rain, so it needs to know how those two are doing.
  const actors = seed.map((a) => {
    const p = project.performers.find((q) => q.body === a.id);
    return p ? { ...a, mute: p.mute, density: p.density } : { ...a, mute: true };
  });
  const rain = project.performers.find((p) => p.body === "rain");
  return (
    <div className="relative h-full w-full">
    <Canvas shadows="soft" camera={{ position: [0, 4.4, 11.4], fov: 36 }} dpr={[1, 1.25]} gl={{ antialias: true, toneMapping: 4, toneMappingExposure: 1.12 }} onCreated={({ gl }) => setStageCanvas(gl.domElement)} onPointerMissed={() => props.onSelect(null)}>
      {project.environment === "station" ? (
        <StationScene
          actors={actors} lighting={project.lighting} revealed revealSeconds={revealed} cast={cast} selectedActor={null} activeCaptionActor={null}
          reducedMotion={reducedMotion} onSelectActor={never} onTickTransport={never}
        />
      ) : project.environment === "street" ? (
        <StreetSet lighting={project.lighting} rain={rain && !rain.mute ? rain.density : 0} still={reducedMotion}>{cast}</StreetSet>
      ) : project.environment === "built" && project.world ? (
        <BuiltSet world={project.world} lighting={project.lighting} rain={rain && !rain.mute ? rain.density : 0} still={reducedMotion}>{cast}</BuiltSet>
      ) : (
        <TheatreSet lighting={project.lighting} still={reducedMotion}>{cast}</TheatreSet>
      )}
      {project.environment !== "station" && <Framing />}
    </Canvas>
    <Names project={project} selected={props.selected} tags={tags} />
    </div>
  );
}

