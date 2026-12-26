"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Color, Vector3, type Group, type Mesh, type MeshPhysicalMaterial } from "three";
import { vocalEngine } from "@/lib/audio/engine";
import { PEOPLE, type Guest } from "@/lib/director/scene";
import type { Look } from "@/lib/project/looks";
import { worldFor, type Detail, type Prop } from "@/lib/project/world";
import { Piece } from "./built";
import { Planned } from "./planned";
import { FlyingBird, Wings } from "./flyers";
import { VoiceActor } from "./cast";
import { Burst, LookModel, Voice } from "./living";
import { Merged, type V3 } from "./props";
import { Unlit } from "./scenery";
import { Over, OVERHEAD, Small } from "./small";

/*
 * Whoever and whatever the director asks for. Everything arrives in a puff, moves the way it was asked to, and talks with the real
 * loudness of its own voice. No lamps in here: adding one would make every surface on the stage compile again.
 */

const PAINTS = ["#e8812b", "#2f7fc4", "#d8407e", "#eec23a", "#7a4fc0", "#3f9a4c", "#d23a32", "#2fa9a4"];
const COATS: Partial<Record<Look, { back: string; neck: string; beak: string }>> = { bird: { back: "#30343f", neck: "#23262e", beak: "#c98a3a" }, parrot: { back: "#3f9a45", neck: "#4fae3f", beak: "#c4392f" } };

/** Repaints whatever is inside it, light parts light and dark parts dark. */
function Tint({ color, children }: { color: string | null; children: React.ReactNode }) {
  const g = useRef<Group>(null);
  useLayoutEffect(() => {
    if (!color) return;
    const to = new Color(color), hsl = { h: 0, s: 0, l: 0 };
    g.current?.traverse((o) => {
      const m = (o as Mesh).material as MeshPhysicalMaterial | undefined;
      if (!(o as Mesh).isMesh || !m?.color || m.metalness > 0.9 || m.transparent) return;
      const { l } = m.color.getHSL(hsl);
      if (l > 0.09) m.color.copy(to).multiplyScalar(Math.min(1.35, 0.55 + l));
    });
  }, [color]);
  return <group ref={g}>{children}</group>;
}

const nowhere = worldFor("village");
function Shape({ g, i }: { g: Guest; i: number }): React.ReactNode {
  const free = g.motion === "fly" || g.motion === "float", own = g.color ?? PAINTS[(i + Number(g.id.slice(6)) * 3) % PAINTS.length];
  if (g.of === "custom") return g.plan && <Planned plan={g.plan} />;
  if (g.of === "prop") return <Tint color={g.color}><Piece kind={g.kind as Prop} i={i} world={nowhere} indoors={false} /></Tint>;
  if (g.of === "small") return <Tint color={g.color}>{OVERHEAD.has(g.kind as Detail) ? <Over kind={g.kind as Detail} open night /> : <Small kind={g.kind as Detail} i={i} />}</Tint>;
  const look = g.kind as Look, coat = COATS[look], painted = look === "butterfly" || look === "balloon" || look === "kite";
  return (
    <>
      <Tint color={painted ? null : g.color}>{coat && free ? <group position={[0, 0.4, 0]}><FlyingBird {...coat} /></group> : <LookModel look={look} color={own} free={free} />}</Tint>
      {g.motion === "fly" && !painted && !coat && !["insect", "plane", "rocket", "alien"].includes(look) && <Wings />}
    </>
  );
}

/* ---------- where they go ---------- */

