import { ALLOWED_ROLES, matchLocalCommand, validateDirectorPatch, type MixRow } from "@/lib/director/plan";
import type { DirectorPatch, Genre } from "@/lib/types";
import { cacheGet, cacheSet, hashRequest } from "./cache";
import { chatJson, liveBlocked, SarvamError } from "./sarvam";

const SYSTEM_PROMPT = `You are the stage director for VOCALVERSE Platform Zero.
Return ONLY strict JSON matching:
{"revision": number, "genre": "default"|"comedy"|"horror"|"drama"|"scifi"|"detective"|"chaos", "summary": string, "changes": [{"id": "train"|"rain"|"bell"|"pigeon"|"steps"|"thunder"|"clock"|"wind"|"chai"|"announcer", "role"?: string, "gain"?: 0..1, "pan"?: -1..1, "rate"?: 0.5..2, "density"?: 0.2..2, "mute"?: boolean, "solo"?: boolean, "processed"?: boolean}]}
"role" must be one of: ${ALLOWED_ROLES.join(", ")}.
Actors: steps = footsteps/crowd, chai = tea seller, announcer = station master. Commands may be Hindi, English or Hinglish.
Keep the current genre unless the direction asks for another. List ONLY actors the direction changes; everyone else keeps their mix.
"Louder", "slower" etc. are relative to the current mix you are given.
No markdown, no extra keys, no URLs, no code.`;

export async function planDirection(command: string, nextRevision: number, genre: Genre, mix: MixRow[]): Promise<DirectorPatch> {
  const local = (note?: string): DirectorPatch => {
    const patch = matchLocalCommand(command, nextRevision, genre, mix);
    return note ? { ...patch, unsupportedNote: `${note} Used local rules.` } : patch;
  };
  if (liveBlocked()) return local();

  const key = `director:${hashRequest({ command, genre, mix })}`;
  const cached = cacheGet<DirectorPatch>(key);
  if (cached) return { ...cached, revision: nextRevision };
  try {
    const raw = await chatJson(
      SYSTEM_PROMPT,
      `Current genre: ${genre}\nCurrent mix: ${JSON.stringify(mix)}\nDirection: ${command}`
    );
    const checked = validateDirectorPatch({ ...(raw as object), revision: nextRevision }, nextRevision);
    if (!checked.ok) return local(`105B returned an invalid change (${checked.error}).`);
    const patch: DirectorPatch = { ...checked.patch, origin: "server-sarvam" };
    cacheSet(key, patch);
    return patch;
  } catch (err) {
    return local(err instanceof SarvamError ? err.message : "Director unavailable.");
  }
}
