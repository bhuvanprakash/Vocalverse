"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Object3D, Vector3, type Group, type PointLight, type SpotLight } from "three";
import { player } from "@/lib/audio/player";
import { vocalEngine } from "@/lib/audio/engine";
import { lineAt, speakerAt, unvoiced, xAt } from "@/lib/project/events";
import { clamp, X, Z, type Performer, type Project } from "@/lib/project/schema";

import { focusClipAt } from "@/lib/project/shots";
import { lookOf } from "@/lib/project/looks";
import { setAt } from "@/lib/project/world";
import { useShowStore } from "@/lib/store/show";
import type { ActorState } from "@/lib/types";
import { setStageCanvas } from "./tap";
import { VoiceActor } from "./cast";
import { revealed as outAt, revealing, revealSeconds, tryShot, turnAt, useCurtain, useShot } from "./curtain";
import { setFilm } from "./look";
import { headgearScale } from "./headgear";
import { Burst, GLOWS, Living } from "./living";
import { Brass, Rod, Stuff } from "./props";
import { StationScene } from "./station";
import { BuiltSet, viewOf } from "./built";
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

const speakerNow = () => (player.playing && player.performing ? speakerAt(player.performing, player.position, unvoiced(player.performing)) : null);
const lineNow = () => (player.playing && player.performing ? lineAt(player.performing, player.position, unvoiced(player.performing))?.text ?? null : null);
/** Something about this moment of the playback. Re-renders only when it changes. */
function useNow(now: () => string | null): string | null {
  const [who, setWho] = useState<string | null>(null);
  useEffect(() => {
    let frame = 0;
    const look = () => { setWho(now()); frame = requestAnimationFrame(look); };
    look();
    return () => cancelAnimationFrame(frame);
  }, [now]);
  return who;
}
const useSpeaker = () => useNow(speakerNow);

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

/** Somebody whose thing stands on a table comes out in front of the table. */
const BESIDE = 0.95;
type Mark = { x: number; z: number; /** How much room it takes. */ r?: number };
/** The railway runs along the front of the station. */
const RAIL = 2.65;
const markOf = (p: Project, a: Performer): Mark => ({ x: sx(walkingX(p, a.id) ?? a.x), z: p.environment === "station" && a.body === "train" && !useCurtain.getState().open ? RAIL : sz(a.z) });
/** The station's platforms are higher than the ground between them. */
const floorAt = (p: Project, { x, z }: Mark) => (p.environment === "station" && Math.abs(x) > 2.35 && z > -0.7 && z < 1.9 ? 0.28 : 0);

/** What somebody blocks: a spot, or the whole length of a locomotive. */
const blocks = (p: Project, a: Performer): Mark[] => {
  const at = markOf(p, a);
  return at.z === RAIL ? [-1.4, -0.7, 0, 0.7, 1.4].map((d) => ({ x: at.x + d, z: RAIL, r: 1.15 })) : [at];
};

/** Which side to film somebody from: where nobody stands in the way, and not the same side twice running. */
function sideFor(subject: Mark, others: Mark[], last: number, back: number): number {
  let best = 0, least = Infinity;
  for (const angle of [-0.95, -0.62, -0.32, 0.32, 0.62, 0.95, 0]) {
    let cost = Math.abs(angle) * 0.25 + (Math.abs(angle - last) < 0.4 ? 0.35 : 0) + (angle === 0 ? 0.3 : 0);
    // Turning inwards keeps the set in the picture instead of its edge.
    if (subject.x * angle > 0) cost += Math.abs(subject.x) * 0.18;
    for (const o of others) for (let d = 0.7; d < back + 0.6; d += 0.4) {
      const gap = Math.hypot(subject.x + Math.sin(angle) * d - o.x, subject.z + Math.cos(angle) * d - o.z);
      const r = o.r ?? 0.75;
      if (gap < r) cost += (r - gap) * 2;
    }
    if (cost < least) { least = cost; best = angle; }
  }
  return best;
}