const PLACES: Record<Guest["spot"], V3[]> = {
  front: [[1.5, 0, 3.6], [-1.5, 0, 3.6], [0, 0, 3.75], [3.1, 0, 3.55], [-3.1, 0, 3.55], [4.6, 0, 3.5], [-4.6, 0, 3.5], [0.8, 0, 3.2], [-0.8, 0, 3.2], [2.3, 0, 3.2], [-2.3, 0, 3.2], [3.9, 0, 3.2]],
  left: [[-4.6, 0, 3.5], [-3.4, 0, 3.6], [-5.5, 0, 3.3], [-2.4, 0, 3.7], [-5.6, 0, 2]], right: [[4.6, 0, 3.5], [3.4, 0, 3.6], [5.5, 0, 3.3], [2.4, 0, 3.7], [5.6, 0, 2]],
  back: [[-1.8, 0, -0.2], [1.9, 0, -1.2], [0.6, 0, -2.9], [-0.7, 0, -3], [-5.6, 0, -1.4], [5.7, 0, -1.4]],
  sky: [[1.7, 2.7, 2.4], [-1.9, 3, 2.2], [3.6, 2.5, 2.6], [-3.8, 2.6, 2.4], [0.1, 3.3, 1.9], [4.9, 3.1, 1.8], [-5, 3.2, 1.8], [2.7, 3.5, 1.6], [-2.9, 3.6, 1.6], [0.9, 2.3, 3.1], [-0.9, 2.4, 3], [4.3, 2, 3]],
  roof: [[-2.5, 1.38, 2.65], [-4.38, 1.72, 2.65], [-3, 1.38, 2.65], [3.9, 2.55, 0.6], [-1.3, 2.6, 0.35], [2.6, 2.55, 0.6]],
};
/** Models that would be a giant beside the others. */
const SCALE: Partial<Record<string, number>> = { butterfly: 0.68, balloon: 0.85 };
const HEIGHT: Partial<Record<string, number>> = { butterfly: 0.1 };
/** Where every body is right now, for the camera and for the puff it leaves in. */
const where = new Map<string, Vector3>();

/** Follows its path. Returns the way it is heading. */
function follow(g: Guest, slot: number, t: number, at: Vector3): number {
  const k = slot * 2.4 + 0.7, spot = PLACES[g.spot][slot % PLACES[g.spot].length];
  if (g.motion === "fly") {
    const wide = g.spot === "roof" ? 0.45 : 1, w = 0.34 + (slot % 5) * 0.035, x = (s: number) => (Math.sin(s * w + k) * 3.1 + Math.sin(s * w * 2.3 + k * 2) * 1.1) * wide, z = (s: number) => 2.7 + Math.cos(s * w * 1.35 + k * 1.3) * 0.85;
    at.set(x(t), 2.05 + (slot % 4) * 0.2 + Math.sin(t * 0.8 + k) * 0.35 + Math.sin(t * 3.1 + k) * 0.07, z(t));
    return Math.atan2(x(t + 0.15) - x(t), z(t + 0.15) - z(t));
  }
  if (g.motion === "float") {
    at.set(spot[0] + Math.sin(t * 0.4 + k) * 0.35, Math.max(1.5, spot[1]) + Math.sin(t * 0.9 + k) * 0.14 - 0.5, spot[2] + Math.cos(t * 0.33 + k) * 0.15);
    return Math.sin(t * 0.5 + k) * 0.35;
  }
  if (g.motion === "walk" && g.spot !== "roof" && g.spot !== "back") {
    const range = g.spot === "front" ? 1.35 : 1, mid = spot[0], pace = 0.42 + (slot % 3) * 0.06, u = ((t * pace) / range / 2 + 0.5) % 2, go = u < 1 ? 1 : -1;
    at.set(mid + (u < 1 ? u * 2 - 1 : 3 - u * 2) * range, Math.abs(Math.sin(t * 5 + k)) * 0.035, 3.3 + (slot % 2) * 0.2);
    return go * 1.05;
  }
  at.set(spot[0], spot[1], spot[2] + (g.spot === "front" ? 0.3 : 0));
  return g.of === "look" || g.of === "custom" ? Math.sin(t * 0.4 + k) * 0.25 : 0;
}

