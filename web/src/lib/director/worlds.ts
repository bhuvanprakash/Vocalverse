import type { ActorState, Genre, LightingTheme } from "../types.ts";

export interface SavedWorld {
  id: string;
  title: string;
  brief: string;
  genre: Genre;
  lighting: LightingTheme;
  actors: ActorState[];
  savedAt: string;
}

const KEY = "vocalverse-studio-worlds-v1";
const MAX = 12;

function readAll(): SavedWorld[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedWorld[];
    return Array.isArray(parsed) ? parsed.slice(0, MAX) : [];
  } catch {
    return [];
  }
}

function writeAll(worlds: SavedWorld[]): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(worlds.slice(0, MAX)));
  } catch {
    // Private mode / quota.
  }
}

export function listWorlds(): SavedWorld[] {
  return readAll().sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1));
}

export function saveWorld(world: Omit<SavedWorld, "id" | "savedAt"> & { id?: string }): SavedWorld {
  const next: SavedWorld = {
    ...world,
    id: world.id ?? `world-${Date.now().toString(36)}`,
    savedAt: new Date().toISOString(),
  };
  const cur = readAll().filter((w) => w.id !== next.id);
  writeAll([next, ...cur]);
  return next;
}

export function deleteWorld(id: string): void {
  writeAll(readAll().filter((w) => w.id !== id));
}
