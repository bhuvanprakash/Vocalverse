import { ACTOR_IDS, type ActorId, type Genre } from "../types.ts";
import type { Action, Direction } from "./actions.ts";
import type { Emotion, Performer, Project } from "./schema.ts";

/** Common English, Hinglish and Hindi directions, understood without any model. */
const re = (s: string) => new RegExp(s.normalize("NFC"), "i");
export const BODY_WORDS: Record<ActorId, RegExp> = {
  train: re("\\b(train|engine|gaadi)\\b|ट्रेन|रेल"),
  rain: re("\\b(rain\\w*|baarish)\\b|बारिश"),
  bell: re("\\bbells?\\b|घंटी"),
  pigeon: re("\\b(pigeon|kabootar)\\b|कबूतर"),
  steps: re("\\b(footsteps?|steps)\\b|कदम"),
  thunder: re("\\bthunder\\w*\\b|बादल"),
  clock: re("\\bclock\\b|घड़ी"),
  wind: re("\\bwind\\b|हवा"),
  chai: re("\\b(chai|tea)\\b|चाय"),
  announcer: re("\\b(announcer|announcement)\\b|अनाउंसर"),
};
const GENRE_WORDS: [Genre, RegExp][] = [
  ["horror", re("\\b(horror|scary|spooky|creepy|haunted|abandoned)\\b|डरावन")],
  ["comedy", re("\\b(comedy|funny|silly|goofy)\\b|मज़ेदार|कॉमेडी")],
  ["drama", re("\\b(drama|tragic|tragedy|emotional|melodrama)\\b|ड्रामा")],
  ["scifi", re("\\b(sci[- ]?fi|science fiction|futuristic|space station)\\b")],
  ["detective", re("\\b(detective|noir|mystery)\\b|जासूस")],
  ["chaos", re("\\b(chaos|chaotic|mayhem)\\b")],
];
const EMOTION_WORDS: [Emotion, RegExp][] = [
  ["nervous", re("\\b(nervous|anxious|stage fright)\\b|घबरा")],
  ["scared", re("\\b(scared|afraid|frightened|terrified|fear\\w*)\\b|डरा|डरी")],
  ["cheerful", re("\\b(cheerful|happy|joyful|khush)\\b|खुश")],
  ["sad", re("\\b(sad|melancholy|heartbroken|udaas)\\b|उदास|दुखी")],
  ["angry", re("\\b(angry|furious|gussa)\\b|गुस्स")],
  ["tired", re("\\b(tired|exhausted|sleepy)\\b|थक")],
  ["whispering", re("\\bwhisper\\w*\\b|फुसफुस")],
  ["dramatic", re("\\b(dramatic|opera|diva|theatrical)\\b")],
  ["shy", re("\\bshy\\b|शर्म")],
  ["proud", re("\\b(proud|heroic|confident|bollywood)\\b")],
  ["suspicious", re("\\b(suspicious|sneaky)\\b")],
  ["robotic", re("\\brobot\\w*\\b")],
];
const LANGUAGE_WORDS: [Extract<Action, { type: "set_language" }>["language"], RegExp][] = [
  ["hi-IN", re("\\bhindi\\b|हिंदी|हिन्दी")], ["en-IN", re("\\benglish\\b|अंग्रेज़ी")], ["ta-IN", re("\\btamil\\b")], ["te-IN", re("\\btelugu\\b")],
  ["bn-IN", re("\\b(bengali|bangla)\\b")], ["mr-IN", re("\\bmarathi\\b")], ["gu-IN", re("\\bgujarati\\b")], ["kn-IN", re("\\bkannada\\b")],
  ["ml-IN", re("\\bmalayalam\\b")], ["pa-IN", re("\\bpunjabi\\b")], ["od-IN", re("\\bodia\\b")],
];
const NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const EVERYONE = re("\\b(everyone|everybody|everything|all|whole cast|sab)\\b|सब");
const clean = (n: number) => Math.round(n * 100) / 100;

function mentioned(text: string, cast: readonly Performer[]): Performer[] {
  return cast.filter((c) => {
    const names = [c.name, c.object].map((n) => n.toLowerCase()).filter((n) => n.length > 2 && !ACTOR_IDS.includes(n as ActorId));
    return (c.body && BODY_WORDS[c.body].test(text)) || names.some((n) => text.includes(n));
  });
}

