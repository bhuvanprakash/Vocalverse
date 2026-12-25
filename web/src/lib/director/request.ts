import { matchLocalCommand, validateDirectorPatch } from "@/lib/director/plan";
import type { ActorState, DirectorPatch, Genre } from "@/lib/types";

/** Ask Sarvam to direct; fall back to the local matcher, always relative to the current mix. */
export async function requestDirection(
  command: string,
  revision: number,
  genre: Genre,
  actors: readonly ActorState[]
): Promise<DirectorPatch> {
  const mix = actors.map(({ id, role, gain, pan, rate, density, mute, solo }) => ({
    id, role, gain, pan, rate, density, mute, solo,
  }));
  const local = (): DirectorPatch => matchLocalCommand(command, revision + 1, genre, mix);
  try {
    const res = await fetch("/api/direct", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command, revision, genre, mix }),
    });
    if (!res.ok) return local();
    const checked = validateDirectorPatch(await res.json(), revision + 1);
    return checked.ok
      ? checked.patch
      : { ...local(), unsupportedNote: `Server patch rejected (${checked.error}); used local rules.` };
  } catch {
    return local();
  }
}
