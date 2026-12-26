import { z } from "zod";
import { lookOf, LOOK_NAMES, type Look } from "../project/looks.ts";
import { DETAILS, guessSet, PLACES, PROPS, readScene, type Detail, type Place, type Prop } from "../project/world.ts";

/*
 * What the director can change about the stage itself, as data. The same shapes come from the words typed (read here, free and at once)
 * and from Sarvam 105B (checked here, field by field). Nothing in this file draws anything.
 */

export const WEATHERS = ["rain", "snow", "petals", "leaves", "fireflies", "embers", "bubbles", "mist", "dust"] as const;
export const SKY_NAMES = ["night", "dawn", "day", "sunset", "storm"] as const;
export const SCENE_PLACES = ["moon", ...PLACES.filter((p) => p !== "elsewhere")] as const;
export const MOTIONS = ["fly", "float", "walk", "stand"] as const;
export const SPOTS = ["front", "left", "right", "back", "sky", "roof"] as const;
export type Weather = (typeof WEATHERS)[number];
export type SkyName = (typeof SKY_NAMES)[number];
export type ScenePlace = "moon" | Exclude<Place, "elsewhere">;
export const MOST_GUESTS = 8, MOST_BODIES = 24;

const hex = z.string().regex(/^#[0-9a-f]{6}$/i);
/**
 * How to build something nobody has modelled. Sarvam decides what kind of thing it is, its shape and its colours; the stage has
 * well-made parts for each kind. Choices from lists only, never geometry and never code.
 */
export const PlanSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("creature"), legs: z.union([z.literal(0), z.literal(2), z.literal(4)]).catch(4), neck: z.number().min(0).max(1).catch(0.2), long: z.number().min(0.6).max(1.6).catch(1),
    head: z.enum(["round", "long", "beak"]).catch("round"), top: z.enum(["none", "ears", "horns", "crest", "mane"]).catch("none"), back: z.enum(["none", "spikes", "hump", "shell"]).catch("none"),
    wings: z.enum(["none", "feather", "bat"]).catch("none"), tail: z.enum(["none", "short", "long", "fan"]).catch("short"), fire: z.boolean().catch(false), main: hex.catch("#8a7a5c"), belly: hex.catch("#e6d6b0"), accent: hex.catch("#d8a23c"),
  }),
  z.object({ type: z.literal("vehicle"), body: z.enum(["car", "bus", "truck", "bike"]).catch("car"), main: hex.catch("#c9342c"), accent: hex.catch("#f2efe6") }),
  z.object({ type: z.literal("building"), roof: z.enum(["dome", "flat", "point"]).catch("point"), towers: z.number().int().min(0).max(4).catch(0), floors: z.number().int().min(1).max(4).catch(1), main: hex.catch("#e8dcc4"), accent: hex.catch("#b8862e") }),
  z.object({ type: z.literal("cutout"), emoji: z.string().max(16).regex(/^\p{Extended_Pictographic}[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f\p{Emoji}]*$/u) }),
]);
export type ScenePlan = z.infer<typeof PlanSchema>;

const words = (n: number) => z.string().transform((s) => s.replace(/[<>{}]/g, "").replace(/\s+/g, " ").trim().slice(0, n));
export const GuestSchema = z.object({
  id: z.string().regex(/^guest-\d{1,6}$/),
  /** What it is called on stage. */
  name: words(40).pipe(z.string().min(1)),
  of: z.enum(["look", "prop", "small", "custom"]),
  kind: words(40),
  count: z.number().int().min(1).max(12),
  size: z.number().min(0.4).max(2.4),
  color: hex.nullable(),
  motion: z.enum(MOTIONS),
  spot: z.enum(SPOTS),
  says: words(180),
  en: words(180),
  plan: PlanSchema.nullable(),
}).refine((g) => (g.of === "look" ? (LOOK_NAMES as string[]).includes(g.kind) : g.of === "prop" ? (PROPS as readonly string[]).includes(g.kind) : g.of === "small" ? (DETAILS as readonly string[]).includes(g.kind) : g.plan !== null), "Unknown thing");
export type Guest = z.infer<typeof GuestSchema>;

export const SceneSchema = z.object({
  guests: z.array(GuestSchema).max(MOST_GUESTS),
  weather: z.array(z.enum(WEATHERS)).max(3),
  sky: z.enum(SKY_NAMES).nullable(),
  place: z.enum(SCENE_PLACES as unknown as [string, ...string[]]).nullable().transform((p) => p as ScenePlace | null),
  /** The colour of the locomotive, when it is not maroon. */
  paint: hex.nullable(),
});
export type SceneState = z.infer<typeof SceneSchema>;
export const EMPTY_SCENE: SceneState = { guests: [], weather: [], sky: null, place: null, paint: null };

export type SceneOp =
  | { op: "add"; guest: Omit<Guest, "id"> }
  | { op: "remove"; what: string }
  | { op: "change"; what: string; color?: string; size?: number; count?: number; motion?: Guest["motion"]; spot?: Guest["spot"] }
  | { op: "weather"; name: Weather; on: boolean }
  | { op: "sky"; name: SkyName }
  | { op: "place"; name: ScenePlace | null }
  | { op: "paint"; color: string | null };

