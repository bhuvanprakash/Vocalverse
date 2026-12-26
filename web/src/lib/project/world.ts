import { z } from "zod";

/** What a built set can be made of. All of it is drawn in code from the same surfaces as the station, so a new world downloads nothing. */
export const BACKDROPS = ["room", "arches", "brick", "houses", "hills", "trees", "sea", "space", "peaks", "skyline", "cave", "reef", "glass", "stage", "shrine", "mansion"] as const;
export const FLOORS = ["stone", "wood", "tile", "grass", "sand", "metal", "snow", "earth", "carpet", "deck"] as const;
export const SKIES = ["night", "dawn", "day", "sunset", "storm"] as const;
export const PROPS = [
  "stove", "shelf", "table", "chairs", "desk", "bed", "throne", "blackboard", "screens", "stall", "canopy", "bench", "trunks", "pots", "rocks", "train",
  "lamp", "tree", "plants", "pillar", "bell", "signal", "auto", "boat", "clock", "flags", "moon",
  "fridge", "sink", "sofa", "tv", "bath", "mirror", "barrels", "crates", "campfire", "tent", "hut", "cactus", "palm", "umbrella", "fountain", "graves", "candles", "coral", "chest", "postbox",
  "cell", "speakers", "drums", "mast", "plane", "machine", "portraits", "snowman", "hay", "fence", "weights", "counter", "wickets", "rocket", "mandap",
] as const;
export const PLACES = [
  "home", "kitchen", "bedroom", "courtroom", "classroom", "office", "hospital", "shop", "temple", "palace", "wedding", "market", "village", "forest", "mountain", "beach", "rooftop", "desert", "space", "lab",
  "garden", "farm", "cave", "snow", "underwater", "ship", "airport", "restaurant", "bathroom", "gym", "cinema", "museum", "post office", "police station", "haunted house", "concert", "stadium", "factory", "fair", "city", "elsewhere",
] as const;
export type Prop = (typeof PROPS)[number];
export type Place = (typeof PLACES)[number];

export const WorldSchema = z.object({
  /** Painted on the sign over the stage. */
  name: z.string().min(1).max(40),
  place: z.enum(PLACES),
  backdrop: z.enum(BACKDROPS),
  floor: z.enum(FLOORS),
  wall: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  props: z.array(z.enum(PROPS)).max(12),
  sky: z.enum(SKIES).default("night"),
  /** Which of the arrangements the things stand in, so two kitchens need not look alike. */
  layout: z.number().int().min(0).max(3).default(0),
});
export type World = z.infer<typeof WorldSchema>;

