"use client";

import React from "react";
import { DoubleSide } from "three";
import { Stuff, type V3 } from "./props";

/* Short names for the surfaces and shapes that sets are made of. */

export const Wood = ({ color = "#a5744d", tile = 1.1 }: { color?: string; tile?: number }) => <Stuff of="planks" tile={tile} color={color} />;
export const Clay = ({ c, two }: { c: string; two?: boolean }) => <Stuff of="plaster" tile={1.6} color={c} side={two ? DoubleSide : undefined} />;
export const Paint = ({ c, shine = 0.35 }: { c: string; shine?: number }) => <Stuff of="paint" tile={0.8} color={c} metalness={shine} />;
export const Fabric = ({ c, two }: { c: string; two?: boolean }) => <Stuff of="cloth" tile={2} color={c} side={two ? DoubleSide : undefined} />;
export const Lit = ({ c, power = 2 }: { c: string; power?: number }) => <meshStandardMaterial color="#0a0806" emissive={c} emissiveIntensity={power} />;
export const Ball = ({ at, r, children }: { at: V3; r: number | V3; children: React.ReactNode }) => <mesh castShadow receiveShadow position={at} scale={r}><sphereGeometry args={[1, 24, 18]} />{children}</mesh>;