/* ---------- names ---------- */

/** These are close to something we have, but drawing that instead would be a lie. Sarvam builds them. */
const NOT_QUITE = /\b(car|bus|truck|scooter|taxi|octopus|whale|helicopter|goat|guitar|sitar|harmonium|window|river|tap|shower|penguin|duck|hen|chicken|rooster|owl|submarine|satellite|cockroach|ant|bee)s?\b/i;
const singular = (w: string) => (/(?:sh|ch|x|ss)es$/.test(w) ? w.slice(0, -2) : /ies$/.test(w) ? `${w.slice(0, -3)}y` : /ves$/.test(w) ? `${w.slice(0, -3)}f` : /[^su]s$/.test(w) ? w.slice(0, -1) : w === "people" ? "person" : w === "mice" ? "mouse" : w);
const FLIERS = new Set<string>(["butterfly", "bird", "parrot", "insect", "plane", "rocket", "alien"]), FLOATERS = new Set<string>(["balloon", "kite", "ghost", "star", "fish"]);
const WALKERS = new Set<string>(["tiger", "lion", "cat", "dog", "cow", "monkey", "elephant", "mouse", "rabbit", "frog", "robot", "auto"]);
export const PEOPLE = new Set<string>(["king", "judge", "police", "doctor", "chef", "farmer", "pirate", "bride", "wizard", "teacher", "clown", "postman", "astronaut"]);

type Creature = Extract<ScenePlan, { type: "creature" }>;
const beast = (over: Partial<Creature>): Creature => ({ type: "creature", legs: 4, neck: 0.2, long: 1, head: "long", top: "ears", back: "none", wings: "none", tail: "short", fire: false, main: "#8a7a5c", belly: "#e6d6b0", accent: "#d8a23c", ...over });
/** What people ask for most, ready at once and without a request. */
const READY: [RegExp, ScenePlan][] = [
  [/dragon|ड्रैगन/i, beast({ neck: 0.55, long: 1.25, top: "horns", back: "spikes", wings: "bat", tail: "long", fire: true, main: "#2f8f52", belly: "#e8c66a", accent: "#d8472c" })],
  [/dino(?:saur)?|t-?rex|डायनासोर/i, beast({ legs: 2, neck: 0.35, long: 1.15, top: "none", back: "spikes", tail: "long", main: "#5f8f3a", belly: "#dfd08a", accent: "#b8562e" })],
  [/peacock|mor|मोर/i, beast({ legs: 2, neck: 0.55, long: 0.7, head: "beak", top: "crest", tail: "fan", main: "#1f5fb0", belly: "#1a8f8a", accent: "#e0b23c" })],
  [/horse|ghoda|घोड़ा/i, beast({ neck: 0.5, long: 1.1, top: "mane", tail: "long", main: "#8a5230", belly: "#a8683c", accent: "#2c1c14" })],
  [/unicorn/i, beast({ neck: 0.5, long: 1.1, top: "horns", tail: "long", main: "#f4eef2", belly: "#ffffff", accent: "#e58ac0" })],
  [/giraffe|जिराफ़/i, beast({ neck: 1, long: 0.9, top: "horns", tail: "short", main: "#e0a845", belly: "#f4dfae", accent: "#7a4a22" })],
  [/camel|oont|ऊँट|ऊंट/i, beast({ neck: 0.7, back: "hump", main: "#c79a5c", belly: "#dcb880", accent: "#8a6434" })],
  [/goat|bakri|बकरी/i, beast({ long: 0.85, top: "horns", main: "#efe8da", belly: "#ffffff", accent: "#6b5a48" })],
  [/bear|panda|भालू/i, beast({ neck: 0.05, long: 0.95, head: "round", main: "#5a3f2c", belly: "#b08a62", accent: "#2c1f18" })],
  [/turtle|tortoise|kachhua|कछुआ/i, beast({ neck: 0.2, long: 0.8, head: "round", top: "none", back: "shell", main: "#7f9f4c", belly: "#e0d69c", accent: "#5f6a2c" })],
  [/penguin|पेंगुइन/i, beast({ legs: 2, neck: 0.05, long: 0.6, head: "beak", top: "none", wings: "feather", tail: "none", main: "#22262f", belly: "#f6f2e8", accent: "#f0a030" })],
  [/duck|batakh|बत्तख/i, beast({ legs: 2, neck: 0.3, long: 0.75, head: "beak", top: "none", wings: "feather", main: "#f4e9c8", belly: "#ffffff", accent: "#ee9a2c" })],
  [/chicken|hen|rooster|cock|murga|murgi|मुर्ग[ाी]/i, beast({ legs: 2, neck: 0.25, long: 0.7, head: "beak", top: "crest", wings: "feather", main: "#c8602c", belly: "#e8a050", accent: "#d0281f" })],
  [/octopus|squid/i, { type: "cutout", emoji: "🐙" }], [/whale/i, { type: "cutout", emoji: "🐳" }], [/dolphin/i, { type: "cutout", emoji: "🐬" }], [/shark/i, { type: "cutout", emoji: "🦈" }], [/crab/i, { type: "cutout", emoji: "🦀" }], [/helicopter/i, { type: "cutout", emoji: "🚁" }],
  [/car|taxi|jeep|gaadi|गाड़ी|कार/i, { type: "vehicle", body: "car", main: "#d8402c", accent: "#f4efe2" }],
  [/bus|बस/i, { type: "vehicle", body: "bus", main: "#e0a02c", accent: "#b8322c" }],
  [/truck|lorry|ट्रक/i, { type: "vehicle", body: "truck", main: "#e8742c", accent: "#2f7f6a" }],
  [/motorbike|motorcycle|scooter|scooty|bullet|स्कूटर/i, { type: "vehicle", body: "bike", main: "#2f7f9f", accent: "#e8d8b0" }],
  [/taj ?mahal|taj|ताजमहल/i, { type: "building", roof: "dome", towers: 4, floors: 1, main: "#f6f1e6", accent: "#d8b45c" }],
  [/castle|fort|kila|किला/i, { type: "building", roof: "point", towers: 4, floors: 2, main: "#b9a68c", accent: "#a83c34" }],
  [/skyscraper|tower block/i, { type: "building", roof: "flat", towers: 0, floors: 4, main: "#6f8296", accent: "#ffd98a" }],
  [/house|hut|cottage|home|ghar|घर/i, { type: "building", roof: "point", towers: 0, floors: 1, main: "#e6cfa2", accent: "#b8503a" }],
];
export const planFor = (noun: string): ScenePlan | null => READY.find(([re]) => new RegExp(`(?<![\\p{L}\\p{M}])(?:${re.source.normalize("NFC")})s?(?![\\p{L}\\p{M}])`, "iu").test(noun.normalize("NFC")))?.[1] ?? null;
const motionOf = (p: ScenePlan | null): Guest["motion"] | undefined => (!p ? undefined : p.type === "creature" || p.type === "vehicle" ? "walk" : "stand");