/**
 * A follow spot on whoever is speaking, and a camera that goes to them, films them from a clear side and comes back when it is over.
 * Taking hold of the view hands it back to the user until the scene is played again.
 */
function Follow({ project, on, still, dragging }: { project: Project; on: boolean; still: boolean; dragging: boolean }) {
  const rig = useRef<Group>(null), light = useRef<SpotLight>(null), glow = useRef<PointLight>(null);
  const aim = useMemo(() => new Object3D(), []), wash = useMemo(() => new Object3D(), []);
  const home = useRef<{ eye: Vector3; gaze: Vector3 } | null>(null);
  const eye = useRef(new Vector3()), gaze = useRef(new Vector3()), to = useRef(new Vector3()), at = useRef(new Vector3());
  const shot = useRef<{ key: string | null; angle: number; near: number; other: Mark | null }>({ key: null, angle: 0, near: 0, other: null });
  const before = useRef<string | null>(null), spoke = useRef<string | null>(null), began = useRef(0);
  const grabbed = useRef(false), yielded = useRef(false);
  const latest = useRef(project);
  latest.current = project;
  const controls = useThree((s) => s.controls) as unknown as { target: Vector3; addEventListener(k: string, f: () => void): void; removeEventListener(k: string, f: () => void): void } | null;
  useEffect(() => {
    if (!controls) return;
    const grab = () => { grabbed.current = true; tryShot(null); };
    controls.addEventListener("start", grab);
    return () => controls.removeEventListener("start", grab);
  }, [controls]);
  useFrame(({ camera, size, clock }, dt) => {
    const p = latest.current, n = p.performers.length, showing = still ? null : revealing(n);
    const playing = player.playing && player.performing;
    const order = [...p.performers].sort((a, b) => a.x - b.x);
    const trying = !playing && showing === null ? useShot.getState().clipId : null;
    const line = showing !== null ? null : playing ? focusClipAt(playing, player.position, unvoiced(playing)) : trying ? p.clips.find((c) => c.id === trying) ?? null : null;
    const id = showing !== null ? order[turnAt(showing, n)]?.id : line?.performerId ?? null;
    if (id && id !== spoke.current) { before.current = spoke.current; spoke.current = id; }
    // Where they stand comes from the open project, so dragging someone who is speaking works too.
    const a = id ? p.performers.find((k) => k.id === id) : undefined;
    const mark = a && markOf(p, a), ease = (speed: number) => (still ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * speed));
    if (rig.current && light.current && glow.current) {
      if (mark) {
        // A dark lamp jumps to the next speaker; a lit one swings.
        const k = light.current.intensity < 1 ? 1 : ease(7);
        rig.current.position.x += (mark.x - rig.current.position.x) * k;
        rig.current.position.z += (mark.z - rig.current.position.z) * k;
      }
      light.current.intensity += ((a ? 62 : 0) - light.current.intensity) * ease(5);
      // The thing itself lights what is round it, in its own colour, as loudly as it talks.
      const own = a && !useCurtain.getState().open ? GLOWS[a.id] : undefined, v = a ? vocalEngine.levels[a.id] ?? 0 : 0;
      glow.current.color.set(own?.color ?? "#ffd2a0");
      glow.current.intensity += ((a && showing === null ? 0.5 + v * Math.min(4, own?.power ?? 2.5) * 0.75 : 0) - glow.current.intensity) * ease(9);
    }
    if (!controls || dragging) { grabbed.current = false; return; }
    if (grabbed.current) { grabbed.current = false; if (home.current) { home.current = null; yielded.current = true; } }
    if (!playing && showing === null) yielded.current = false;
    if (yielded.current) return;
    const following = Boolean(mark) && showing === null && on && !still;
    if (following || showing !== null) home.current ??= (eye.current.copy(camera.position), gaze.current.copy(controls.target), { eye: camera.position.clone(), gaze: controls.target.clone() });
    if (!home.current) return;
    if (following && mark && a && line) {
      const narrow = Math.min(1.7, Math.max(1, 1.45 / (size.width / size.height))), big = a.body === "train" && p.environment === "station" && !useCurtain.getState().open;
      const kind = line.shot, key = kind === "auto" ? a.id : `${line.id}:${kind}`, fresh = shot.current.key !== key;
      if (fresh) {
        const back = (big ? 4.6 : 3.55) * { auto: 1, close: big ? 0.72 : 0.62, wide: 1, low: 0.86, high: 1.05, two: 1, circle: 0.95 }[kind];
        // Two together: whoever was heard before, or else whoever stands nearest.
        const mate = kind !== "two" ? undefined : p.performers.find((o) => o.id === before.current && o.id !== a.id) ?? p.performers.filter((o) => o.id !== a.id).sort((l, r) => Math.abs(l.x - a.x) - Math.abs(r.x - a.x))[0];
        began.current = clock.elapsedTime;
        shot.current = { key, other: mate ? markOf(p, mate) : null, near: back * Math.max(0.85, a.size), angle: big ? 0.55 : sideFor(mark, [{ x: sx(p.listener.x), z: sz(p.listener.z) }, ...p.performers.filter((o) => o.id !== a.id).flatMap((o) => blocks(p, o))], shot.current.angle, back * narrow) };
      }
      const { angle, near, other } = shot.current, things = !useCurtain.getState().open, lift = floorAt(p, mark) + (things ? a.up - (a.up ? 0.45 : 0) + (a.size - 1) * 0.55 : 0);
      at.current.set(mark.x, lift + (useCurtain.getState().open ? 0.78 : 0.72) + (narrow - 1) * 1.1, mark.z);
      // A shot is never quite still: it leans in while the line is spoken, and breathes as if somebody held the camera.
      const gone = clamp(playing ? (player.position - line.start) / line.duration : (clock.elapsedTime - began.current) / 5, 0, 1), breath = clock.elapsedTime;
      const turn = kind === "circle" ? (angle < 0 ? -1 : 1) * (0.85 - 1.7 * gone) : angle, far = near * narrow * (kind === "circle" ? 1 : 1.03 - 0.1 * gone);
      if (kind === "wide") {
        at.current.copy(home.current.gaze);
        to.current.copy(home.current.eye).lerp(at.current, 0.05 + 0.09 * gone);
      } else {
        const rise = { auto: 1.42, close: 1.08, wide: 0, low: 0.34, high: 3.5, two: 1.5, circle: 1.35 }[kind];
        let cx = mark.x, cz = mark.z, back = far;
        if (other) {
          // Far enough back that both of them fit in the picture.
          cx = (mark.x + other.x) / 2;
          cz = (mark.z + other.z) / 2;
          back = Math.min(9, far * 0.7 + Math.hypot(mark.x - other.x, mark.z - other.z) * 1.15 * narrow);
          at.current.set(cx, at.current.y, cz);
        }
        if (kind === "low") at.current.y += 0.32;
        const lean = other ? clamp(turn, -0.3, 0.3) : turn;
        to.current.set(cx + Math.sin(lean) * back, lift + rise, cz + Math.cos(lean) * back);
      }
      to.current.x += Math.sin(breath * 0.7) * 0.022;
      to.current.y += Math.sin(breath * 0.93 + 1) * 0.016;
      if (fresh && p.picture.cuts) { eye.current.copy(to.current); gaze.current.copy(at.current); }
    } else {
      shot.current.key = null;
      at.current.copy(home.current.gaze);
      to.current.copy(home.current.eye);
      // The reveal starts close on the stage and backs away as it fills with people.
      if (showing !== null) to.current.lerp(at.current, 0.24 * (1 - Math.min(1, showing / revealSeconds(n))));
    }
    const k = ease(following ? 3 : 2.3);
    eye.current.lerp(to.current, k);
    gaze.current.lerp(at.current, k * (following ? 1.12 : 1));
    if (!following && showing === null && eye.current.distanceTo(home.current.eye) < 0.006 && gaze.current.distanceTo(home.current.gaze) < 0.006) {
      eye.current.copy(home.current.eye);
      gaze.current.copy(home.current.gaze);
      home.current = null;
    }
    camera.position.copy(eye.current);
    controls.target.copy(gaze.current);
    camera.lookAt(gaze.current);
  });
  return (
    <>
    {/* A wash over where people stand, so nobody waits in the dark. */}
    <spotLight position={[0, 5.6, 8.4]} angle={0.5} penumbra={1} color="#ffe6cc" intensity={70} distance={17} decay={1.6} target={wash} />
    <primitive object={wash} position={[0, 0.7, 0]} />
    <group ref={rig}>
      <spotLight ref={light} position={[0.7, 5, 3]} angle={0.2} penumbra={0.55} color="#ffe9c4" intensity={0} distance={12} decay={2} target={aim} />
      <pointLight ref={glow} position={[0.2, 1.35, 1.5]} intensity={0} distance={4} decay={2} />
      <primitive object={aim} position={[0, 0.5, 0]} />
    </group>
    </>
  );
}