type Recipe = [name: string, backdrop: World["backdrop"], floor: World["floor"], wall: string, props: Prop[], words: RegExp, sky: World["sky"]];
/** A sensible set for each kind of place, and the words that give it away in English, Hinglish and Hindi. */
const RECIPES: Record<Place, Recipe> = {
  home: ["Home", "room", "wood", "#C79A72", ["sofa", "tv", "shelf", "clock", "plants", "lamp"], /\b(home|house|living room|drawing room|sofa|family|flat|apartment|ghar|televisions?|fridge)\b|घर|परिवार/gi, "sunset"],
  kitchen: ["The kitchen", "room", "tile", "#D2A86A", ["stove", "fridge", "sink", "table", "pots", "clock"], /\b(kitchen|cookers?|tawa|chef|cook(?:ing)?|rasoi|roti|kadhai|spoons?|kettle|pan|stove|mixer|belan)\b|रसोई|कुकर|तवा|कड़ाही/gi, "day"],
  bedroom: ["Bedroom, late", "room", "wood", "#7C86A8", ["bed", "mirror", "shelf", "clock", "trunks"], /\b(bedroom|bed|pillows?|blanket|asleep|sleep(?:ing)?|alarm|lullaby|mosquito|hostel|hotel)\b|नींद|बिस्तर|तकिया|होटल/gi, "night"],
  courtroom: ["Court No. 7", "arches", "wood", "#BFA27C", ["desk", "bench", "pillar", "pillar", "clock"], /\b(court(?:room)?|judge|lawyers?|trial|witness|adalat|jury|verdict|accused)\b|अदालत|जज|वकील|गवाह/gi, "day"],
  classroom: ["Class 7-B", "room", "wood", "#8FA98A", ["blackboard", "table", "chairs", "shelf", "clock"], /\b(class(?:room)?|school|teachers?|students?|exam|college|blackboard|chalk|homework|library)\b|स्कूल|कक्षा|टीचर|परीक्षा|मास्टर/gi, "day"],
  office: ["The office", "room", "tile", "#8E9AA8", ["screens", "table", "chairs", "clock", "plants"], /\b(office|boss|meeting|manager|startup|printer|cubicle|hr|interview|bank|daftar)\b|दफ्तर|ऑफिस|बॉस/gi, "day"],
  hospital: ["Ward 3", "room", "tile", "#A9C4BE", ["bed", "shelf", "screens", "bench", "clock"], /\b(hospital|doctors?|nurse|patients?|clinic|ward|ambulance|surgery|operation)\b|अस्पताल|डॉक्टर|मरीज/gi, "dawn"],
  shop: ["The shop", "brick", "wood", "#B0805A", ["shelf", "table", "shelf", "pots", "lamp"], /\b(shop|store|tailor|barber|salon|kirana|dukaan|garage|workshop)\b|दुकान|दर्ज़ी|नाई/gi, "day"],
  temple: ["The old temple", "shrine", "stone", "#C98B5A", ["pillar", "pillar", "bell", "flags", "pots"], /\b(temple|mandir|priest|pandit|church|mosque|masjid|gurudwara|prayer|aarti|shrine|ganga|ghat)\b|मंदिर|पुजारी|पंडित|आरती|घाट/gi, "dawn"],
  palace: ["The palace", "arches", "tile", "#B9705E", ["throne", "portraits", "chest", "pillar", "pillar", "candles"], /\b(palace|kings?|queens?|prince(?:ss)?|throne|raja|rani|maharaja|kingdom|castle|fort|mahal|haveli)\b|राजा|रानी|महल|किला|सिंहासन|हवेली/gi, "sunset"],
  wedding: ["The wedding", "trees", "grass", "#C2787E", ["mandap", "chairs", "drums", "flags", "lamp", "table"], /\b(wedding|bride|groom|shaadi|baraat|dulha|dulhan|marriage|party|birthday|sangeet|dhol)\b|शादी|दूल्हा|दुल्हन|बारात/gi, "sunset"],
  market: ["The bazaar", "houses", "stone", "#B0715A", ["stall", "canopy", "pots", "flags", "lamp"], /\b(market|bazaa?r|vendors?|mandi|sabzi|hawker)\b|बाज़ार|बाजार|मंडी|सब्ज़ी/gi, "day"],
  village: ["The village", "hills", "grass", "#B98A5E", ["hut", "pots", "tree", "bench", "fence", "hut", "tree"], /\b(village|gaon|goats?|panchayat|well)\b|गाँव|गांव|पंचायत/gi, "day"],
  forest: ["Deep in the forest", "trees", "grass", "#4F6A4A", ["tent", "campfire", "rocks", "tree", "plants"], /\b(forest|jungle|woods|tigers?|lions?|monkeys?|owls?|bears|elephants?|camp(?:fire)?|trees?)\b|जंगल|शेर|बंदर|उल्लू|पेड़|हाथी/gi, "day"],
  mountain: ["The high pass", "peaks", "stone", "#7F8894", ["rocks", "rocks", "flags", "tent", "campfire"], /\b(mountains?|himalayas?|peak|climb(?:er|ing)?|hill|pahad)\b|पहाड़|हिमालय/gi, "dawn"],
  beach: ["The shore", "sea", "sand", "#5E8CA0", ["boat", "umbrella", "rocks", "palm", "palm"], /\b(beach|sea|ocean|boats?|waves?|fish(?:erman|ermen)?|island|river|lake|samundar|harbou?r)\b|समुद्र|समंदर|नाव|मछुआरा|नदी|लहर/gi, "day"],
  rooftop: ["The rooftop", "skyline", "tile", "#A9707C", ["plants", "chairs", "flags", "pots", "crates", "plants"], /\b(rooftop|terrace|chhat|balcony|kites?|skyline|roof)\b|छत|पतंग/gi, "sunset"],
  desert: ["The dunes", "hills", "sand", "#C99A5C", ["rocks", "cactus", "tent", "pots", "palm", "cactus"], /\b(deserts?|camels?|dunes?|rajasthan|oasis|caravan|egypt|pyramid)\b|रेगिस्तान|ऊँट|ऊंट/gi, "sunset"],
  space: ["Deck Nine", "space", "metal", "#6E7C98", ["screens", "rocket", "screens", "crates", "signal"], /\b(space(?:ship|craft)?|rockets?|planets?|mars|moon|astronauts?|aliens?|galaxy|orbit|satellites?|robots?)\b|अंतरिक्ष|रॉकेट|चाँद|ग्रह/gi, "night"],
  lab: ["The laboratory", "brick", "metal", "#7E93A0", ["machine", "screens", "shelf", "table", "signal"], /\b(lab(?:oratory)?|scientists?|experiments?|professor|time machine|invention|bunker|basement)\b|प्रयोगशाला|वैज्ञानिक/gi, "night"],
  garden: ["The garden", "trees", "grass", "#6d8a52", ["fountain", "bench", "plants", "plants", "tree", "fence"], /\b(gardens?|park|flowers?|roses?|butterfl(?:y|ies)|bees?|playground|picnic)\b|बगीचा|बाग|फूल|तितली/gi, "day"],
  farm: ["The farm", "hills", "earth", "#8b9a4e", ["hay", "fence", "hut", "barrels", "tree", "hay"], /\b(farm(?:s|er|ers)?|cows?|buffalo(?:es)?|fields?|tractors?|chickens?|hens?|rooster|hay|barn|crops?|scarecrow)\b|किसान|खेत|भैंस|गाय|मुर्ग/gi, "dawn"],
  cave: ["The cave", "cave", "stone", "#6b6058", ["rocks", "campfire", "chest", "candles", "rocks"], /\b(caves?|cavern|dragons?|treasure|bats?|gufa)\b|गुफा|खज़ाना|चमगादड़/gi, "night"],
  snow: ["Snowbound", "peaks", "snow", "#9fb2c4", ["snowman", "hut", "rocks", "tent", "fence"], /\b(snow(?:man|y|storm)?|ice|yeti|glacier|penguins?|igloo|arctic|frozen|winter|siachen)\b|बर्फ|हिम|येति/gi, "day"],
  underwater: ["Under the sea", "reef", "sand", "#2f7f92", ["coral", "chest", "coral", "rocks", "coral"], /\b(underwater|submarines?|coral|octopus|mermaids?|sharks?|whales?|jellyfish|aquarium|seabed)\b|मछली|जलपरी|शार्क/gi, "day"],
  ship: ["The good ship", "sea", "deck", "#7d5a3c", ["mast", "barrels", "chest", "crates", "barrels"], /\b(ships?|pirates?|sailors?|captain|deck|cruise|anchor|jahaaz)\b|जहाज़|जहाज|कप्तान|समुद्री डाकू/gi, "storm"],
  airport: ["Departures", "glass", "tile", "#9fb0bd", ["plane", "counter", "bench", "trunks", "screens"], /\b(airports?|aeroplanes?|airplanes?|planes?|flights?|pilots?|runway|boarding|passport)\b|हवाई|उड़ान|पायलट/gi, "dawn"],
  restaurant: ["Family restaurant", "brick", "tile", "#a8654c", ["counter", "table", "table", "stove", "candles", "plants"], /\b(restaurants?|dhaba|cafe|canteen|waiters?|customers?|menu|dosa|biryani|thali)\b|ढाबा|होटल वाला|वेटर|बिरयानी/gi, "night"],
  bathroom: ["Occupied", "room", "tile", "#8fb7bd", ["bath", "sink", "mirror", "plants"], /\b(bathrooms?|toilet|shower|taps?|buckets?|soaps?|geyser|toothbrush|bathtub|washroom)\b|बाथरूम|साबुन|बाल्टी|नल/gi, "day"],
  gym: ["No pain no gain", "brick", "metal", "#7a8791", ["weights", "mirror", "weights", "speakers", "bench"], /\b(gym|dumbbells?|treadmill|workout|trainer|muscles?|wrestl(?:er|ing)|akhada|boxing)\b|जिम|पहलवान|अखाड़ा/gi, "day"],
  cinema: ["Now showing", "stage", "carpet", "#5a2b38", ["tv", "chairs", "speakers", "chairs", "speakers"], /\b(cinema|movies?|films?|popcorn|bollywood|director|hero|heroine|trailer|projector|theatre screen)\b|सिनेमा|फिल्म|फ़िल्म/gi, "night"],
  museum: ["Do not touch", "arches", "tile", "#b9ad9c", ["portraits", "pots", "throne", "pillar", "pillar", "bench"], /\b(museums?|statues?|paintings?|gallery|fossils?|dinosaurs?|exhibits?|ancient)\b|संग्रहालय|मूर्ति|डायनासोर/gi, "day"],
  "post office": ["Post & Telegraph", "brick", "wood", "#a4553f", ["counter", "postbox", "shelf", "crates", "clock", "bench"], /\b(post ?office|post(?:man|box)|letters?|stamps?|parcels?|telegram|courier|dakiya)\b|डाकघर|डाकिया|चिट्ठी|ख़त/gi, "dawn"],
  "police station": ["Thana No. 9", "brick", "stone", "#8c7f6a", ["cell", "desk", "shelf", "bench", "clock"], /\b(police(?:man)?|thana|thief|thieves|chor|jail|prison(?:er)?|inspector|handcuffs|constable|lock ?up|detective)\b|थाना|पुलिस|चोर|जेल|दरोगा/gi, "night"],
  "haunted house": ["Nobody lives here", "mansion", "earth", "#5c5a6b", ["graves", "candles", "chest", "fence", "rocks", "barrels"], /\b(haunted|ghosts?|bhoot|spirits?|vampires?|graveyard|cemetery|chudail|zombies?|coffin|witch(?:es)?)\b|भूत|चुड़ैल|कब्र|आत्मा/gi, "night"],
  concert: ["Live tonight", "stage", "metal", "#4a3a78", ["drums", "speakers", "speakers", "flags", "crates"], /\b(concerts?|bands?|guitars?|drum(?:s|mer)?|singers?|songs?|music(?:ian|ians)?|tabla|sitar|dj|orchestra)\b|गायक|संगीत|गाना|तबला|सितार/gi, "night"],
  stadium: ["The final over", "skyline", "grass", "#6d8a52", ["wickets", "flags", "bench", "speakers", "fence"], /\b(stadium|cricket|football|match|umpire|batsman|bowler|wickets?|goalkeeper|referee|innings)\b|क्रिकेट|मैदान|अंपायर|मैच/gi, "day"],
  factory: ["Shift two", "brick", "metal", "#77685c", ["machine", "barrels", "crates", "machine", "signal", "clock"], /\b(factor(?:y|ies)|machines?|gears?|conveyor|assembly line|generators?|furnace|mill|warehouse)\b|कारखाना|फैक्ट्री|मशीन/gi, "sunset"],
  fair: ["The mela", "skyline", "earth", "#a9566a", ["canopy", "stall", "drums", "barrels", "flags", "lamp"], /\b(mela|fair|circus|carnival|clowns?|magicians?|jokers?|puppets?|balloons?|acrobats?)\b|मेला|सर्कस|जादूगर|जोकर|कठपुतली/gi, "sunset"],
  city: ["The city", "skyline", "stone", "#7B90A8", ["auto", "stall", "bench", "postbox", "lamp"], /\b(city|mumbai|delhi|bengaluru|bangalore|kolkata|chennai|skyscrapers?|buildings?|elevators?|lifts?|shehar)\b|शहर|मुंबई|दिल्ली|इमारत/gi, "sunset"],
  elsewhere: ["Somewhere else", "stage", "carpet", "#9A7B6E", ["trunks", "lamp", "chairs", "crates"], /(?!)/g, "dawn"],
};