/** Whether a direction asks for a thing, or names somebody already in the company. */
export const asksToAdd = (command: string) => ADD.test(command) && !REMOVE.test(command);
export const namesCast = (command: string) => CAST.test(command);

/** The fewest last words that still mean the same thing: "fill sky kites" is a kite. */
const nameIn = (noun: string, thing: Pick<Guest, "of" | "kind">) => {
  const all = noun.split(" ").map(singular);
  for (let i = all.length - 1; i > 0; i -= 1) if (thingFor(all.slice(i).join(" "))?.kind === thing.kind) return all.slice(i).join(" ");
  return all.join(" ");
};
/** What we have that a word names, or null. */
export function thingFor(noun: string): Pick<Guest, "of" | "kind"> | null {
  const text = noun.normalize("NFC").toLowerCase().split(/\s+/).map(singular).join(" "), plan = planFor(text) ?? planFor(noun);
  if (plan) return { of: "custom", kind: text };
  if (/\b(tree|banyan|peepal)\b|पेड़/i.test(text)) return { of: "prop", kind: "tree" };
  if (!NOT_QUITE.test(text)) {
    const look = lookOf({ name: text, object: "" });
    if (look && look !== "wave") return { of: "look", kind: look };
  }
  const seen = readScene(noun), more = seen.props.length || seen.small.length ? seen : readScene(text);
  if (more.props[0]) return { of: "prop", kind: more.props[0] };
  if (more.small[0]) return { of: "small", kind: more.small[0] };
  return null;
}
export const motionFor = (of: Guest["of"], kind: string): Guest["motion"] => (of !== "look" ? "stand" : FLIERS.has(kind) ? "fly" : FLOATERS.has(kind) ? "float" : WALKERS.has(kind) || PEOPLE.has(kind) ? "walk" : "stand");
const spotFor = (kind: string, motion: Guest["motion"]): Guest["spot"] => (motion === "fly" || motion === "float" ? "sky" : kind === "tree" ? "back" : "front");

export function newGuest(name: string, thing: Pick<Guest, "of" | "kind">, over: Partial<Omit<Guest, "id">> = {}): Omit<Guest, "id"> {
  const plan = over.plan ?? (thing.of === "custom" ? planFor(thing.kind) : null), motion = over.motion ?? motionOf(plan) ?? motionFor(thing.of, thing.kind);
  return { name: name.replace(/^./, (c) => c.toUpperCase()).slice(0, 40), ...thing, count: 1, size: 1, color: null, says: "", en: "", ...over, plan: plan && over.color && "main" in plan ? { ...plan, main: over.color } : plan, motion, spot: over.spot ?? spotFor(thing.kind, motion) };
}

/* ---------- carrying it out ---------- */

const sameThing = (g: Guest, what: string) => {
  const a = singular(g.name.toLowerCase()), b = what.toLowerCase().split(/\s+/).map(singular).join(" ");
  return a === b || a.split(" ").includes(b) || b.split(" ").includes(a) || thingFor(what)?.kind === g.kind;
};
const target = (s: SceneState, what: string): Guest[] => (/^(it|them|this|that|इसे|उसे)$/i.test(what) ? s.guests.slice(-1) : /^(all|everything|everyone|everybody|guests)$/i.test(what) ? s.guests : s.guests.filter((g) => sameThing(g, what)));