const spot = new Vector3();

/** Names over the performers. `Cast` moves them with the picture. */
function Names({ project, selected, tags }: { project: Project; selected: string | null; tags: React.RefObject<HTMLDivElement | null> }) {
  const speaker = useSpeaker(), line = useNow(lineNow);
  // A full stage has no room for ten labels; the cast list names everyone.
  const clean = useShot((s) => s.clean);
  const shown = project.performers.filter((a) => (clean ? speaker === a.id : project.performers.length <= 5 || selected === a.id || speaker === a.id));
  return (
    <>
    <div ref={tags} className="pointer-events-none absolute inset-0 overflow-hidden">
      {shown.map((a) => (
        <span
          key={a.id} data-who={a.id} data-speaking={speaker === a.id || undefined}
          className={`absolute left-0 top-0 whitespace-nowrap rounded px-1.5 py-0.5 font-bold ${speaker === a.id ? "bg-[#54D6A5] text-sm text-[#15172B]" : `text-[11px] ${selected === a.id ? "bg-[#FFCA58] text-[#15172B]" : "bg-[#15172B]/75 text-[#FFF1D6]/85"}`}`}
        >{a.name}</span>
      ))}
    </div>
    {line && <p className="stage-caption pointer-events-none absolute inset-x-3 bottom-16 z-10 text-center">{unvoiced(project) && <span className="mb-1 block text-xs text-[#FFF1D6]/75 [text-shadow:0_1px_3px_#000]">Read-through. No voices yet.</span>}<span lang="hi" className="inline-block max-w-xl rounded bg-[#15172B]/85 px-3 py-1.5 text-base text-[#FFF1D6]">{line}</span></p>}
    </>
  );
}

