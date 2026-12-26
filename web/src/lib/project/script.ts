import { ACTOR_IDS, type ActorId } from "../types.ts";
import { detectLanguage, firstVoice, makePerformer } from "./cast.ts";
import { guessSeconds } from "./guess.ts";
import { BODY_WORDS } from "./parser.ts";
import { blankProject, EMOTIONS, LIMIT, newClip, type Emotion, type Environment, type Project } from "./schema.ts";
import { dress, guessSet, imagine, type SetChoice, type World } from "./world.ts";

export interface ScriptRole { name: string; body: ActorId | null; speaker: string | null; language?: string; object?: string; personality?: string }
export interface ScriptLine { role: string; text: string; kind: "dialogue" | "foley"; loop: boolean; emotion: Emotion | null; pause: number; /** The story moves here when this line starts. */ set?: SetChoice & { dark: boolean };
  /** Line of the pasted text these words start on. */ row?: number; id?: string; source?: string | null; origin?: "source" | "adapted" | "added"; moveTo?: number }
export interface Script { title: string; environment: Environment; world: World | null; dark: boolean; roles: ScriptRole[]; lines: ScriptLine[]; notes: string[] }

/** What a named sound says when a script gives it no words. Written for Bulbul in Devanagari, like the station's own cast. */
const SOUNDS: Record<ActorId, string> = {
  train: "छुक छुक, छुक छुक, छुक छुक!", rain: "टिप टिप, टप टप, टिप टिप।", bell: "टनननन!", pigeon: "गुटर गूँ, गुटर गूँ।", steps: "टक, टक, टक, टक।",
  thunder: "धड़ाम! गड़ गड़ गड़।", clock: "टिक टिक, टिक टिक।", wind: "हूऊऊऊ, शूऊऊऊ।", chai: "चाय! गरम चाय!", announcer: "यात्रीगण कृपया ध्यान दें।",
};
const BEDS = new Set<ActorId>(["rain", "wind", "clock"]);
/** People keep their own body-less figure even when their name contains a sound word. */
const bodyOf = (name: string): ActorId | null => ACTOR_IDS.find((id) => BODY_WORDS[id].test(name.toLowerCase())) ?? null;

const MOODS: [RegExp, Emotion][] = [
  [/whisper/i, "whispering"], [/angr|shout|yell|furious/i, "angry"], [/sad|cry|weep/i, "sad"], [/scared|afraid|terrif|panic/i, "scared"], [/nervous|anxious/i, "nervous"],
  [/happy|cheer|laugh|excited/i, "cheerful"], [/tired|sleepy|yawn/i, "tired"], [/shy/i, "shy"], [/proud/i, "proud"], [/suspicious/i, "suspicious"], [/dramatic/i, "dramatic"], [/robot/i, "robotic"],
];
const mood = (s: string): Emotion | null => EMOTIONS.find((e) => e === s.toLowerCase().trim()) ?? MOODS.find(([re]) => re.test(s))?.[1] ?? null;
const titleCase = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()) : s);

const stageFor = (header: string, cast: string, talk: string): SetChoice => {
  // The speakers are on stage already, so only what is said and the heading bring things on: no stove follows the cooker to the beach.
  const story = [header, talk].join("\n"), set = guessSet(header) ?? guessSet(cast) ?? guessSet(talk);
  return set ? dress(set, story) : imagine(story, header.split("\n")[0]);
};
/** The heading says it best, then the cast, then whatever they talk about. */
export const place = (header: string, cast: string, talk: string): SetChoice & { dark: boolean } => ({
  ...stageFor(header, cast, talk),
  dark: /night|midnight|dark|रात/i.test(`${header} ${cast}`),
});

function fromJson(raw: unknown): { header: string; blocks: { name: string; text: string; mood: string; loop?: boolean }[] } | null {
  const o = raw as Record<string, unknown> | unknown[] | null;
  const list = Array.isArray(o) ? o : ((o?.lines ?? o?.script ?? o?.dialogue ?? o?.timeline) as unknown);
  if (!Array.isArray(list)) return null;
  const pick = (r: Record<string, unknown>, keys: string[]) => keys.map((k) => r[k]).find((v): v is string => typeof v === "string") ?? "";
  const blocks = list.flatMap((r) => {
    if (typeof r !== "object" || r === null) return [];
    const rec = r as Record<string, unknown>;
    const name = pick(rec, ["speaker", "character", "performer", "name", "role", "sound"]);
    return name ? [{ name, text: pick(rec, ["text", "line", "dialogue"]), mood: pick(rec, ["emotion", "direction", "delivery"]), loop: rec.loop === true }] : [];
  });
  const head = Array.isArray(o) ? "" : [pick(o as Record<string, unknown>, ["title", "name"]), pick(o as Record<string, unknown>, ["scene", "setting", "environment"])].filter(Boolean).join("\n");
  return blocks.length ? { header: head, blocks } : null;
}

