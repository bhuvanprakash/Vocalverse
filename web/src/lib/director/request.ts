import { matchLocalCommand, validateDirectorPatch } from "@/lib/director/plan";
import { readSceneCommand, type SceneState } from "@/lib/director/scene";
import type { ActorState, DirectorPatch, Genre } from "@/lib/types";
import { api } from "@/lib/api";

/**
 * What the words say about the scene is read here, at once and for nothing. Whatever is left (moods, performers, things nobody has
 * modelled) goes to Sarvam, with the local matcher behind it. Always relative to the current mix and scene.
 */
export async function requestDirection(
  command: string,
  revision: number,
  genre: Genre,
  actors: readonly ActorState[],
  scene: SceneState
): Promise<DirectorPatch> {
  const read = readSceneCommand(command, scene), now: DirectorPatch = { revision: revision + 1, genre, changes: [], scene: read.ops, origin: "local-match", unsupportedNote: read.note };
  if (!read.rest) return now;
  const mix = actors.map(({ id, role, gain, pan, rate, density, mute, solo }) => ({
    id, role, gain, pan, rate, density, mute, solo,
  }));
  const local = (): DirectorPatch => matchLocalCommand(read.rest, revision + 1, genre, mix);
  const both = (patch: DirectorPatch): DirectorPatch => ({ ...patch, scene: [...read.ops, ...(patch.scene ?? [])] });
  try {
    const res = await api("/api/direct", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command: read.rest, revision, genre, mix, scene: { things: scene.guests.map((g) => `${g.count} ${g.name}`), place: scene.place ?? "station", sky: scene.sky ?? "night", weather: scene.weather } }),
    });
    if (!res.ok) return both(local());
    const checked = validateDirectorPatch(await res.json(), revision + 1);
    return both(checked.ok
      ? checked.patch
      : { ...local(), unsupportedNote: "The answer could not be used, so the built-in director did it instead." });
  } catch {
    return both(local());
  }
}