function Cast({ project, selected, reducedMotion, follow, onSelect, onMove, tags }: StudioStageProps & { tags: React.RefObject<HTMLDivElement | null> }) {
  const speaker = useSpeaker(), partner = useRef<string | null>(null), heard = useRef<string | null>(null);
  if (speaker && speaker !== heard.current) { partner.current = heard.current; heard.current = speaker; }
  const [dragging, setDragging] = useState<string | null>(null);
  const controls = useThree((s) => s.controls) as { enabled: boolean } | null;
  const latest = useRef(project);
  latest.current = project;
  const n = project.performers.length;
  const turns = useMemo(() => new Map([...project.performers].sort((a, b) => a.x - b.x).map((a, i) => [a.id, i])), [project.performers]);
  const out = (id: string) => outAt(turns.get(id) ?? 0, n, reducedMotion);
  const open = useCurtain((c) => c.open);
  // The people are made ready behind the scenes once the set is up, so the reveal does not have to wait for them.
  const [ready, setReady] = useState(false);
  useEffect(() => { const t = setTimeout(() => setReady(true), 1800); return () => clearTimeout(t); }, []);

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
    const placed: { x: number; y: number; w: number }[] = [];
    for (const tag of tags.current?.children ?? []) {
      const a = latest.current.performers.find((k) => k.id === (tag as HTMLElement).dataset.who);
      if (!a) continue;
      const as = a.body ? null : lookOf(a), k = out(a.id), at = markOf(latest.current, a);
      const thing = a.body === "train" && latest.current.environment === "station" ? 2 : (a.up ? 1.25 : 1.62) * Math.max(0.75, a.size) + a.up;
      spot.set(at.x, floorAt(latest.current, at) + thing + ((as && headgearScale(as) > 1 ? 1.95 : 1.42) - thing) * k, at.z + (a.up ? BESIDE * k : 0)).project(camera);
      // Two people standing close together would write their names on top of each other, so the later one moves up.
      const tx = ((spot.x + 1) * size.width) / 2, w = (tag as HTMLElement).offsetWidth;
      let ty = ((1 - spot.y) * size.height) / 2;
      for (let i = 0; i < placed.length; i += 1) if (Math.abs(placed[i].x - tx) < (placed[i].w + w) / 2 + 4 && Math.abs(placed[i].y - ty) < 21) { ty = placed[i].y - 22; i = -1; }
      placed.push({ x: tx, y: ty, w });
      (tag as HTMLElement).style.transform = `translate(-50%, -50%) translate(${tx}px, ${ty}px)`;
    }
  });

  return (
    <>
      <Follow project={project} on={follow} dragging={dragging !== null} still={reducedMotion} />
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
      {project.performers.map((a, i) => {
        // While playing, follow the scene with its events carried out, so bodies move with the sound.
        const walk = () => { const x = walkingX(player.playing ? player.performing ?? latest.current : latest.current, a.id); return x === null ? null : sx(x); };
        const rails = a.body === "train" && project.environment === "station", x = sx(a.x), z = sz(a.z), y = floorAt(project, { x, z });
        // Everyone turns to whoever is talking, and the one who talks turns a little to the one who spoke before.
        const face = () => {
          const to = speakerNow() === null ? null : heard.current === a.id ? partner.current : heard.current, b = to && to !== a.id ? latest.current.performers.find((k) => k.id === to) : null;
          if (!b) return a.turn;
          const from = markOf(latest.current, a), there = markOf(latest.current, b);
          return Math.max(-1.2, Math.min(1.2, Math.atan2(there.x - from.x, Math.max(0.2, there.z - from.z + 0.9)))) * (heard.current === a.id ? 0.4 : 0.85);
        };
        const common = { face, selected: selected === a.id, speaking: speaker === a.id, phase: i * 1.3, walk, onSelect, onDragStart: setDragging };
        return (
          <React.Fragment key={a.id}>
            <Living a={a} at={rails ? [x, 0.165, RAIL] : [x, y + 0.04 + a.up, z]} rails={rails} still={reducedMotion} out={() => out(a.id)} {...common} />
            {(ready || open) && <Rising out={() => out(a.id)}>
              <VoiceActor
                id={a.id} body={a.body} dressed={lookOf(a)} position={[x, y + 0.42, z + (a.up ? BESIDE : 0)]} color={a.color} muted={a.mute} soloed={a.solo}
                role={a.emotion} scale={a.body === "rain" ? 0.8 : 0.92} micScale={a.body === "thunder" ? 1.9 : 1} bowTie={a.emotion === "proud"} reducedMotion={reducedMotion} {...common}
              />
            </Rising>}
            <Burst at={[x, y, z]} out={() => out(a.id)} />
          </React.Fragment>
        );
      })}
      <Listener x={project.listener.x} z={project.listener.z} onDragStart={() => setDragging("listener")} />
    </>
  );
}