const isName = (s: string) => s.length <= 40 && s.split(/\s+/).length <= 4 && !/[.!?।,;]$/.test(s);
/** "RAIN", "PASSENGER (whispering)". Upper case only means something in Latin letters. */
const isCue = (s: string) => {
  const name = s.replace(/\(.*?\)|:$/g, "").trim();
  return /\p{Lu}/u.test(name) && name === name.toUpperCase() && isName(name);
};

export const NARRATOR = "Narrator";
const HINDI = /\b(?:hai|hain|hoon|hun|nahi|nahin|mujhe|tum|aap|main|mera|mere|meri|toh|aur|kya|kyun|ka|ki|ke|se|ko|par|bhi|raha|rahi|wali|wala|dijiye|bhai|abhi|yeh|woh|kuch)\b/gi;
/** Hindi typed in English letters is still Hindi to the person who has to say it. */
export const languageOf = (text: string) => {
  const found = detectLanguage(text);
  return found === "en-IN" && new Set(text.toLowerCase().match(HINDI)).size >= 2 ? "hi-IN" : found;
};

/** Reads plain text, "NAME: line" dialogue, screenplay layout, Markdown and JSON. No model is asked. */
export function parseScript(source: string): Script {
  const text = source.replace(/\r\n?/g, "\n").trim();
  if (!text) throw new Error("Paste a script first.");
  if (text.length > 40_000) throw new Error("That script is over 40,000 characters. Bring it in scene by scene.");
  let header = "";
  let blocks: { name: string; text: string; mood: string; loop?: boolean; scene?: string; row?: number }[] = [];
  let moved = "";
  const notes: string[] = [];
  if (/^[[{]/.test(text)) {
    let raw: unknown;
    try { raw = JSON.parse(text); } catch { throw new Error("That looks like JSON but does not parse. Check for a missing comma or bracket."); }
    const got = fromJson(raw);
    if (!got) throw new Error("That JSON has no list of lines. Use {\"lines\": [{\"speaker\": \"MEERA\", \"text\": \"…\"}]}.");
    ({ header, blocks } = got);
  } else {
    let open: (typeof blocks)[number] | null = null;
    for (const [row, rawLine] of text.split("\n").entries()) {
      const md = rawLine.replace(/^\s*(?:[-*•]\s+|\d+[.)]\s+|>\s*)/, "").replace(/\*\*|__|`/g, "").trim();
      if (!md) { if (open?.text) open = null; continue; }
      const heading = md.match(/^#{1,6}\s*(.+)$/)?.[1];
      const scene = md.match(/^(?:scene|setting|location|title|दृश्य)\s*[:\-–]\s*(.+)$/i)?.[1] ?? md.match(/^(?:scene|act|दृश्य)\s+(?:\d+|[ivx]+|[०-९]+|one|two|three|four|five)\b\s*[:.\-–—]*\s*(.*)$/i)?.slice(1).map((rest) => rest || md)[0] ?? (/^(?:INT|EXT)\.?\s/.test(md) ? md : undefined);
      if (blocks.length && (scene ?? (heading && guessSet(heading)))) { moved = (scene ?? heading)!; open = null; continue; }
      if (scene ?? heading) { header += `${header ? "\n" : ""}${scene ?? heading}`; open = null; continue; }
      if (/^(?:cut to|fade (?:in|out|to)|transition)\b/i.test(md)) { notes.push(`Transition: ${md}`); open = null; continue; }
      const aside = md.match(/^[([](.+)[)\]]$/)?.[1];
      if (aside) {
        if (open && !open.text && mood(aside)) open.mood = aside;
        else {
          const body = bodyOf(aside);
          if (body && /sound|start|begin|falls?|rings?|arriv|pass|blows?|tick/i.test(aside)) blocks.push({ name: body, text: "", mood: "", row });
          else notes.push(aside);
        }
        continue;
      }
      const said = md.match(/^([^:]{1,60}?)\s*(?:\(([^)]*)\))?\s*:\s*(.*)$/);
      if (said && isName(said[1].trim()) && !/^https?$/i.test(said[1])) {
        open = { name: said[1].trim(), mood: said[2] ?? "", text: said[3].trim(), scene: moved, row }; moved = "";
        blocks.push(open);
      } else if (isCue(md)) {
        open = { name: md.replace(/\(.*?\)/g, "").trim(), mood: md.match(/\((.*?)\)/)?.[1] ?? "", text: "", scene: moved, row }; moved = "";
        blocks.push(open);
      } else if (open) open.text += `${open.text ? " " : ""}${md}`;
      else if (!header) header = md;
      else {
        open = { name: NARRATOR, mood: "", text: md, scene: moved, row }; moved = "";
        blocks.push(open);
      }
    }
  }

  const roles = new Map<string, ScriptRole>();
  const lines: ScriptLine[] = [];
  const moves: { at: number; to: string }[] = [];
  for (const b of blocks) {
    const name = titleCase(b.name.replace(/\s+/g, " ").trim()).slice(0, 60);
    const key = name.toLowerCase();
    if (!roles.has(key)) roles.set(key, { name, body: bodyOf(name), speaker: null });
    const role = roles.get(key)!;
    const own = b.text.replace(/^["“]|["”]$/g, "").trim();
    const silent = !own;
    if (silent && !role.body) { notes.push(`${name} has no words, so give them a line or a sound.`); }
    const words = own || (role.body ? SOUNDS[role.body] : "…");
    // Long speeches become several clips: Bulbul takes 500 characters at a time.
    const parts = words.length <= 400 ? [words] : words.match(/[^.!?।]+[.!?।]*\s*/g)?.reduce<string[]>((out, s) => {
      if (out.length && (out[out.length - 1] + s).length <= 400) out[out.length - 1] += s;
      else out.push(s);
      return out;
    }, []) ?? [words];
    if (b.scene) moves.push({ at: lines.length, to: b.scene });
    parts.forEach((part, i) => lines.push({
      role: role.name, text: part.trim().slice(0, 500), kind: silent ? "foley" : "dialogue", loop: b.loop ?? (silent && Boolean(role.body && BEDS.has(role.body))), emotion: mood(b.mood), pause: i ? 0.15 : 0.5, row: b.row,
    }));
  }
  if (!lines.length) throw new Error("No speakers were found. Put each name on its own line in capitals, or write “NAME: what they say”.");
  if (roles.size > LIMIT.performers) throw new Error(`That script has ${roles.size} speakers. A scene can hold ${LIMIT.performers}.`);
  if (lines.length > LIMIT.clips) throw new Error(`That script has ${lines.length} lines. A scene can hold ${LIMIT.clips}.`);
  // Each scene is dressed only with its own people and words, so the beach's palm tree stays out of the kitchen.
  const scene = (heading: string, from: number, to = lines.length) => { const own = lines.slice(from, to); return place(heading, [...new Set(own.map((l) => l.role))].join(" "), own.map((l) => l.text).join("\n")); };
  moves.forEach((m, i) => { lines[m.at].set = scene(m.to, m.at, moves[i + 1]?.at); });
  const title = (header.split("\n")[0] || "Untitled script").replace(/^(?:INT|EXT)\.?\s*/, "").slice(0, 80);
  return { title, ...scene(header, 0, moves[0]?.at), roles: [...roles.values()], lines, notes };
}

export const estimate = (s: Script) => ({ requests: s.lines.length, characters: s.lines.reduce((n, l) => n + l.text.length, 0), seconds: s.lines.reduce((n, l) => n + (l.loop ? 0 : guessSeconds(l.text) + l.pause), 0) });

export function scriptToProject(s: Script): Project {
  const spread = s.roles.length > 1 ? 12 / (s.roles.length - 1) : 0;
  const performers = s.roles.map((r, i) => {
    const line = s.lines.find((l) => l.role === r.name && !l.loop);
    const made = makePerformer({ name: r.name, object: r.object || (r.body ?? ""), ...(r.personality ? { personality: r.personality } : {}), body: r.body, language: r.language ?? languageOf(line?.text ?? "अ"), x: Math.round((i * spread - (spread ? 6 : 0)) * 10) / 10, z: r.body && BEDS.has(r.body) ? -6 : -2 }, i);
    return { ...made, voice: { ...made.voice, speaker: r.speaker ?? firstVoice(r.body, made.language, i) } };
  });
  let at = 0.3;
  const from = (l: ScriptLine) => ({ source: l.source ?? null, origin: l.origin ?? null });
  const clips = s.lines.map((l) => {
    const who = performers[s.roles.findIndex((r) => r.name === l.role)];
    if (l.loop) return newClip(who.id, { kind: "foley", text: l.text, loop: true, start: Math.max(0, at - 0.3), gain: 0.7, fadeIn: 0.6, fadeOut: 1, ...from(l) });
    const start = at + l.pause;
    const duration = guessSeconds(l.text);
    at = start + duration;
    return newClip(who.id, { kind: l.kind, text: l.text, start, duration, emotion: l.emotion, ...from(l), ...(l.moveTo === undefined ? {} : { moveToX: l.moveTo }) });
  });
  for (const c of clips) if (c.loop) c.duration = Math.max(1, at + 1 - c.start);
  // Night is not a horror film unless the story says so.
  const night = /\b(ghosts?|haunt(ed|ing)|horror|graveyard|cemetery)\b|भूत|श्मशान/i.test([s.title, ...s.roles.map((k) => k.name)].join(" ")) ? "midnight-horror" as const : "amber-noir" as const;
  return { ...blankProject(s.title), environment: s.environment, world: s.world, lighting: s.dark ? night : "warm-platform", performers, clips,
    setChanges: s.lines.flatMap((l, i) => (l.set ? [{ clipId: clips[i].id, environment: l.set.environment, world: l.set.world, lighting: l.set.dark ? night : null }] : [])).slice(0, 20) };
}

export const EXAMPLE_SCRIPT = `SCENE: Railway Station, Midnight

RAIN

ANNOUNCER
The last train to Howrah will arrive on platform zero.

PASSENGER (nervous)
There is no platform zero.

TRAIN

PIGEON (whispering)
There is now.`;