/** The three sets with their own scenery. Everywhere else is built. */
const FIXED = {
  station: /\b(station|platform|railways?|trains?|metro|coolie)\b|स्टेशन|प्लेटफ.{0,2}र्म|रेल|ट्रेन/gi,
  street: /\b(streets?|roads?|lane|gali|traffic|auto ?rickshaws?|streetlights?|sadak|highway)\b|गली|सड़क|ऑटो/gi,
  theatre: /\b(theatre|theater|stage|opening night|audience|auditorium|natak)\b|नाटक|रंगमंच/gi,
} as const;

export type SetChoice = { environment: keyof typeof FIXED; world: null } | { environment: "built"; world: World };

export function worldFor(place: Place, name = ""): World {
  const [title, backdrop, floor, wall, props, , sky] = RECIPES[place];
  return { name: (name.trim() || title).slice(0, 40), place, backdrop, floor, wall, props: [...props], sky, layout: 0 };
}
/** Things a story mentions, and the words that bring them on stage. */
const MENTIONS: [Prop, RegExp][] = [
  ["fridge", /\b(fridge|refrigerator)\b|फ्रिज/i], ["tv", /\b(tv|televisions?)\b|टीवी/i], ["stove", /\b(cookers?|stove|gas|tawa)\b|कुकर|चूल्हा|तवा/i], ["sofa", /\b(sofa|couch)\b|सोफ/i], ["bed", /\b(bed|pillows?|blanket)\b|बिस्तर|तकिया/i],
  ["throne", /\b(throne|crown|king|raja)\b|सिंहासन|राजा/i], ["blackboard", /\b(blackboard|chalk)\b|ब्लैकबोर्ड/i], ["mirror", /\bmirrors?\b|आईना|शीशा/i], ["bath", /\b(bath(?:tub)?|shower)\b/i], ["sink", /\b(sink|taps?|bartan)\b|नल/i],
  ["auto", /\b(auto ?rickshaws?|autos?|rickshaw)\b|ऑटो|रिक्शा/i], ["boat", /\bboats?\b|नाव/i], ["plane", /\b(aero|air)?planes?\b|हवाई जहाज/i], ["rocket", /\b(rockets?|spaceship)\b|रॉकेट/i], ["mast", /\b(pirates?|sails?)\b/i],
  ["campfire", /\b(campfire|bonfire|fire)\b|अलाव|आग/i], ["tent", /\b(tent|camping)\b|तंबू/i], ["hut", /\b(hut|cottage|jhopdi)\b|झोपड़ी/i], ["tree", /\b(trees?|banyan|peepal)\b|पेड़/i], ["cactus", /\bcactus\b/i], ["palm", /\b(palm|coconuts?)\b|नारियल/i],
  ["umbrella", /\bumbrellas?\b|छाता|छतरी/i], ["fountain", /\bfountain\b|फव्वारा/i], ["graves", /\b(graves?|graveyard|cemetery|tomb)\b|कब्र/i], ["candles", /\b(candles?|diyas?|ghosts?|haunted)\b|दीया|मोमबत्ती|भूत/i], ["chest", /\b(treasure|gold|safe)\b|खज़ाना|सोना/i],
  ["postbox", /\b(post ?box|letters?|postman)\b|चिट्ठी|डाकिया/i], ["cell", /\b(jail|prison|lock ?up)\b|जेल/i], ["speakers", /\b(speakers?|dj|loudspeaker)\b/i], ["drums", /\b(drums?|dhol|tabla)\b|ढोल|तबला/i], ["machine", /\b(machines?|generator|time machine)\b|मशीन/i],
  ["portraits", /\b(portraits?|paintings?|photo frame)\b|तस्वीर/i], ["snowman", /\bsnowman\b/i], ["hay", /\b(hay|cows?|buffalo)\b|भैंस|गाय/i], ["weights", /\bdumbbells?\b/i], ["wickets", /\b(cricket|wickets?|batsman)\b|क्रिकेट/i], ["pots", /\b(pots?|matka)\b|मटक/i],
  ["bell", /\b(temple )?bells?\b|घंटी|घंटा/i], ["shelf", /\b(books?|library)\b|किताब/i], ["screens", /\b(computers?|laptop|robots?)\b|कंप्यूटर|रोबोट/i], ["trunks", /\b(suitcase|luggage|trunk)\b|सूटकेस/i], ["lamp", /\b(street ?lights?|lamp ?post)\b/i], ["clock", /\bclocks?\b|घड़ी/i], ["moon", /\bmoon\b|चाँद|चांद/i],
];
const HOURS: [World["sky"], RegExp][] = [
  ["storm", /\b(storm|cyclone|monsoon|thunderstorm|heavy rain)\b|तूफ़ान|तूफान|आँधी/i], ["dawn", /\b(dawn|sunrise|early morning|subah)\b|सुबह|भोर/i], ["sunset", /\b(sunset|dusk|evening|shaam)\b|शाम/i],
  ["night", /\b(night|midnight|raat|\d+ ?a\.?m)\b|रात/i], ["day", /\b(noon|afternoon|sunny|daylight|dopahar|morning)\b|दोपहर|धूप/i],
];
const seedOf = (text: string) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); return h >>> 0; };
/** Nudges a colour round the wheel, so the same kind of room is painted differently for another story. */
function repaint(hex: string, seed: number): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const t = ((seed % 100) / 100 - 0.5) * 0.9, c = Math.cos(t), s = Math.sin(t) / Math.sqrt(3), k = (1 - c) / 3;
  const out = [(c + k) * r + (k - s) * g + (k + s) * b, (k + s) * r + (c + k) * g + (k - s) * b, (k - s) * r + (k + s) * g + (c + k) * b];
  return `#${out.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join("")}`;
}
/** Fits a recipe to one story: what it mentions comes on stage, its hour is in the sky, and its own words decide paint and arrangement. Same story, same set. */
export function dress(set: SetChoice, story: string): SetChoice {
  if (!set.world) return set;
  const w = set.world, seed = seedOf(story);
  const asked = MENTIONS.filter(([, re]) => re.test(story)).map(([k]) => k).slice(0, 6);
  return { environment: "built", world: { ...w, props: [...asked, ...w.props.filter((k) => !asked.includes(k))].slice(0, 9), sky: HOURS.find(([, re]) => re.test(story))?.[0] ?? w.sky, wall: repaint(w.wall, seed), layout: seed % 4 } };
}
/** A set for a story that names no place anyone knows: built from the things in it. */
export function imagine(story: string, name = ""): SetChoice {
  const seed = seedOf(story);
  const base = worldFor("elsewhere", name);
  return dress({ environment: "built", world: { ...base, backdrop: (["stage", "brick", "skyline", "hills", "arches", "room"] as const)[seed % 6], floor: (["carpet", "wood", "stone", "earth", "tile", "wood"] as const)[seed % 6] } }, story);
}
/** Any name on the "Set" list, as a set. */
export const setOf = (name: Place | keyof typeof FIXED): SetChoice => (name in FIXED ? { environment: name as keyof typeof FIXED, world: null } : { environment: "built", world: worldFor(name as Place) });

