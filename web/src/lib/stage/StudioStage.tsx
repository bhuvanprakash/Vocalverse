"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { player } from "@/lib/audio/player";
import { vocalEngine } from "@/lib/audio/engine";
import { clamp, X, Z, type Performer, type Project } from "@/lib/project/schema";

import { useShowStore } from "@/lib/store/show";
import { VoiceActor } from "./cast";
import { StationScene } from "./station";
import { StreetSet, TheatreSet } from "./sets";
import { createClayBumpTexture } from "./textures";

/** Project metres to stage units and back. */
const sx = (x: number) => x * 0.6;
const sz = (z: number) => ((z - Z.min) / (Z.max - Z.min)) * 5.2 - 2.9;
const px = (x: number) => clamp(Math.round((x / 0.6) * 10) / 10, X.min, X.max);
const pz = (z: number) => clamp(Math.round((((z + 2.9) / 5.2) * (Z.max - Z.min) + Z.min) * 10) / 10, Z.min, Z.max);

export interface StudioStageProps {
  project: Project;
  selected: string | null;
  reducedMotion: boolean;
  onSelect: (id: string | null) => void;
  onMove: (id: string, x: number, z: number) => void;
}

/** Where a performer has walked to at the playhead, or null when they are standing still. */
function walkingX(p: Project, id: string): number | null {
  if (!player.playing && player.position === 0) return null;
  const t = player.position;
  const c = p.clips.find((k) => k.performerId === id && k.moveToX !== null && t >= k.start && t <= k.start + k.duration);
  const from = p.performers.find((a) => a.id === id);
  if (!c || c.moveToX === null || !from) return null;
  return from.x + (c.moveToX - from.x) * ((t - c.start) / c.duration);
}

function Cast({ project, selected, reducedMotion, onSelect, onMove }: StudioStageProps) {
  const bump = useMemo(() => createClayBumpTexture(), []);
  useEffect(() => () => bump.dispose(), [bump]);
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

  useFrame(() => player.sampleLevels(vocalEngine.levels));

  return (
    <>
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
        <React.Fragment key={a.id}>
          <VoiceActor
            id={a.id} body={a.body} position={[sx(a.x), 0.42, sz(a.z)]} color={a.color} selected={selected === a.id} muted={a.mute} soloed={a.solo}
            role={a.emotion} phase={i * 1.3} scale={a.body === "rain" ? 0.8 : 0.92} micScale={a.body === "thunder" ? 1.9 : 1} bowTie={a.emotion === "proud"}
            walk={() => {
              const x = walkingX(latest.current, a.id);
              return x === null ? null : sx(x);
            }}
            clayBump={bump} onSelect={onSelect} onDragStart={setDragging} reducedMotion={reducedMotion}
          />
          {/* A full stage has no room for ten labels; the cast list names everyone. */}
          {(project.performers.length <= 5 || selected === a.id) && <Html position={[sx(a.x), 1.42, sz(a.z)]} center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
            <span className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-bold ${selected === a.id ? "bg-[#FFCA58] text-[#15172B]" : "bg-[#15172B]/75 text-[#FFF1D6]/85"}`}>
              {a.name}
            </span>
          </Html>}
        </React.Fragment>
      ))}
      <Listener x={project.listener.x} z={project.listener.z} onDragStart={() => setDragging("listener")} />
    </>
  );
}

/** You: a pair of headphones on a stand. Drag it to hear the scene from somewhere else. */
function Listener({ x, z, onDragStart }: { x: number; z: number; onDragStart: () => void }) {
  return (
    <group position={[sx(x), 0.1, sz(Math.min(z, Z.max)) + 0.75]} onPointerDown={(e) => { e.stopPropagation(); onDragStart(); }}>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.03, 0.12, 0.4, 14]} />
        <meshStandardMaterial color="#54D6A5" />
      </mesh>
      <mesh position={[0, 0.44, 0]}>
        <torusGeometry args={[0.17, 0.028, 10, 26, Math.PI]} />
        <meshStandardMaterial color="#54D6A5" />
      </mesh>
      {[-0.17, 0.17].map((dx) => (
        <mesh key={dx} position={[dx, 0.42, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.075, 0.075, 0.06, 16]} />
          <meshStandardMaterial color="#54D6A5" />
        </mesh>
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
      <circle r={0.48} fill={a.color} stroke={isSelected ? "#FFCA58" : "#15172B"} strokeWidth={0.12} />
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
  useEffect(() => {
    const c = document.createElement("canvas");
    setWebgl(Boolean(c.getContext("webgl2") ?? c.getContext("webgl")));
  }, []);
  if (!webgl) return <StagePlan {...props} />;

  const cast = <Cast {...props} />;
  // The station set reacts to its train and rain, so it needs to know how those two are doing.
  const actors = seed.map((a) => {
    const p = project.performers.find((q) => q.body === a.id);
    return p ? { ...a, mute: p.mute, density: p.density } : { ...a, mute: true };
  });
  const rain = project.performers.find((p) => p.body === "rain");
  return (
    <Canvas shadows="soft" camera={{ position: [0, 4.4, 11.4], fov: 36 }} dpr={[1, 1.75]} gl={{ antialias: true, toneMapping: 4, toneMappingExposure: 1.12 }} onPointerMissed={() => props.onSelect(null)}>
      {project.environment === "station" ? (
        <StationScene
          actors={actors} lighting={project.lighting} revealed revealSeconds={revealed} cast={cast} selectedActor={null} activeCaptionActor={null}
          reducedMotion={reducedMotion} onSelectActor={never} onTickTransport={never}
        />
      ) : project.environment === "street" ? (
        <StreetSet lighting={project.lighting} rain={rain && !rain.mute ? rain.density : 0} still={reducedMotion}>{cast}</StreetSet>
      ) : (
        <TheatreSet lighting={project.lighting} still={reducedMotion}>{cast}</TheatreSet>
      )}
      {project.environment !== "station" && <Framing />}
    </Canvas>
  );
}

