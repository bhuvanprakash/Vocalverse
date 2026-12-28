import { ACTOR_IDS, type ActorId, type Genre } from "../types.ts";
import type { Action, Direction } from "./actions.ts";
import { ROOMS } from "../audio/finish.ts";
import { FILMS } from "./film.ts";
import type { Emotion, FilmLook, Performer, Project, Room, Shot } from "./schema.ts";
import { SHOT_NAME } from "./shots.ts";
import type { Ref } from "./timeline.ts";
import { guessSet, setName, setOf } from "./world.ts";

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
  ["scared", re("\\b(scared|scarier|afraid|frightened|terrified|panic\\w*|fear\\w*)\\b|डरा|डरी")],
  ["cheerful", re("\\b(cheerful|happy|happier|joyful|khush)\\b|खुश")],
  ["sad", re("\\b(sad|sadder|melancholy|heartbroken|udaas)\\b|उदास|दुखी")],
  ["angry", re("\\b(angry|angrier|furious|gussa)\\b|गुस्स")],
  ["tired", re("\\b(tired|exhausted|sleepy)\\b|थक")],
  ["whispering", re("\\bwhisper\\w*\\b|फुसफुस")],
  ["dramatic", re("\\b(dramatic|opera|diva|theatrical)\\b")],
  ["shy", re("\\bshy\\b|शर्म")],
  ["proud", re("\\b(proud|heroic|confident|bollywood)\\b")],
  ["suspicious", re("\\b(suspicious|sneaky)\\b")],
  ["robotic", re("\\brobot\\w*\\b")],
  ["neutral", re("\\b(calm|calmer|normal|relaxed)\\b|शांत")],
];
const LANGUAGE_WORDS: [Extract<Action, { type: "set_language" }>["language"], RegExp][] = [
  ["hi-IN", re("\\bhindi\\b|हिंदी|हिन्दी")], ["en-IN", re("\\benglish\\b|अंग्रेज़ी")], ["ta-IN", re("\\btamil\\b")], ["te-IN", re("\\btelugu\\b")],
  ["bn-IN", re("\\b(bengali|bangla)\\b")], ["mr-IN", re("\\bmarathi\\b")], ["gu-IN", re("\\bgujarati\\b")], ["kn-IN", re("\\bkannada\\b")],
  ["ml-IN", re("\\bmalayalam\\b")], ["pa-IN", re("\\bpunjabi\\b")], ["od-IN", re("\\bodia\\b")],
];
const NUMBERS: Record<string, number> = { "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पाँच": 5, "पांच": 5, "छह": 6, "सात": 7, "आठ": 8, "नौ": 9, "दस": 10, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, "forty five": 45, "forty-five": 45, forty: 40, fifty: 50, sixty: 60, ninety: 90 };
const EVERYONE = re("\\b(everyone|everybody|everything|all|whole cast|sab)\\b|सब");
const clean = (n: number) => Math.round(n * 100) / 100;

function mentioned(text: string, cast: readonly Performer[]): Performer[] {
  return cast.filter((c) => {
    const names = [c.name, c.object].map((n) => n.toLowerCase()).filter((n) => n.length > 2 && !ACTOR_IDS.includes(n as ActorId));
    return (c.body && BODY_WORDS[c.body].test(text)) || names.some((n) => text.includes(n));
  });
}

const NUM = `(\\d+(?:\\.\\d+)?|half a|an?|a couple of|${Object.keys(NUMBERS).filter((w) => /^[a-z]/.test(w)).sort((l, r) => r.length - l.length).join("|")})`;
const ORDINALS = ["first", "second", "third", "fourth", "fifth"];
const count = (s: string) => (/^half/.test(s) ? 0.5 : /couple/.test(s) ? 2 : /^an?$/.test(s) ? 1 : NUMBERS[s] ?? Number(s));