/** The scene after some changes. The input is never touched. */
export function applyScene(s: SceneState, ops: readonly SceneOp[]): SceneState {
  let out = s;
  for (const o of ops) {
    if (o.op === "add") {
      const id = `guest-${out.guests.reduce((n, g) => Math.max(n, Number(g.id.slice(6))), 0) + 1}`;
      const guests = [...out.guests, { ...o.guest, id }].slice(-MOST_GUESTS);
      // A crowd makes room by getting smaller, oldest first.
      let room = MOST_BODIES;
      out = { ...out, guests: guests.reverse().flatMap((g) => { const count = Math.min(g.count, room); room -= count; return !count ? [] : count === g.count ? [g] : [{ ...g, count }]; }).reverse() };
    } else if (o.op === "remove") {
      const gone = new Set(target(out, o.what).map((g) => g.id));
      out = { ...out, guests: out.guests.filter((g) => !gone.has(g.id)) };
    } else if (o.op === "change") {
      const who = new Set(target(out, o.what).map((g) => g.id));
      out = { ...out, guests: out.guests.map((g) => (who.has(g.id) ? { ...g, color: o.color ?? g.color, plan: g.plan && o.color && "main" in g.plan ? { ...g.plan, main: o.color } : g.plan, size: Math.max(0.4, Math.min(2.4, g.size * (o.size ?? 1))), count: o.count ?? g.count, motion: o.motion ?? g.motion, spot: o.spot ?? (o.motion ? spotFor(g.kind, o.motion) : g.spot) } : g)) };
    } else if (o.op === "weather") {
      const rest = out.weather.filter((w) => w !== o.name);
      out = { ...out, weather: o.on ? [...rest, o.name].slice(-3) : rest };
    } else if (o.op === "sky") out = { ...out, sky: o.name };
    else if (o.op === "place") out = { ...out, place: o.name, sky: null };
    else out = { ...out, paint: o.color };
  }
  return out;
}

/* ---------- reading words ---------- */

const COLOURS: [RegExp, string, string][] = ([
  ["red|laal|lal|लाल", "#c9342c", "red"], ["orange|narangi|नारंगी|saffron|kesari", "#e8812b", "orange"], ["yellow|peela|peeli|पीला|पीली|पीले", "#eec23a", "yellow"], ["gold|golden|sunehra|सुनहर[ाीे]", "#e0ac3c", "gold"], ["green|hara|hari|हरा|हरी|हरे", "#3f9a4c", "green"],
  ["blue|neela|neeli|नीला|नीली|नीले", "#2f6fc4", "blue"], ["purple|violet|baingani|बैंगनी", "#8250c4", "purple"], ["pink|gulabi|गुलाबी", "#ea6fa4", "pink"], ["white|safed|सफ़ेद|सफेद", "#f2efe6", "white"], ["black|kaala|kaali|kala|काला|काली|काले", "#26262c", "black"],
  ["brown|bhura|भूरा", "#80532f", "brown"], ["silver|grey|gray", "#a4acb6", "silver"], ["teal|turquoise|cyan", "#2fa9a4", "teal"],
] as const).map(([w, c, n]) => [new RegExp(`(?<![\\p{L}\\p{M}])(${w.normalize("NFC")})(?![\\p{L}\\p{M}])`, "iu"), c, n]);
const colourIn = (t: string) => COLOURS.find(([re]) => re.test(t))?.[1];
const B = (src: string) => new RegExp(`(?<![\\p{L}\\p{M}])(?:${src.normalize("NFC")})(?![\\p{L}\\p{M}])`, "iu");