export const mentionsStation = (text: string) => (text.match(FIXED.station)?.length ?? 0) > 0;

/** Reads where a story happens from its own words: the place mentioned most, or null. Free, and works offline. */
export function guessSet(text: string): SetChoice | null {
  let best: Place | keyof typeof FIXED | null = null, most = 0;
  const count = (name: Place | keyof typeof FIXED, words: RegExp) => {
    // On a tie the later word wins, then the longer one: a "haunted palace" is a palace, and a "post office" is not just an office.
    let hits = 0, end = 0, long = 0;
    for (const m of text.matchAll(words)) { hits += 1; end = m.index + m[0].length; long = m[0].length; }
    const n = hits && hits + (end / (text.length + 1)) * 0.9 + long * 1e-6;
    if (n > most) [best, most] = [name, n];
  };
  for (const place of PLACES) count(place, RECIPES[place][5]);
  for (const name of Object.keys(FIXED) as (keyof typeof FIXED)[]) count(name, FIXED[name]);
  return best && setOf(best);
}

/** What Sarvam may answer. Anything missing or unknown falls back to the recipe for that place, so a set always comes out whole. */
export const WorldDraftSchema = z
  .object({ name: z.string().catch(""), place: z.enum(PLACES).catch("elsewhere"), backdrop: z.unknown(), floor: z.unknown(), wall: z.unknown(), props: z.array(z.unknown()).catch([]), sky: z.unknown(), layout: z.unknown() })
  .transform((d): World => {
    const base = worldFor(d.place, d.name);
    const props = d.props.filter((k): k is Prop => PROPS.includes(k as Prop)).filter((k, i, all) => all.indexOf(k) === i || all.indexOf(k, all.indexOf(k) + 1) === i).slice(0, 12);
    return {
      ...base,
      backdrop: WorldSchema.shape.backdrop.catch(base.backdrop).parse(d.backdrop),
      floor: WorldSchema.shape.floor.catch(base.floor).parse(d.floor),
      wall: WorldSchema.shape.wall.catch(base.wall).parse(d.wall),
      props: props.length ? props : base.props,
      sky: z.enum(SKIES).catch(base.sky).parse(d.sky),
      layout: z.number().int().min(0).max(3).catch(seedOf(d.name) % 4).parse(d.layout),
    };
  });

type Staged = { environment: string; world: World | null; lighting: string; setChanges: { clipId: string; environment: string; world: World | null; lighting: string | null }[]; clips: { id: string; start: number }[] };
/** Where the story is at a given moment. */
export function setAt<P extends Staged>(p: P, t: number): Pick<P, "environment" | "world" | "lighting"> {
  let at = -1, now: Pick<P, "environment" | "world" | "lighting"> = p;
  for (const k of p.setChanges) {
    const start = p.clips.find((c) => c.id === k.clipId)?.start;
    if (start !== undefined && start <= t + 0.01 && start >= at) [at, now] = [start, { environment: k.environment, world: k.world, lighting: k.lighting ?? p.lighting } as typeof now];
  }
  return now;
}

export const setName = (s: { environment: string; world: World | null }) =>
  s.environment === "built" && s.world ? s.world.name : ({ station: "Railway station", street: "Rainy street", theatre: "Small theatre" }[s.environment] ?? "Small theatre");