/** Which clip a phrase means. Null when it names none, so the caller can use the selection. */
export function parseRef(said: string, cast: readonly Performer[]): Ref | null {
  // "over 1 second" is a length, not the second one.
  const text = said.replace(new RegExp(`${NUM}[\\s-]*(?:secs?|seconds?)\\b`, "g"), " ");
  if (/everything (after|from) (this|here|now)|after this point/.test(text)) return { who: null, kind: "any", pick: "after" };
  const who = mentioned(text, cast)[0]?.id ?? null;
  const kind = /\b(line|dialogue|announcement|speech)s?\b/.test(text) ? "dialogue" : /\b(sound|noise|effect)s?\b/.test(text) ? "foley" : "any";
  const nth = ORDINALS.findIndex((o) => new RegExp(`\\b${o}\\b`).test(text));
  const pick: Ref["pick"] | null = /\b(previous|before this)\b/.test(text) ? "previous" : /\bnext\b/.test(text) ? "next" : /\b(last|final)\b/.test(text) ? "last" : nth === 0 ? "first" : nth > 0 ? nth : /\b(selected|this|that|it)\b/.test(text) ? "selected" : null;
  if (!pick && !who) return null;
  // "The first train sound" may be a spoken "chhuk chhuk", so a named performer decides and the noun does not.
  return { who, kind: who && kind === "foley" ? "any" : kind, pick: pick ?? "selected" };
}