export function parseCommand(command: string, p: Project): Direction | null {
  const text = command.trim().toLowerCase().normalize("NFC");
  const actions: Action[] = [];
  if (/\b(restore|reset|start over|original scene)\b/.test(text)) {
    return { summary: "Restored the original scene.", baseRevision: p.revision, actions: [{ type: "restore_scene" }], origin: "offline" };
  }

  const except = text.match(/\b(?:except|other than|apart from)\b(.+)/)?.[1];
  if (except && /\b(remove|mute|delete|stop)\b/.test(text)) {
    const keep = new Set(mentioned(except, p.performers).map((c) => c.id));
    if (keep.size) {
      for (const c of p.performers) {
        if (!keep.has(c.id)) actions.push(/\bmute\b/.test(text) ? { type: "mute_character", target: c.id, value: true } : { type: "remove_character", target: c.id });
      }
    }
    return actions.length ? { summary: `Kept only ${p.performers.filter((c) => keep.has(c.id)).map((c) => c.name).join(", ")}`, baseRevision: p.revision, actions, origin: "offline" } : null;
  }

  const clauses = text.split(/[,.;।]|\b(?:and|but|then|while)\b|\s(?:और|लेकिन|पर)\s/).map((s) => s.trim()).filter(Boolean);
  for (const clause of clauses) {
    const everyone = EVERYONE.test(clause);
    const who = mentioned(clause, p.performers);
    const targets = who.length ? who.map((c) => c.id) : everyone ? ["all"] : [];
    const emotion = EMOTION_WORDS.find(([, r]) => r.test(clause))?.[0];
    const genre = GENRE_WORDS.find(([, r]) => r.test(clause))?.[0];
    const language = LANGUAGE_WORDS.find(([, r]) => r.test(clause))?.[0];
    if (genre && !who.length) actions.push({ type: "set_genre", genre });
    if (language) for (const t of targets.length ? targets : ["all"]) actions.push({ type: "set_language", target: t, language });

    const delay = clause.match(/\b(?:after|at)\s+(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:s\b|sec)/)?.[1];
    for (const t of targets) {
      const c = p.performers.find((k) => k.id === t);
      if (delay && /\b(stop|end|start|begin|enter)\b/.test(clause)) {
        actions.push({ type: "schedule_action", target: t, action: /\b(stop|end)\b/.test(clause) ? "stop" : "start", at: NUMBERS[delay] ?? Number(delay) });
        continue;
      }
      const from = clause.match(/from (left|right) to (left|right)/);
      if (from) {
        const side = (s: string) => (s === "left" ? -7 : 7);
        actions.push({ type: "move_character", target: t, fromX: side(from[1]), toX: side(from[2]) });
        continue;
      }
      if (emotion && !(emotion === "scared" && genre && !who.length)) actions.push({ type: "set_emotion", target: t, emotion });
      if (/\bunmute\b|वापस/.test(clause)) actions.push({ type: "mute_character", target: t, value: false });
      else if (/\b(remove|delete)\b|हटा/.test(clause)) actions.push({ type: "remove_character", target: t });
      else if (/\b(mute|silence|stop)\b|चुप|बंद/.test(clause)) actions.push({ type: "mute_character", target: t, value: true });
      else if (/\b(solo|only|just)\b|सिर्फ|केवल/.test(clause)) actions.push({ type: "solo_character", target: t, value: true });
      if (/main character|\b(lead|hero|star)\b/.test(clause)) {
        actions.push({ type: "set_volume", target: t, value: 1 }, { type: "set_position", target: t, x: 0, z: 0 }, { type: "set_emotion", target: t, emotion: "proud" });
      }
      if (!c) continue;
      if (/\b(twice|double)\b.*\b(heavy|dense|fast)|\bheavier\b|\bdenser\b|तेज़|तेज/.test(clause)) {
        actions.push({ type: "set_density", target: t, value: Math.min(4, clean(c.density * 2)) }, { type: "set_volume", target: t, value: Math.min(1, clean(c.gain * 1.2)) });
      }
      if (/\blighter\b/.test(clause)) actions.push({ type: "set_density", target: t, value: Math.max(0.25, clean(c.density / 2)) });
      if (/\blouder\b|ज़ोर/.test(clause)) actions.push({ type: "set_volume", target: t, value: Math.min(1, clean(c.gain + 0.25)) });
      if (/\b(quieter|softer)\b|धीम|धीरे/.test(clause)) actions.push({ type: "set_volume", target: t, value: Math.max(0.05, clean(c.gain - 0.25)) });
      if (/\bfaster\b|जल्दी/.test(clause)) actions.push({ type: "set_playback_rate", target: t, value: Math.min(2, clean(c.rate * 1.25)) });
      if (/\bslower\b/.test(clause)) actions.push({ type: "set_playback_rate", target: t, value: Math.max(0.5, clean(c.rate * 0.8)) });
      if (/\b(farther|further|distant|far away)\b|दूर/.test(clause)) actions.push({ type: "set_position", target: t, x: c.x, z: Math.max(-12, c.z - 5) });
      if (/\b(closer|nearer)\b|पास/.test(clause)) actions.push({ type: "set_position", target: t, x: c.x, z: Math.min(1, c.z + 3) });
      if (/\bto the left\b|बाएं/.test(clause)) actions.push({ type: "set_pan", target: t, value: -0.8 });
      if (/\bto the right\b|दाएं/.test(clause)) actions.push({ type: "set_pan", target: t, value: 0.8 });
    }
  }
  if (!actions.length) return null;
  return { summary: `${actions.length} change${actions.length > 1 ? "s" : ""}`, baseRevision: p.revision, actions: actions.slice(0, 40), origin: "offline" };
}
