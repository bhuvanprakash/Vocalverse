import { GENRES, type ActorState, type Genre, type LightingTheme } from "../types.ts";
import { SceneSchema, type SceneState } from "./scene.ts";
import { LIGHTINGS } from "../project/schema.ts";

export interface SharePayload {
  b: string;
  g: Genre;
  l: LightingTheme;
  a: Pick<ActorState, "id" | "role" | "gain" | "pan" | "rate" | "density" | "mute" | "solo" | "processed">[];
  /** The scene, when something was changed about it. */
  s?: SceneState;
}

export function encodeShare(payload: SharePayload): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function decodeShare(raw: string): SharePayload | null {
  try {
    const padded = raw.replace(/-/g, "+").replace(/_/g, "/");
    const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
    const bin = atob(padded + pad);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as SharePayload;
    if (!parsed || typeof parsed.b !== "string" || !GENRES.includes(parsed.g) || !LIGHTINGS.includes(parsed.l) || !Array.isArray(parsed.a)) return null;
    const scene = SceneSchema.safeParse(parsed.s);
    const { s: _, ...rest } = parsed;
    return scene.success ? { ...rest, s: scene.data } : rest;
  } catch {
    return null;
  }
}