const ADD = B("add|put|fill|bring(?: in)?|place|give (?:me|us)|show(?: me)?|show us|make|create|draw|build|spawn|insert|drop|summon|call|throw in|include|introduce|get|i want|i need|want|let there be|there (?:is|are)|have|lao|laao|daalo|dalo|jodo|banao|chahiye|लाओ|डालो|जोड़ो|बनाओ|चाहिए|रखो|दिखाओ");
const REMOVE = B("remove|delete|erase|take away|take out|take off|get rid of|no more|without|clear|hide|lose|kick out|send away|hatao|hata do|nikalo|हटाओ|हटा दो|निकालो|मिटाओ");
const STOP = B("no|stop|end|without|remove|clear|no more|turn off|rok(?:o)?|band karo|बंद|रोको|मत|हटाओ");
const GO = /\b(?:to|into|in|on|at|onto|inside|like)\b|में|पर/i;
const MOVE = B("go|take (?:us|me|it|them|the (?:station|train|show|scene))|move|travel|fly (?:us|me)|turn|change|make|put|bring|switch|transform|set|teleport|send|let'?s|imagine|chalo|le chalo|बनाओ|चलो|ले चलो|बदल");
const WEATHER_WORDS: [Weather, RegExp][] = [
  ["rain", B("rain(?:ing|y|s|fall)?|baarish|barish|बारिश|downpour|drizzle")], ["snow", B("snow(?:ing|y|s|fall|flakes?)?|barf|बर्फ़?|blizzard")], ["petals", B("petals?|flower rain|phool barsao|पंखुड़ियाँ|confetti")], ["leaves", B("(?:falling |autumn )?leaves|patte|पत्ते")],
  ["fireflies", B("fireflies|firefly|jugnu|जुगनू")], ["embers", B("embers?|sparks?|fireworks?")], ["bubbles", B("bubbles?|bulbule|बुलबुले")], ["mist", B("mist(?:y)?|fog(?:gy)?|haze|smok(?:e|y)|kohra|कोहरा|धुंध")], ["dust", B("dust(?:y)?|sandstorm|dhool|धूल")],
];
const SKY_WORDS: [SkyName, RegExp][] = [
  ["storm", B("storm(?:y)?|thunderstorm|cyclone|monsoon|toofan|तूफ़ान|तूफान")], ["dawn", B("dawn|sunrise|(?:early )?morning|subah|सुबह|भोर")], ["sunset", B("sunset|dusk|evening|golden hour|shaam|शाम")],
  ["night", B("night(?:time)?|midnight|raat|रात")], ["day", B("day(?:time|light)?|noon|afternoon|sunny|bright sky|din|dopahar|दिन|दोपहर|धूप")],
];
const HOME = /\b(?:back to (?:the )?(?:station|normal|platform)|reset(?: (?:the )?(?:scene|stage|station|everything))?|original (?:scene|station)|(?:undo|clear) everything|start over)\b|वापस स्टेशन/i;
const MOON = B("(?:on|to|onto|into|at) the moon|moon surface|lunar|chaand par|चाँद पर|चांद पर");
/** The performers and what they can be told belong to the other half of the director. */
const CAST = B("train|engine|rain|bell|pigeon|(?:foot)?steps|thunder|clock|wind|chai|tea stall|announcer|station master|raghu|pintu|chintu|meera|ट्रेन|कबूतर|घंटी|घड़ी|चाय|बादल|हवा");
const ACTING = B("louder|loud|quieter|softer|soft|slower|faster|slow|fast|sad(?:der)?|happ(?:y|ier)|cheerful|scared|tired|angry|shy|whisper(?:ing)?|opera|mute|unmute|solo|volume|voice|speak(?:s|ing)?|sing(?:s|ing)?|talk(?:s|ing)?|left|right|role|mood|act(?:s|ing)?");
const NUMBERS: Record<string, number> = { one: 1, ek: 1, two: 2, do: 2, pair: 2, couple: 2, three: 3, teen: 3, few: 3, some: 3, four: 4, char: 4, five: 5, paanch: 5, several: 5, six: 6, seven: 7, eight: 8, many: 8, flock: 8, herd: 6, swarm: 10, nine: 9, ten: 10, das: 10, dozen: 12, lots: 10, hundred: 12, hundreds: 12, thousand: 12, "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पाँच": 5, "बहुत": 8 };
const FILLER = /\b(?:please|a|an|the|some|few|couple|pair|of|lots?|many|several|flock|herd|swarm|group|bunch|little|tiny|small|big|bigger|huge|giant|large|more|another|new|really|very|just|also|here|there|now|flying|walking|dancing|floating|standing|running|sitting|sleeping|talking|for me|to (?:the )?(?:scene|stage|station|platform)|in (?:the )?(?:scene|stage|station)|on (?:the )?(?:stage|platform)|with|my|our|us|me|one|two|three|four|five|six|seven|eight|nine|ten|dozen|hundreds?|thousand|ek|teen|char|koi|zara|\d+)\b|कृपया|एक|दो|तीन|चार|पाँच|बहुत|सारे|यहाँ|मंच पर|स्टेशन पर|कुछ/gi;

/** Every word worth knowing, so a slip of the finger still finds it. */
const KNOWN = [...new Set([
  ...LOOK_NAMES, ...PROPS, ...DETAILS, ...PLACES, ...WEATHERS, ...SKY_NAMES, ..."butterfly butterflies balloon balloons tiger elephant monkey parrot rabbit robot alien ghost rocket umbrella mountain flower kettle pressure cooker autorickshaw snowing raining morning evening midnight sunrise afternoon bigger smaller purple yellow orange remove station peacock dragon dinosaur giraffe penguin turtle castle camel horse wizard pirate astronaut snowman lantern underwater horror comedy drama detective chaos".split(" "),
].flatMap((w) => w.split(" ")).filter((w) => w.length > 4))];
/** One letter doubled, dropped or swapped. A changed letter is left alone: "horse" is not a misspelt "house". */
export function fixTypo(word: string): string {
  if (word.length < 5 || !/^[a-z]+$/.test(word) || KNOWN.includes(word) || KNOWN.includes(singular(word))) return word;
  const near = (a: string, b: string) => {
    if (a.length === b.length) { const i = [...a].findIndex((c, k) => c !== b[k]); return i >= 0 && a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2); }
    const [s, l] = a.length < b.length ? [a, b] : [b, a];
    if (l.length - s.length !== 1) return false;
    let i = 0;
    while (i < s.length && s[i] === l[i]) i += 1;
    return s.slice(i) === l.slice(i + 1);
  };
  return KNOWN.find((k) => near(word, k)) ?? word;
}