function Body({ g, i, slot, still, onSelect }: { g: Guest; i: number; slot: number; still: boolean; onSelect: () => void }) {
  const root = useRef<Group>(null), body = useRef<Group>(null), born = useRef(-1), age = useRef(0), clock0 = useRef(0), aim = useMemo(() => new Vector3(), []);
  const voice = useMemo(() => ({ id: g.id + (i ? `-${i}` : ""), still, loud: () => Math.min(1, vocalEngine.levels[g.id] ?? 0) }), [g.id, i, still]);
  useEffect(() => { const key = `${g.id}/${i}`; where.set(key, new Vector3()); return () => { where.delete(key); }; }, [g.id, i]);
  useFrame(({ clock }, delta) => {
    const r = root.current, b = body.current;
    if (!r || !b) return;
    if (born.current < 0) { born.current = clock.elapsedTime + i * 0.09; r.position.set(0, -50, 0); }
    age.current = clock.elapsedTime - born.current;
    clock0.current += still ? 0 : Math.min(delta, 0.1);
    const first = r.position.y < -20, turn = follow(g, slot, clock0.current, aim), v = voice.loud(), k = Math.min(1, Math.max(0, age.current) / 0.7);
    // Glides to a new path when it is told to move, instead of jumping.
    const ease = first ? 1 : 1 - Math.exp(-Math.min(delta, 0.1) * 4);
    r.position.lerp(aim, ease);
    where.get(`${g.id}/${i}`)?.copy(r.position);
    b.rotation.y += Math.atan2(Math.sin(turn - b.rotation.y), Math.cos(turn - b.rotation.y)) * (first ? 1 : ease);
    // Pops up a little too big and settles.
    const pop = still ? Number(k > 0) : k <= 0 ? 0.001 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2, s = pop * g.size * (SCALE[g.kind] ?? 1);
    b.scale.set(s * (1 - v * 0.03), s * (1 + v * 0.06), s * (1 - v * 0.03));
  });
  return (
    <group ref={root} onClick={(e) => { e.stopPropagation(); onSelect(); }}>
      <group ref={body}><Voice.Provider value={voice}>
        {g.of === "look" && PEOPLE.has(g.kind) ? <VoiceActor id={g.id} body={null} dressed={g.kind as Look} position={[0, 0.42, 0]} color={g.color ?? PAINTS[slot % PAINTS.length]} selected={false} muted={false} role="proud" phase={i * 1.3} reducedMotion={still} onSelect={onSelect} /> : <Merged key={[g.kind, g.color, JSON.stringify(g.plan), g.motion === "fly" || g.motion === "float"].join()}><Unlit><Shape g={g} i={i} /></Unlit></Merged>}
      </Voice.Provider></group>
      {i < 6 && !still && <Burst at={[0, 0.1, 0]} out={() => Math.min(1, Math.max(0, age.current) / 1.1)} />}
    </group>
  );
}

function Puff({ at }: { at: V3 }) {
  const age = useRef(0);
  useFrame((_, dt) => { age.current += Math.min(dt, 0.1); });
  return <Burst at={at} out={() => Math.min(1, age.current / 0.9)} />;
}

