import { ALLOWED_ROLES, matchLocalCommand, repairModelPatch, validateDirectorPatch, type MixRow } from "@/lib/director/plan";
import { asksToAdd, MOTIONS, namesCast, repairScene, SCENE_PLACES, SKY_NAMES, SPOTS, WEATHERS } from "@/lib/director/scene";
import type { SceneBrief } from "./schemas";
import type { DirectorPatch, Genre } from "@/lib/types";
import { cacheGet, cacheSet, hashRequest } from "./cache";
import { chatJson, liveBlocked, SarvamError } from "./sarvam";

const SYSTEM_PROMPT = `You are the stage director for VOCALVERSE Platform Zero.
Return ONLY strict JSON matching:
{"revision": number, "genre": "default"|"comedy"|"horror"|"drama"|"scifi"|"detective"|"chaos", "summary": string, "changes": [{"id": "train"|"rain"|"bell"|"pigeon"|"steps"|"thunder"|"clock"|"wind"|"chai"|"announcer", "role"?: string, "gain"?: 0..1, "pan"?: -1..1, "rate"?: 0.5..2, "density"?: 0.2..2, "mute"?: boolean, "solo"?: boolean, "processed"?: boolean}], "scene"?: [SceneOp]}
"role" must be one of: ${ALLOWED_ROLES.join(", ")}.
Actors: steps = footsteps/crowd, chai = tea seller, announcer = station master. Commands may be Hindi, English or Hinglish.
Keep the current genre unless the direction asks for another. List ONLY actors the direction changes; everyone else keeps their mix.
"Louder", "slower" etc. are relative to the current mix you are given, and never leave the ranges above: gain 1 is full volume.

The direction may also change the stage itself. A SceneOp is one of:
{"op":"add","thing":english name,"count"?:1..12,"color"?:"#rrggbb","size"?:0.5..2,"motion"?:${MOTIONS.map((m) => `"${m}"`).join("|")},"where"?:${SPOTS.map((m) => `"${m}"`).join("|")},"says":one funny first-person line in simple spoken Hindi (Devanagari, under 14 words, no stage directions),"en":its English,"plan":Plan}
{"op":"remove"|"change","thing":name of something on stage,"color"?,"size"?,"motion"?,"where"?}
{"op":"weather","name":${WEATHERS.map((m) => `"${m}"`).join("|")},"on":boolean} {"op":"sky","name":${SKY_NAMES.map((m) => `"${m}"`).join("|")}}
{"op":"place","name":"station" or one of: ${SCENE_PLACES.join(", ")}} {"op":"paint","color":"#rrggbb"} (the locomotive)
Anything asked for by name must be added with its own "add" op, even if odd; never turn a performer into it. "plan" says how to build it, one of:
{"type":"creature","legs":0|2|4,"neck":0..1 (giraffe 1),"long":0.6..1.6,"head":"round"|"long"|"beak","top":"none"|"ears"|"horns"|"crest"|"mane","back":"none"|"spikes"|"hump"|"shell","wings":"none"|"feather"|"bat","tail":"none"|"short"|"long"|"fan","fire":boolean,"main":"#rrggbb","belly":"#rrggbb","accent":"#rrggbb"}
{"type":"vehicle","body":"car"|"bus"|"truck"|"bike","main","accent"}
{"type":"building","roof":"dome"|"flat"|"point","towers":0..4,"floors":1..4,"main","accent"}
{"type":"cutout","emoji":the one emoji that shows it best} for everything else, such as food, instruments, tools, helicopters and sea animals
Use its true, rich colours. "says" should be witty and about being that very thing, at this railway station.
If only the stage changes, "changes" is []. A mood or performer request needs no "scene".
No markdown, no extra keys, no URLs, no code.`;

export async function planDirection(command: string, nextRevision: number, genre: Genre, mix: MixRow[], scene?: SceneBrief): Promise<DirectorPatch> {
  const local = (note?: string): DirectorPatch => {
    const patch = matchLocalCommand(command, nextRevision, genre, mix);
    return note ? { ...patch, unsupportedNote: `${note} ${patch.unsupportedNote ?? `The built-in director did it instead. ${patch.summary}`}` } : patch;
  };
  if (liveBlocked()) return local();

  const key = `director:${hashRequest({ command, genre, mix, scene })}`;
  const cached = cacheGet<DirectorPatch>(key);
  if (cached) return { ...cached, revision: nextRevision };
  try {
    const asks = `Current genre: ${genre}\nCurrent mix: ${JSON.stringify(mix)}\nOn stage now: ${JSON.stringify(scene ?? {})}\nDirection: ${command}`;
    let raw = await chatJson(SYSTEM_PROMPT, asks);
    const added = (r: unknown) => repairScene((r as { scene?: unknown } | null)?.scene).some((o) => o.op === "add");
    if (asksToAdd(command) && !namesCast(command) && !added(raw)) raw = await chatJson(SYSTEM_PROMPT, `${asks}\n\nYour last answer had no usable "add" op. Answer again with "scene":[{"op":"add","thing":...,"says":...,"en":...,"plan":{...}}].`, undefined, 0.6);
    const checked = validateDirectorPatch(repairModelPatch(raw, nextRevision, genre), nextRevision);
    // Bringing somebody on is no reason to touch the performers nobody mentioned.
    if (checked.ok && checked.patch.scene?.length && !namesCast(command)) checked.patch.changes = [];
    if (!checked.ok) return local("Sarvam did not give a usable answer.");
    const patch: DirectorPatch = { ...checked.patch, origin: "server-sarvam" };
    cacheSet(key, patch);
    return patch;
  } catch (err) {
    return local(err instanceof SarvamError ? err.message : "Director unavailable.");
  }
}