const spotIn = (t: string): Guest["spot"] | undefined =>
  /\b(?:on|over|onto|atop)\b.{0,12}\b(?:train|engine|roof)\b|\broof\b|ट्रेन पर|छत पर/i.test(t) ? "roof" : /\b(?:in|into|across|up in) the (?:sky|air)\b|\babove\b|\boverhead\b|आसमान/i.test(t) ? "sky"
    : /\bleft\b|बाएँ|बाएं/i.test(t) ? "left" : /\bright\b|दाएँ|दाएं/i.test(t) ? "right" : /\bbehind\b|\bback(?:ground)?\b|पीछे/i.test(t) ? "back" : /\bfront\b|सामने/i.test(t) ? "front" : undefined;
const motionIn = (t: string): Guest["motion"] | undefined =>
  /\bfly(?:ing)?\b|\bfl(?:ies|utter\w*)\b|उड़/i.test(t) ? "fly" : /\bfloat\w*|\bhover\w*/i.test(t) ? "float" : /\bwalk\w*|\brun(?:ning|s)?\b|\bdanc\w+|\bmarch\w*|चल/i.test(t) ? "walk" : /\b(?:stand|sit|stay|stop moving|still|sleep)\w*/i.test(t) ? "stand" : undefined;
const sizeIn = (t: string): number | undefined => (/\b(?:giant|huge|enormous|gigantic|massive)\b|विशाल/i.test(t) ? 1.8 : /\b(?:big|bigger|larger|large|taller|grow)\b|बड़[ाीे]/i.test(t) ? 1.4 : /\b(?:tiny|mini)\b/i.test(t) ? 0.55 : /\b(?:small|smaller|little|shrink|shorter)\b|छोट[ाीे]/i.test(t) ? 0.7 : undefined);
const countIn = (t: string, plural: boolean): number => {
  const digits = /\b(\d{1,4})\b/.exec(t);
  if (digits) return Math.max(1, Math.min(12, Number(digits[1])));
  // "do" is Hindi for two, and English for nothing at all.
  const word = t.split(/[^\p{L}\p{M}]+/u).find((w) => w in NUMBERS && w !== "do" && w !== "one");
  return word ? NUMBERS[word] : plural ? 5 : 1;
};

const OpSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add"), guest: z.record(z.unknown()).transform((g, ctx) => {
    const ok = GuestSchema.safeParse({ ...g, id: "guest-1" });
    if (!ok.success) { ctx.addIssue({ code: "custom", message: "Unknown thing" }); return z.NEVER; }
    const { id: _, ...guest } = ok.data;
    return guest;
  }) }),
  z.object({ op: z.literal("remove"), what: words(60) }),
  z.object({ op: z.literal("change"), what: words(60), color: hex.optional(), size: z.number().min(0.4).max(2.4).optional(), count: z.number().int().min(1).max(12).optional(), motion: z.enum(MOTIONS).optional(), spot: z.enum(SPOTS).optional() }),
  z.object({ op: z.literal("weather"), name: z.enum(WEATHERS), on: z.boolean() }),
  z.object({ op: z.literal("sky"), name: z.enum(SKY_NAMES) }),
  z.object({ op: z.literal("place"), name: SceneSchema.shape.place }),
  z.object({ op: z.literal("paint"), color: hex.nullable() }),
]);
/** The strict check for changes that have already been put in our own words. Null when anything is off. */
export function checkScene(raw: unknown): SceneOp[] | null {
  const ok = z.array(OpSchema).max(16).safeParse(raw);
  return ok.success ? ok.data : null;
}

export interface SceneReading { ops: SceneOp[]; /** Why something asked for did not happen. */ note?: string; /** What was not about the scene, for the rest of the director. */ rest: string }