const eye = new Vector3(), to = new Vector3(), from = new Vector3();
/** Goes to meet whoever has just arrived, then gives the view back exactly as it was. Touching the view ends it at once. */
function Meet({ who, view, still }: { who: Guest | null; view: string; still: boolean }) {
  const { controls, size } = useThree(), t = useRef(-1), home = useRef<{ eye: Vector3; aim: Vector3 } | null>(null), guest = useRef(who);
  const ctl = controls as unknown as { target: Vector3; addEventListener(n: string, f: () => void): void; removeEventListener(n: string, f: () => void): void } | null;
  const id = who?.id;
  useEffect(() => { if (id && !still) t.current = 0; }, [id, still]);
  useEffect(() => { if (who) guest.current = who; }, [who]);
  // The scenery changed: whatever view there was to go back to is gone.
  useEffect(() => { t.current = -1; home.current = null; }, [view]);
  useEffect(() => {
    if (!ctl) return;
    const stop = () => { t.current = -1; home.current = null; };
    ctl.addEventListener("start", stop);
    return () => ctl.removeEventListener("start", stop);
  }, [ctl]);
  useFrame(({ camera }, dt) => {
    const g = guest.current, at = g && where.get(`${g.id}/0`);
    if (t.current < 0 || !ctl || !g) return;
    if (!home.current) home.current = { eye: camera.position.clone(), aim: ctl.target.clone() };
    t.current += Math.min(dt, 0.1);
    const s = t.current, smooth = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); }, near = at ? smooth(s / 1.3) * (1 - smooth((s - 4.4) / 1.5)) : 0;
    if (at) {
      const tall = size.width < size.height, crowd = Math.min(1.6, 1 + (g.count - 1) * 0.12), far = Math.max(3.4, 3.1 + g.size * 1.1) * crowd * (tall ? 1.9 : 1);
      // On a phone the box covers the top half, so the guest is framed below the middle.
      eye.copy(at).setY(at.y + (HEIGHT[g.kind] ?? 0.55) * g.size + (tall ? far * 0.1 : 0));
      // A low angle, a little to one side, with the station behind.
      from.set(at.x > 0 ? -0.16 : 0.16, 0.24, 1).normalize().multiplyScalar(far).add(eye);
      if (near > 0) { camera.position.lerpVectors(home.current.eye, from, near); ctl.target.lerpVectors(home.current.aim, eye, near); }
    }
    if (s > 5.9 || !at) { camera.position.copy(home.current.eye); ctl.target.copy(home.current.aim); t.current = -1; home.current = null; }
    camera.lookAt(to.copy(ctl.target));
  });
  return null;
}

export function Guests({ guests, speaking, view, still, onSelect }: { guests: Guest[]; speaking: string | null; view: string; still: boolean; onSelect: (g: Guest) => void }) {
  const [puffs, setPuffs] = useState<{ key: string; at: V3 }[]>([]), known = useRef<Guest[]>([]), greeted = useRef(new Set<string>());
  // Children take their place out of the map when they go, so it is read while the last frame is still true.
  const last = useRef(new Map<string, V3>());
  useFrame(() => { for (const [k, v] of where) last.current.set(k, v.toArray() as V3); });
  useEffect(() => {
    const gone = known.current.filter((g) => !guests.some((x) => x.id === g.id)).flatMap((g) => Array.from({ length: Math.min(3, g.count) }, (_, i) => `${g.id}/${i}`)).flatMap((key) => { const at = last.current.get(key); return at ? [{ key: `${key}${performance.now()}`, at }] : []; });
    known.current = guests;
    last.current.clear();
    if (!gone.length || still) return;
    setPuffs(gone);
    const end = setTimeout(() => setPuffs([]), 1000);
    return () => clearTimeout(end);
  }, [guests, still]);
  const taken: Record<string, number> = {};
  // Only somebody new is worth a journey. Clicking them again just lets them speak.
  const fresh = guests.find((g) => g.id === speaking && !greeted.current.has(g.id)) ?? null;
  useEffect(() => { if (!speaking) guests.forEach((g) => greeted.current.add(g.id)); }, [speaking, guests]);
  return (
    <>
      {guests.flatMap((g) => Array.from({ length: g.count }, (_, i) => {
        const lane = g.motion === "fly" ? "fly" : g.spot, slot = taken[lane] ?? 0;
        taken[lane] = slot + 1;
        return <Body key={`${g.id}/${i}`} g={g} i={i} slot={slot} still={still} onSelect={() => onSelect(g)} />;
      }))}
      {puffs.map((p) => <Puff key={p.key} at={p.at} />)}
      <Meet who={fresh} view={view} still={still} />
    </>
  );
}