const SHOT_WORDS: [Shot, RegExp][] = [
  ["close", /\bclose[- ]?ups?\b/], ["low", /\b(low[- ]angle|(?:film|shoot|show|shot|camera)\b.*\bfrom below)\b/], ["high", /\b(high[- ]angle|bird'?s[- ]eye|(?:film|shoot|show|shot|camera)\b.*\bfrom above)\b/],
  ["two", /\btwo[- ]shot\b/], ["circle", /\b(?:circle|orbit) (?:around|round)\b|\bcamera\b.*\b(?:circles?|orbits?)\b/], ["wide", /\bwide (?:shot|angle|view)\b|\b(?:film|show|shoot) the whole stage\b/], ["auto", /\bautomatic camera\b/],
];
const FILM_WORDS: [FilmLook, RegExp][] = [
  ["noir", /\bmonochrome\b/], ["golden", /\bgolden (?:hour|look|light)\b/], ["monsoon", /\bmonsoon look\b/], ["moonlight", /\bmoonlight look\b/], ["colour", /\b(?:technicolou?r|bollywood (?:look|colou?rs?))\b/],
  ["old", /\b(?:sepia|(?:old|vintage|retro) (?:film|movie|cinema)(?: look)?)\b/], ["dream", /\b(?:dreamy|dream) look\b/], ["natural", /\b(?:natural|normal) (?:look|colou?rs?)\b/],
];
const ROOM_WORDS: [Room, RegExp][] = [
  ["cave", /^(?:cave|tunnel)$/], ["temple", /^(?:stone |old )?temple$/], ["theatre", /^(?:theatre|theater|auditorium)$/], ["station", /^(?:(?:railway |train )?station(?: hall)?|big hall|hall)$/], ["room", /^(?:small )?room$/],
];
/** What the camera does. Never touches the sound, so it needs no model and no money. */
function parseCamera(text: string, p: Project): Action[] | null {
  if (/["“”]/.test(text) || /\b(replace|rewrite|say|says|saying)\b/.test(text)) return null;
  if (/\b(?:direct|plan|choose|do|set up) (?:all )?(?:the |my )?(?:camera|shots|camera shots|cameras)\b/.test(text)) return [{ type: "plan_camera" }];
  // "Make it sound like a cave", "sound like we are in a temple". Not "make Raghu sound like a cave troll".
  const heard = text.match(/^(?:make (?:it|everything|everyone|the (?:whole )?scene) )?(?:sound|echo) (?:like |as if )?(?:(?:we are|we're|it is|it's|they are) )?(?:in |inside )?(?:an? |the )?(.+?)[.!]?$/)?.[1];
  const room = heard && ROOM_WORDS.find(([, r]) => r.test(heard))?.[0];
  if (room) return [{ type: "set_sound", room }];
  const look = FILM_WORDS.find(([, r]) => r.test(text))?.[0];
  if (look) return [{ type: "set_picture", look }];
  const shot = SHOT_WORDS.find(([, r]) => r.test(text));
  if (!shot) return null;
  const ref = parseRef(text.replace(shot[1], " "), p.performers);
  // "Close-up on Raghu" is every line of his; "close-up on Raghu's last line" is one.
  return [{ type: "set_shot", shot: shot[0], clip: !ref ? { who: null, kind: "any", pick: "selected" } : ref.who && ref.pick === "selected" && !/\b(this|that|selected)\b/.test(text) ? { ...ref, pick: "all" } : ref }];
}

/** Timing edits. Everything here is arithmetic on the timeline; no model is asked. */
function parseTimeline(text: string, raw: string, p: Project): Action[] | null {
  const camera = parseCamera(text, p);
  if (camera) return camera;
  const secs = text.match(new RegExp(`${NUM}[\\s-]*(?:s\\b|secs?\\b|seconds?\\b)`));
  const s = secs ? count(secs[1]) : null;
  // Words being quoted say nothing about which clip is meant.
  const ref = parseRef(text.replace(/["“'‘].+["”'’]|\b(?:with|saying)\b.*$/, ""), p.performers);
  const it: Ref = ref ?? { who: null, kind: "any", pick: "selected" };
  const one = (a: Action): Action[] => [a];
  const quoted = raw.match(/["“'‘](.+?)["”'’]\s*\.?$/)?.[1] ?? raw.match(/\b(?:with|to say|saying)\s*:?\s+(.{3,})$/i)?.[1];

  if (/\bpause\b/.test(text) && /\b(longest|this|that|the)\b/.test(text) && (s !== null || /\bremove|cut\b/.test(text)) && !/\binsert|add\b/.test(text)) {
    return one({ type: "set_pause", which: /longest/.test(text) ? "longest" : "after_selected", seconds: s ?? 0 });
  }
  if (/\b(insert|add|leave)\b.*\b(silence|pause|quiet|gap)\b/.test(text)) {
    // "Before the train arrives", "after the last announcement".
    const near = text.match(/\b(before|after)\s+(.+)$/);
    if (!near || /^(?:this|here|now)\b/.test(near[2])) return one({ type: "insert_silence", at: "playhead", seconds: s ?? 1 });
    const said = parseRef(near[2], p.performers);
    const own = p.clips.filter((c) => !c.loop && (!said?.who || c.performerId === said.who) && (!said || said.who || said.kind === "any" || c.kind === said.kind)).sort((l, r) => l.start - r.start);
    const pick = said?.pick === "last" || (said?.pick === "selected" && near[1] === "after") ? own.length - 1 : typeof said?.pick === "number" ? said.pick : said?.pick === "first" || (said?.pick === "selected" && said.who) ? 0 : -1;
    const c = own[pick];
    return c ? one({ type: "insert_silence", at: near[1] === "before" ? c.start : c.start + c.duration, seconds: s ?? 1 }) : null;
  }
  if (/\b(remove|cut|delete|trim)\b.*\b(final|last)\b.*\bsec/.test(text) && s !== null) {
    const of = text.match(/\b(?:of|from)\s+(?:the\s+)?(.+)$/)?.[1];
    const inner = of && !/\b(scene|show|production|timeline|everything)\b/.test(of) ? parseRef(of, p.performers) : null;
    return one(inner ? { type: "trim_clip", clip: inner, seconds: s } : { type: "cut_ending", seconds: s });
  }
  if (/\b(remove|delete|mute)\b.*\b(environment\w*|background|ambien\w*)\b/.test(text)) return one({ type: "remove_environment" });
  // "Set it in a kitchen", "change the set to a forest".
  const where = text.match(/^(?:set|move|change|turn|take|build|make|put|shift)\s+(?:(?:the|this)\s+)?(?:set|scene|world|place|story|background|stage|location|everyone|everything|it)\s+(?:(?:in|into|to|at|as|inside|on)\s+)?((?:\S+\s*){1,5})$/)?.[1];
  const set = where && !mentioned(where, p.performers).length ? guessSet(where) : null;
  if (set) return one(set.environment === "built" ? { type: "build_world", place: set.world.place } : { type: "change_environment", environment: set.environment });
  if (s !== null && /\b(fit|exactly|total|long)\b/.test(text) && /\b(scene|whole|everything|production|show|it|total)\b/.test(text) && !/pause|fade/.test(text)) return one({ type: "fit_length", seconds: s });
  if (/\bfade\b/.test(text)) return one({ type: "fade_clip", clip: it, side: /\bfade\s*(\w+\s+)*in\b/.test(text) && !/\bout\b/.test(text) ? "in" : "out", seconds: s ?? 1 });
  const times = text.match(new RegExp(`\\brepeat\\b.*?\\b(?:${NUM}\\s*times|(twice)|(thrice))`)) ?? null;
  if (/\brepeat\b/.test(text)) return one({ type: "repeat_clip", clip: it, times: times?.[1] ? Math.min(12, Math.max(2, Math.round(count(times[1])))) : times?.[3] ? 3 : 2 });
  if (/\b(earlier|later|sooner|forward|back)\b/.test(text) && /\b(move|shift|push|bring|start|play|delay)\b/.test(text)) {
    return one({ type: "shift_clip", clip: it, seconds: (/\b(earlier|sooner)\b/.test(text) ? -1 : 1) * (s ?? 0.5) });
  }
  if (/\bbehind\b/.test(text) && it.who) return one({ type: "pass_behind", target: it.who });
  const side = text.match(/\b(?:approach\w*|come|comes|enter\w*|arrive\w*)\b.*\bfrom (?:the )?(left|right)\b/)?.[1] as "left" | "right" | undefined;
  if (side && it.who) return one({ type: "approach", target: it.who, side });
  // "With a nervous performance" describes the reading. It is not something to say.
  const manner = /\b(replace|change)\b/.test(text) ? text.match(/\bwith (?:an? |the )?(?:more |very )?(\S+) (?:performance|delivery|reading|version|take|voice|tone)\b/)?.[1] : undefined;
  if (manner && ref) {
    const emotion = EMOTION_WORDS.find(([, r]) => r.test(manner))?.[0];
    return emotion ? one({ type: "set_delivery", clip: ref, emotion }) : null;
  }
  if (/\b(replace|rewrite|change)\b/.test(text) && quoted && ref) return one({ type: "say_instead", clip: ref, text: quoted.trim() });
  if (ref && ref.pick !== "selected" && /\b(remove|delete)\b/.test(text)) return one({ type: "remove_clip", clip: ref });
  return null;
}

/** Spoken reactions the offline director can suggest. They are drafts for the person to edit. */
const REACTIONS: [RegExp, Emotion, string, string][] = [
  [/panic|terrif|scream|scared/, "scared", "अरे! अरे! ये क्या हो रहा है!", "No! No! What is happening!"],
  [/apologi[sz]e|sorry/, "sad", "असुविधा के लिए खेद है।", "We are sorry for the inconvenience."],
  [/laugh|giggle/, "cheerful", "हा हा हा हा!", "Ha ha ha ha!"],
  [/cheer|celebrate/, "cheerful", "वाह! वाह! क्या बात है!", "Yes! Yes! Wonderful!"],
];

/** "When the train arrives, stop the rain and make the pigeon panic." */
function parseEvent(text: string, p: Project, missed: string[]): Action[] | null {
  const speaks = "(?:whenever|while|when|every time) (.+?) (?:speaks?|talks?|is (?:speaking|talking))";
  const during = text.match(new RegExp(`^${speaks}\\s*,?\\s*(.+)$`)) ?? text.match(new RegExp(`^(.+?),?\\s+${speaks}[.!]?$`));
  if (during) {
    const first = /^(whenever|while|when|every time) /.test(text);
    const speaker = mentioned(during[first ? 1 : 2], p.performers)[0], wish = during[first ? 2 : 1];
    const targets = mentioned(wish, p.performers).filter((c) => c !== speaker);
    const down = /\b(quieter|quiet|hush|softer|lower|fade|turn down|down|duck)\b/, up = /\b(louder|raise|turn up|up)\b/;
    if (!speaker || !targets.length || down.test(wish) === up.test(wish)) return null;
    const rest = leftover(wish, targets, [down, up]);
    if (rest) missed.push(rest);
    return [{ type: "add_event", name: `While ${speaker.name} speaks`, when: "speaks", who: speaker.id, at: null, event: null, then: targets.map((t) => ({ do: "volume" as const, target: t.id, value: down.test(wish) ? 0.3 : 1.4, over: 0.4 })) }];
  }
  const m = text.match(/^(when|once|as soon as|after)\s+(.+?)\s+(arrives?|reaches \w+|comes in|starts?|begins?|enters?|finish\w*|ends?|stops?|leaves|moves?)\s*,?\s*(.+)$/);
  if (!m) return null;
  const who = mentioned(m[2], p.performers)[0];
  if (!who) return null;
  const when = /arriv|reach|comes/.test(m[3]) ? "arrives" : /finish|end|stop|leave/.test(m[3]) ? "ends" : /move/.test(m[3]) ? "moves" : "starts";
  const then: Extract<Action, { type: "add_event" }>["then"] = [];
  const steps: [RegExp, (t: Performer) => (typeof then)[number]][] = [
    ...REACTIONS.map(([r, emotion, hi, en]): (typeof steps)[number] => [r, (t) => ({ do: "say", target: t.id, text: t.language === "en-IN" ? en : hi, kind: "dialogue", emotion })]),
    [/\b(stop|silence|mute|end)\b/, (t) => ({ do: "stop", target: t.id, fade: 0.4 })],
    [/\b(quieter|softer|lower|fade)\b/, (t) => ({ do: "volume", target: t.id, value: 0.35, over: 1 })],
    [/\b(louder|raise)\b/, (t) => ({ do: "volume", target: t.id, value: 1.4, over: 1 })],
    [/\b(twice|double)\b.*\b(heavy|dense|thick)\b|\b(heavier|denser|thicker)\b/, (t) => ({ do: "density", target: t.id, value: 2, over: 1 })],
    [/\b(lighter|thinner)\b/, (t) => ({ do: "density", target: t.id, value: 0.5, over: 1 })],
  ];
  for (const clause of m[4].split(/,|\band\b|\bthen\b/).map((c) => c.trim()).filter(Boolean)) {
    const target = mentioned(clause, p.performers)[0];
    const step = target && steps.find(([r]) => r.test(clause));
    if (step) then.push(step[1](target));
    const rest = step ? leftover(clause, [target], [step[0]]) : clause;
    if (rest) missed.push(rest);
  }
  if (!then.length) return null;
  return [{ type: "add_event", name: `${who.name} ${m[3]}`.slice(0, 80), when, who: who.id, at: null, event: null, then }];
}

const SAYS: Partial<{ [T in Action["type"]]: (a: Extract<Action, { type: T }>, now?: Performer) => string }> = {
  set_emotion: (a) => a.emotion, remove_character: () => "removed", set_effect: (a) => (a.effect === "none" ? "no effect" : `${a.effect} effect`), solo_character: () => "heard alone",
  mute_character: (a) => (a.value ? "muted" : "back in"), schedule_action: (a) => `${a.action}s at ${a.at} s`, move_character: (a) => `walks ${a.toX < a.fromX ? "left" : "right"}`,
  set_volume: (a, now) => (now && a.value === now.gain ? "volume already at its limit" : `volume ${Math.round(a.value * 100)}%`), set_playback_rate: (a) => `speed ${a.value}×`, set_density: (a) => `density ${a.value}×`,
  set_position: (a, now) => (now && a.z < now.z ? "farther away" : "closer"), set_pan: (a) => (a.value < 0 ? "to the left" : "to the right"), set_language: () => "new language",
};
/** What will change, in words: "Raghu and Meera: scared". */
function describe(actions: readonly Action[], p: Project): string {
  const lines = new Map<string, string[]>();
  for (const a of actions) {
    const now = "target" in a ? p.performers.find((c) => c.id === a.target) : undefined;
    const what = (SAYS[a.type] as ((a: Action, now?: Performer) => string) | undefined)?.(a, now);
    if (a.type === "set_genre") lines.set(`Now ${a.genre}`, []);
    else if (a.type === "build_world" || a.type === "change_environment") lines.set(`New set: ${setName(setOf(a.type === "build_world" ? a.place : a.environment))}`, []);
    else if (a.type === "set_shot") lines.set(`Camera: ${SHOT_NAME[a.shot].toLowerCase()}`, a.clip.who ? [p.performers.find((c) => c.id === a.clip.who)?.name ?? ""] : []);
    else if (a.type === "plan_camera") lines.set("Every line has a camera shot", []);
    else if (a.type === "set_picture") lines.set(`Film look: ${FILMS[a.look].name.toLowerCase()}`, []);
    else if (a.type === "set_sound") lines.set(`Heard in: ${ROOMS[a.room].name.toLowerCase()}`, []);
    else if (what && "target" in a) lines.set(what, [...(lines.get(what) ?? []), now?.name ?? "Everyone"]);
    else lines.set("Timeline changed", []);
  }
  return [...lines].map(([what, who]) => (!who.length ? what : `${who.length > 3 ? `${who.slice(0, 2).join(", ")} and ${who.length - 2} more` : who.join(", ")}: ${what}`)).join(". ").slice(0, 240);
}

/** Words that carry no instruction of their own. Whatever is left after these and the understood words was not understood. */
const FILLER = new Set(
  ("make makes please let the a an to of be is are sound sounds more much very really little bit by now and also turn keep get have him her them his their its it that so like in into on with from scene whole " +
    "entire show speak speaks talk talks voice become becomes put move moves bring go come feel act seem seem line lines s play hear i want me us can you could just " +
    "ko ka ki ke se mein do karo kar de dilao banao bana aur " + "को का की के से में दो दे कर करो करें दीजिए दिलाओ बना बनाओ बोलो बोले और भी है हो जाए थोड़ा बहुत").normalize("NFC").split(" ")
);
function leftover(clause: string, who: readonly Performer[], used: readonly RegExp[]): string {
  let left = clause;
  for (const c of who) for (const n of [c.name, c.object]) if (n.length > 2) left = left.replaceAll(n.toLowerCase(), " ");
  // Hindi patterns are stems, so the rest of the word goes with them.
  for (const r of [...who.flatMap((c) => (c.body ? [BODY_WORDS[c.body]] : [])), ...used]) left = left.replace(new RegExp(`[\\p{L}\\p{M}]*(?:${r.source})[\\p{L}\\p{M}]*`, "giu"), " ");
  return left.split(/[^\p{L}\p{M}\p{N}']+/u).map((w) => w.replace(/^'+|'s?$/g, "")).filter((w) => w && !FILLER.has(w)).join(" ");
}

const EXCEPT = /\b(?:except(?: for)?|other than|apart from)\b(.+)$/;
const PRONOUN = /\b(him|her|them|his|their|its|it)\b/;
const NEGATIVE = /\b(not|don't|dont|never|no|without|isn't)\b|मत|नहीं/;
const DELAY = /(?:after|at|in)\s+(\S+)\s*(?:s\b|sec\w*)|(\S+)\s*सेकंड\s*(?:के\s*)?बाद/;
const BARE = /^(?:(?:except(?: for)?|other than|apart from)\s)/;

export interface Reading {
  direction: Direction | null;
  /** The parts no rule here understood. Empty means a model would have nothing to add. */
  missed: string[];
}

/** Reads a direction without any model, and says honestly which parts it could not read. */
export function readCommand(command: string, p: Project): Reading {
  const text = command.trim().toLowerCase().normalize("NFC").replace(/’/g, "'").replace(/\b(?:black (?:and|&|n) white|b ?& ?w)\b/g, "monochrome").replace(/\b(everyone|everybody|all) but\b/g, "$1 except")
    // Removing background never touches speech, so this half asks for nothing more.
    .replace(/^(?:keep|leave) (?:all )?(?:the )?(?:dialogues?|lines|speech|voices)(?: \w+)?,? (?:but|and) (?=(?:remove|delete|mute)\b.*\b(?:environment\w*|background|ambien\w*))/, "");
  const missed: string[] = [];
  const done = (actions: Action[], summary?: string): Reading => ({
    direction: actions.length ? { summary: summary ?? describe(actions, p), baseRevision: p.revision, actions: actions.slice(0, 40), origin: "offline" } : null,
    missed,
  });
  const event = parseEvent(text, p, missed);
  if (event) return done(event, "Added an event");
  missed.length = 0;
  // Doing it now is not what "when the train arrives" asks for, so a cause nobody understood stops the whole direction.
  if (/^(?:when|whenever|once|as soon as|every time)\b/.test(text)) return { direction: null, missed: [text] };

  // Two halves of one thought belong together: "the pigeon | the train angry", "except the pigeon | the train".
  const clauses: string[] = [];
  const bare = (c: string) => mentioned(c, p.performers).length > 0 && !leftover(c.replace(BARE, ""), mentioned(c, p.performers), []);
  for (const c of text.split(/[,;।]|\.(?!\d)|\b(?:and|but|then|while)\b|\s(?:और|लेकिन|पर)\s/).map((k) => k.trim()).filter(Boolean)) {
    const last = clauses.length - 1;
    if (last >= 0 && (bare(c) || bare(clauses[last]))) clauses[last] += ` and ${c}`;
    else clauses.push(c);
  }
  // New words may contain anything, so a line being replaced is never cut up.
  if (clauses.length < 2 || (/\b(replace|rewrite|change)\b/.test(text) && /["“'‘]|\b(with|saying|to say)\b/.test(text))) {
    const timed = parseTimeline(text, command.trim(), p);
    if (timed) return done(timed, ["set_shot", "plan_camera", "set_picture", "set_sound"].includes(timed[0].type) ? undefined : "1 timeline change");
  }

  if (/\b(restore|reset|start over|original scene)\b/.test(text)) {
    if (leftover(text, [], [/\b(restore|reset|start over|original|everything|back)\b/])) return { direction: null, missed: [text] };
    return done([{ type: "restore_scene" }], "Restored the original scene.");
  }

  const actions: Action[] = [];
  let before: Performer[] = [];
  let clipBefore: Ref | null = null;
  for (const clause of clauses) {
    if (clauses.length > 1) {
      const timed = parseTimeline(clause, clause, p);
      if (timed) {
        const act = timed[0];
        if ("clip" in act) {
          if (act.clip.pick === "selected" && !act.clip.who && clipBefore && PRONOUN.test(clause)) act.clip = clipBefore;
          clipBefore = act.clip;
        }
        actions.push(...timed);
        continue;
      }
    }
    const used: RegExp[] = [];
    const hit = (r: RegExp) => r.test(clause) && used.push(r) > 0;
    const first = <T,>(list: [T, RegExp][]) => list.find(([, r]) => hit(r))?.[0];

    const spared = mentioned(clause.match(EXCEPT)?.[1] ?? "", p.performers);
    if (spared.length) used.push(/\b(except(?: for)?|other than|apart from|every \w+|sounds?)\b/);
    const everyone = hit(EVERYONE) || spared.length > 0;
    const named = mentioned(clause, p.performers);
    const genre = first(GENRE_WORDS);
    const emotion = first(EMOTION_WORDS);
    const inherited = !named.length && !everyone && !genre && before.length > 0;
    const who = spared.length ? p.performers.filter((c) => !spared.includes(c)) : named.length ? named : everyone ? [...p.performers] : inherited ? before : [];
    // "All" stays one action where the action allows it.
    const targets = everyone && !spared.length && !named.length ? ["all"] : who.map((c) => c.id);
    const acts: Action[] = [];
    const each = (make: (t: string) => Action) => acts.push(...targets.map(make));

    if (genre && !named.length && !spared.length) acts.push({ type: "set_genre", genre });
    const language = first(LANGUAGE_WORDS);
    if (language) acts.push(...(targets.length ? targets : ["all"]).map((target): Action => ({ type: "set_language", target, language })));

    const said = clause.match(DELAY);
    const seconds = said ? NUMBERS[said[1] ?? said[2]] ?? Number(said[1] ?? said[2]) : NaN;
    const side = clause.match(/from (left|right) to (left|right)/);
    if (targets.length && Number.isFinite(seconds) && hit(/\b(stop|end|start|begin|enter)\b|रोक|बंद|शुरू/)) {
      used.push(DELAY);
      each((target) => ({ type: "schedule_action", target, action: /\b(stop|end)\b|रोक|बंद/.test(clause) ? "stop" : "start", at: seconds }));
    } else if (side && targets.length) {
      used.push(/from (left|right) to (left|right)/);
      each((target) => ({ type: "move_character", target, fromX: side[1] === "left" ? -7 : 7, toX: side[2] === "left" ? -7 : 7 }));
    } else if (targets.length) {
      if (emotion && !(emotion === "scared" && genre && !named.length)) each((target) => ({ type: "set_emotion", target, emotion }));
      const effect = first([["radio", /\b(radio|telephone|phone)\b|रेडियो/], ["hall", /\b(echo\w*|hall|reverb)\b|गूंज|गूँज/]] as ["radio" | "hall", RegExp][]);
      if (effect) each((target) => ({ type: "set_effect", target, effect: hit(/\b(remove|delete|turn off|stop|no|without)\b/) ? "none" : effect }));
      else if (hit(/\bunmute\b|वापस/)) each((target) => ({ type: "mute_character", target, value: false }));
      else if (hit(/\b(remove|delete)\b|हटा/)) each((target) => ({ type: "remove_character", target }));
      else if (hit(/\b(mute|silence|stop|turn off)\b|\bturn\b.*\boff\b|चुप|बंद|रोक/)) each((target) => ({ type: "mute_character", target, value: true }));
      if (hit(/main character|\b(lead|hero|star)\b/)) each((target) => ({ type: "set_volume", target, value: 1 })), each((target) => ({ type: "set_position", target, x: 0, z: 0 })), each((target) => ({ type: "set_emotion", target, emotion: "proud" }));

      const change = (r: RegExp, make: (c: Performer) => Action[]) => hit(r) && acts.push(...who.flatMap(make));
      const volume = (by: number) => (c: Performer): Action[] => [{ type: "set_volume", target: c.id, value: Math.min(1, Math.max(0.05, clean(c.gain + by))) }];
      const rate = (by: number) => (c: Performer): Action[] => [{ type: "set_playback_rate", target: c.id, value: Math.min(2, Math.max(0.5, clean(c.rate * by))) }];
      const depth = (by: number) => (c: Performer): Action[] => [{ type: "set_position", target: c.id, x: c.x, z: Math.min(1, Math.max(-12, c.z + by)) }];
      change(/\b(twice|double)\b.*\b(heavy|dense|fast)|\bheavier\b|\bdenser\b|तेज़|तेज/, (c) => [
        { type: "set_density", target: c.id, value: Math.min(4, clean(c.density * 2)) }, { type: "set_volume", target: c.id, value: Math.min(1, clean(c.gain * 1.2)) },
      ]);
      change(/\blighter\b/, (c) => [{ type: "set_density", target: c.id, value: Math.max(0.25, clean(c.density / 2)) }]);
      change(/\blouder\b|\bturn\b.*\bup\b|ज़ोर/, volume(0.25));
      change(/\b(quieter|softer)\b|\bturn\b.*\bdown\b|धीम|धीरे/, volume(-0.25));
      change(/\bfaster\b|जल्दी/, rate(1.25));
      change(/\bslower\b/, rate(0.8));
      change(/\b(farther|further|distant|far away)\b|दूर/, depth(-5));
      change(/\b(closer|nearer)\b|पास/, depth(3));
      change(/\bto the left\b|बाएं/, (c) => [{ type: "set_pan", target: c.id, value: -0.8 }]);
      change(/\bto the right\b|दाएं/, (c) => [{ type: "set_pan", target: c.id, value: 0.8 }]);
      if (!acts.length && hit(/\b(solo|only|just)\b|सिर्फ|केवल/)) each((target) => ({ type: "solo_character", target, value: true }));
    }

    const rest = leftover(clause, [...named, ...spared], used);
    // Half a sentence must not become the opposite of what was asked, or cost anyone their part.
    const risky = rest && (NEGATIVE.test(rest) || inherited || acts.some((a) => a.type === "remove_character"));
    if (acts.length && !risky) actions.push(...acts);
    if (rest || (!acts.length && who.length)) missed.push(acts.length && !risky ? rest : clause);
    if (who.length) before = who;
  }
  return done(actions);
}
export const parseCommand = (command: string, p: Project): Direction | null => readCommand(command, p).direction;