/** Reads what a direction says about the scene. Free, offline and immediate. */
export function readSceneCommand(command: string, now: SceneState = EMPTY_SCENE): SceneReading {
  const text = command.normalize("NFC").trim().split(/(\s+)/).map((w) => { const m = /^([^\p{L}]*)([a-z]+)([^\p{L}]*)$/iu.exec(w); return m ? m[1] + (fixTypo(m[2].toLowerCase()) === m[2].toLowerCase() ? m[2] : fixTypo(m[2].toLowerCase())) + m[3] : w; }).join("");
  if (HOME.test(text)) return { ops: [{ op: "place", name: null }, { op: "remove", what: "all" }, { op: "paint", color: null }, ...now.weather.map((name) => ({ op: "weather" as const, name, on: false }))], rest: "" };
  const ops: SceneOp[] = [], rest: string[] = [];
  let verb: "add" | "remove" | null = null;
  let seen = now, note: string | undefined;
  const push = (...list: SceneOp[]) => { ops.push(...list); seen = applyScene(seen, list); };
  for (const raw of text.split(/[,.;!।]+|\s+(?:and then|and|then|plus|but|और|फिर|लेकिन|aur)\s+/i)) {
    const clause = raw.trim();
    if (!clause) continue;
    const removing = REMOVE.test(clause), adding = !removing && ADD.test(clause), verbless = !removing && !adding;
    if (removing) verb = "remove"; else if (adding) verb = "add";
    const paint = colourIn(clause);

    // 1. Places: "take us to the beach", "turn the station into a forest", "underwater", "on the moon".
    if (!removing && MOON.test(clause)) { push({ op: "place", name: "moon" }); continue; }
    const set = !removing ? guessSet(clause.replace(/\b(?:the |this )?(?:railway |train )?(?:station|platform|train|stage|show|scene)\b/gi, " ")) : null;
    const alone = clause.split(/\s+/).length <= 3 && verbless, become = /\b(?:make|turn|change) (?:it|this|the (?:station|scene|stage|place|platform))\s+(?:in ?to |to |look like |like )?(?:a|an|the)\b/i.test(clause);
    // "Let it snow" is weather. "Take us to the snowy mountains" is a place.
    const wintry = set?.world?.place === "snow" && !/\b(?:snowy|snow (?:land|world|village|field|mountains?))\b/i.test(clause);
    if (set?.environment === "built" && set.world.place !== "elsewhere" && !wintry && (become || (MOVE.test(clause) && GO.test(clause) && !/\b(?:add|put a|put some|bring a)\b/i.test(clause)) || (alone && !thingFor(clause)) || /\bunder ?water\b|पानी के नीचे/i.test(clause))) {
      push({ op: "place", name: set.world.place as ScenePlace });
      if (set.world.place !== "snow" && /\bsnowy?\b/i.test(clause)) push({ op: "weather", name: "snow", on: true });
      continue;
    }

    // 2. Weather and the hour: "let it snow", "stop the rain", "make it morning".
    const weather = WEATHER_WORDS.filter(([, re]) => re.test(clause)).map(([k]) => k);
    if (weather.length && !(CAST.test(clause) && ACTING.test(clause)) && !/snow ?man/i.test(clause)) { push(...weather.map((name) => ({ op: "weather" as const, name, on: !(STOP.test(clause) || (verb === "remove" && verbless)) }))); continue; }
    const sky = SKY_WORDS.find(([, re]) => re.test(clause))?.[0];
    if (sky && !removing && !thingFor(clause.replace(FILLER, " ").replace(SKY_WORDS.find(([k]) => k === sky)![1], " ").replace(new RegExp(ADD.source, "giu"), " "))) { push({ op: "sky", name: sky }); continue; }

    // 3. Something that is already here: "make it bigger", "make the butterfly blue", "remove the tiger".
    const noun = clause.replace(new RegExp(REMOVE.source, "giu"), " ").replace(new RegExp(ADD.source, "giu"), " ").replace(/\b(?:on|near|next to|beside|under|over|above|behind|in front of|by|at|in|into|inside|onto|across|around|to|from|that|who|which|so)\b.*$/i, " ")
      .replace(/(?:ट्रेन|आसमान|छत) (?:पर|में)/g, " ").replace(FILLER, " ").replace(new RegExp(COLOURS.map(([re]) => re.source).join("|"), "giu"), " ").replace(/[^\p{L}\p{M}\s'-]/gu, " ").replace(/\s+/g, " ").trim();
    if (removing || (verb === "remove" && verbless)) {
      const what = /\b(?:all|every(?:thing|one|body))\b|सब/i.test(clause) ? "all" : /\b(?:it|them|that|this)\b|इसे|उसे/i.test(clause) ? "it" : noun;
      if (target(seen, what).length) { push({ op: "remove", what }); continue; }
      if (what === noun && noun && !CAST.test(clause)) note = `There is no ${noun} on stage.`;
      else rest.push(clause);
      continue;
    }
    const size = sizeIn(clause), motion = motionIn(clause), spot = spotIn(clause);
    const pronoun = /\b(?:it|them|this|that)\b|इसे|उसे/i.test(clause), about = pronoun ? "it" : noun.replace(/\b(?:bigger|smaller|larger|taller|fly|walk|float|stand|grow|shrink|dance|run|sit|move|go)\b/gi, " ").replace(/\s+/g, " ").trim();
    if (/\b(?:train|engine)\b|ट्रेन/i.test(clause) && paint && !spot && !ACTING.test(clause)) { push({ op: "paint", color: paint }); continue; }
    const news = /\b(?:add|another|more|bring|spawn|a|an|\d+)\b|लाओ|डालो|जोड़ो/i.test(clause);
    if ((paint || size || motion || spot) && !news && about && target(seen, about).length) { push({ op: "change", what: about, ...(paint && { color: paint }), ...(size && { size }), ...(motion && { motion }), ...(spot && { spot }) }); continue; }

    // 4. Something new.
    const acting = ACTING.test(clause.replace(/\b(?:on|to|at) the (?:left|right)\b/gi, " "));
    const thing = noun && noun.split(" ").length <= 4 && !pronoun ? thingFor(noun) : null;
    if (thing && !acting && (adding || (verb === "add" && verbless) || (verbless && clause.split(/\s+/).length <= 3)) && !(CAST.test(noun) && !/\b(?:add|another|more)\b/i.test(clause))) {
      const last = noun.split(" ").at(-1)!, plural = singular(last) !== last;
      push({ op: "add", guest: newGuest(nameIn(noun, thing), thing, { count: countIn(clause.toLowerCase(), plural), ...(paint && { color: paint }), ...(size && { size }), ...(motion && { motion }), ...(spot && { spot }) }) });
      continue;
    }
    // Keep the verb, so the rest still reads as a direction on its own.
    rest.push(verbless && verb === "add" && !acting && !CAST.test(clause) ? `add ${clause}` : clause);
  }
  return { ops, rest: rest.join(", "), note };
}

/* ---------- checking a model's answer ---------- */

const num = (v: unknown, d: number) => { const n = typeof v === "string" ? parseFloat(v) : v; return typeof n === "number" && Number.isFinite(n) ? n : d; };
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | undefined => list.find((k) => k === String(v ?? "").toLowerCase());
const colour = (v: unknown) => (typeof v === "string" ? (/^#[0-9a-f]{6}$/i.test(v) ? v : colourIn(v)) : undefined);
/** Keeps what is usable of the scene changes a model proposes and drops the rest. Its things are ours when we have them. */
export function repairScene(raw: unknown): SceneOp[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 8).flatMap((item): SceneOp[] => {
    const r = (item ?? {}) as Record<string, unknown>, thing = typeof r.thing === "string" ? r.thing.replace(/[<>{}]/g, "").trim().slice(0, 40) : "", color = colour(r.color);
    switch (r.op) {
      case "add": {
        if (!thing) return [];
        const kind = typeof r.kind === "string" ? r.kind.toLowerCase() : "", ready = planFor(thing), given = PlanSchema.safeParse(r.plan);
        const known = kind === "person" ? { of: "look" as const, kind: "teacher" } : ready ? { of: "custom" as const, kind: thing.toLowerCase() } : thingFor(thing) ?? (kind && kind !== "custom" ? thingFor(kind) : null);
        const plan = ready ?? (!known && given.success ? given.data : null);
        if (!known && !plan) return [];
        const guest = { id: "guest-1", ...newGuest(thing, known ?? { of: "custom", kind: "custom" }, {
          count: Math.round(Math.max(1, Math.min(12, num(r.count, 1)))), size: Math.max(0.4, Math.min(2.4, num(r.size, 1))), color: color && known && !plan ? color : null, plan,
          motion: oneOf(MOTIONS, r.motion) ?? motionOf(plan), spot: oneOf(SPOTS, r.where), says: typeof r.says === "string" ? r.says : "", en: typeof r.en === "string" ? r.en : "",
        }) };
        const ok = GuestSchema.safeParse(guest);
        if (!ok.success) return [];
        const { id: _, ...clean } = ok.data;
        return [{ op: "add", guest: clean }];
      }
      case "remove": return thing ? [{ op: "remove", what: thing }] : [];
      case "change": return thing ? [{ op: "change", what: thing, ...(color && { color }), ...(r.size !== undefined && { size: Math.max(0.4, Math.min(2.4, num(r.size, 1))) }), ...(oneOf(MOTIONS, r.motion) && { motion: oneOf(MOTIONS, r.motion) }), ...(oneOf(SPOTS, r.where) && { spot: oneOf(SPOTS, r.where) }) }] : [];
      case "weather": { const name = oneOf(WEATHERS, r.name); return name ? [{ op: "weather", name, on: r.on !== false }] : []; }
      case "sky": { const name = oneOf(SKY_NAMES, r.name); return name ? [{ op: "sky", name }] : []; }
      case "place": { if (String(r.name).toLowerCase() === "station") return [{ op: "place", name: null }]; const name = oneOf(SCENE_PLACES as readonly string[], r.name); return name ? [{ op: "place", name: name as ScenePlace }] : []; }
      case "paint": return color ? [{ op: "paint", color }] : [];
      default: return [];
    }
  });
}

/** What changed, in plain words. */
export function tellScene(before: SceneState, after: SceneState): string {
  const said: string[] = [], had = new Map(before.guests.map((g) => [g.id, g])), many = (g: Guest) => (g.count > 1 ? `${g.count} × ${g.name.toLowerCase()}` : g.name.toLowerCase());
  const came = after.guests.filter((g) => !had.has(g.id)), left = before.guests.filter((g) => !after.guests.some((h) => h.id === g.id)), other = after.guests.filter((g) => had.has(g.id) && had.get(g.id) !== g);
  if (came.length) said.push(`On stage: ${came.map(many).join(", ")}`);
  if (left.length) said.push(`Gone: ${left.map(many).join(", ")}`);
  if (other.length) said.push(`Changed: ${other.map(many).join(", ")}`);
  if (after.place !== before.place) said.push(after.place ? `Place: ${after.place}` : "Back at the station");
  if (after.sky !== before.sky && after.sky) said.push(`Sky: ${after.sky}`);
  const more = after.weather.filter((w) => !before.weather.includes(w)), less = before.weather.filter((w) => !after.weather.includes(w));
  if (more.length) said.push(`In the air: ${more.join(", ")}`);
  if (less.length) said.push(`Stopped: ${less.join(", ")}`);
  if (after.paint !== before.paint) said.push("The train has new paint");
  return said.length ? `${said.join(". ")}.` : "";
}
export type { Detail, Look, Prop };