/**
 * Somebody coming up through the trapdoor. Until then they wait far below, not hidden: hiding them would take their lamps away too,
 * and every surface on stage would be prepared again at the very moment of the reveal. Their first frames are drawn too small to see, for the same reason.
 */
function Rising({ out, children }: { out: () => number; children: React.ReactNode }) {
  const g = useRef<Group>(null), drawn = useRef(0);
  useFrame(() => {
    if (!g.current) return;
    const k = Math.max(0, Math.min(1, (out() - 0.18) / 0.82)), up = 1 + 1.9 * (k - 1) ** 3 + 0.9 * (k - 1) ** 2;
    const first = k === 0 && drawn.current < 4;
    if (first) drawn.current += 1;
    g.current.scale.setScalar(first ? 0.001 : 1);
    g.current.position.y = first ? 0.5 : k === 0 ? -60 : (up - 1) * 1.7;
  });
  return <group ref={g} scale={0.001}>{children}</group>;
}

/** You: a pair of headphones on a stand. Drag it to hear the scene from somewhere else. */
function Listener({ x, z, onDragStart }: { x: number; z: number; onDragStart: () => void }) {
  const g = useRef<Group>(null);
  // They step aside when the camera comes right up to them, instead of standing in front of whoever is speaking.
  useFrame(({ camera }) => { if (g.current) g.current.visible = !useShot.getState().clean && camera.position.distanceTo(g.current.position) > 3.4; });
  return (
    <group ref={g} position={[sx(x), 0.1, sz(Math.min(z, Z.max)) + 0.75]} onPointerDown={(e) => { e.stopPropagation(); onDragStart(); }}>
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
function Framing({ y = 4.4, z = 11.4 }: { y?: number; z?: number }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const k = Math.min(1.7, Math.max(1, 1.55 / (size.width / size.height)));
    camera.position.set(0, y * Math.min(1.2, k), z * k * 0.88);
  }, [camera, size.width, size.height, y, z]);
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
  const { picture } = props.project;
  useEffect(() => { setFilm(picture); return () => setFilm(null); }, [picture]);
  const project = useMemo(() => ({ ...props.project, ...setAt(props.project, at) }), [props.project, at]);
  const cast = <Cast {...props} tags={tags} />;
  // The station set reacts to its train and rain, so it needs to know how those two are doing.
  const actors = seed.map((a) => {
    const p = project.performers.find((q) => q.body === a.id);
    return p ? { ...a, mute: p.mute, density: p.density } : { ...a, mute: true };
  });
  const rain = project.performers.find((p) => p.body === "rain");
  const open = useCurtain((c) => c.open);
  const away = useMemo(() => new Set(open ? [] : project.performers.map((p) => p.body)), [open, project.performers]);
  const filming = useShot((s) => s.film);
  return (
    <div className="relative h-full w-full">
    <Canvas shadows="soft" camera={{ position: [0, 4.4, 11.4], fov: 36 }} dpr={filming || [1, 1.5]} gl={{ antialias: true, toneMapping: 4, toneMappingExposure: 1.12 }} onCreated={({ gl }) => setStageCanvas(gl.domElement)} onPointerMissed={() => props.onSelect(null)}>
      {project.environment === "station" ? (
        <StationScene
          actors={actors} lighting={project.lighting} revealed revealSeconds={revealed} cast={cast} selectedActor={null} activeCaptionActor={null}
          reducedMotion={reducedMotion} onSelectActor={never} onTickTransport={never} away={away}
        />
      ) : project.environment === "street" ? (
        <StreetSet lighting={project.lighting} rain={rain && !rain.mute ? rain.density : 0} still={reducedMotion}>{cast}</StreetSet>
      ) : project.environment === "built" && project.world ? (
        <BuiltSet world={project.world} lighting={project.lighting} rain={rain && !rain.mute ? rain.density : 0} still={reducedMotion}>{cast}</BuiltSet>
      ) : (
        <TheatreSet lighting={project.lighting} still={reducedMotion}>{cast}</TheatreSet>
      )}
      {project.environment !== "station" && <Framing {...(project.environment === "built" && project.world ? viewOf(project.world) : {})} />}
    </Canvas>
    <Names project={project} selected={props.selected} tags={tags} />
    </div>
  );
}

