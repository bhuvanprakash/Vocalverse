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
/** What is in the air, besides rain that a performer makes. */
export const AIRS = ["rain", "mist", "snow", "dust", "fireflies", "leaves", "petals", "embers"] as const;
/** Small things that make a place look lived in. */
export const DETAILS = [
  "books", "papers", "lantern", "basket", "fruit", "bicycle", "ladder", "garland", "bulbs", "bottles", "cups", "broom", "bucket", "cobwebs", "kite", "laundry", "radio", "telephone", "typewriter", "toys", "mushrooms", "well", "cart", "scarecrow", "puddles", "rangoli", "birds", "logs", "ropes", "rug",
] as const;
export const GLOWS = ["natural", "dim", "candle", "neon", "bright"] as const;
export type Prop = (typeof PROPS)[number];
export type Place = (typeof PLACES)[number];
export type Detail = (typeof DETAILS)[number];
export type Air = (typeof AIRS)[number];

export const WorldSchema = z.object({
  /** Painted on the sign over the stage. */
  name: z.string().min(1).max(40),
  place: z.enum(PLACES),
  backdrop: z.enum(BACKDROPS),
  floor: z.enum(FLOORS),
  wall: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  props: z.array(z.enum(PROPS)).max(12),
  /** What the story is about, in the middle, with everyone round it. */
  centre: z.enum(PROPS).nullable().default(null),
  sky: z.enum(SKIES).default("night"),
  /** Which of the arrangements the things stand in, so two kitchens need not look alike. */
  layout: z.number().int().min(0).max(3).default(0),
  air: z.array(z.enum(AIRS)).max(3).default([]),
  small: z.array(z.enum(DETAILS)).max(10).default([]),
  /** 0 is just built, 1 is falling down. */
  wear: z.number().min(0).max(1).default(0.35),
  glow: z.enum(GLOWS).default("natural"),
  /** Colours the writing gives to single things: a red sofa, a blue boat. */
  tints: z.record(z.enum(PROPS), z.string().regex(/^#[0-9a-fA-F]{6}$/)).default({}),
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
  space: ["Deck Nine", "space", "metal", "#6E7C98", ["screens", "rocket", "screens", "crates", "barrels"], /\b(space(?:ship|craft)?|rockets?|planets?|mars|moon|astronauts?|aliens?|galaxy|orbit|satellites?|robots?)\b|अंतरिक्ष|रॉकेट|चाँद|ग्रह/gi, "night"],
  lab: ["The laboratory", "brick", "metal", "#7E93A0", ["machine", "screens", "shelf", "table", "barrels"], /\b(lab(?:oratory)?|scientists?|experiments?|professor|time machine|invention|bunker|basement)\b|प्रयोगशाला|वैज्ञानिक/gi, "night"],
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
  cinema: ["Now showing", "stage", "carpet", "#5a2b38", ["speakers", "chairs", "speakers", "trunks"], /\b(cinema|movies?|films?|popcorn|bollywood|director|hero|heroine|trailer|projector|theatre screen)\b|सिनेमा|फिल्म|फ़िल्म/gi, "night"],
  museum: ["Do not touch", "arches", "tile", "#b9ad9c", ["portraits", "pots", "throne", "pillar", "pillar", "bench"], /\b(museums?|statues?|paintings?|gallery|fossils?|dinosaurs?|exhibits?|ancient)\b|संग्रहालय|मूर्ति|डायनासोर/gi, "day"],
  "post office": ["Post & Telegraph", "brick", "wood", "#a4553f", ["counter", "postbox", "shelf", "crates", "clock", "bench"], /\b(post ?office|post(?:man|box)|letters?|stamps?|parcels?|telegram|courier|dakiya)\b|डाकघर|डाकिया|चिट्ठी|ख़त/gi, "dawn"],
  "police station": ["Thana No. 9", "brick", "stone", "#8c7f6a", ["cell", "desk", "shelf", "bench", "clock"], /\b(police(?:man)?|thana|thief|thieves|chor|jail|prison(?:er)?|inspector|handcuffs|constable|lock ?up|detective)\b|थाना|पुलिस|चोर|जेल|दरोगा/gi, "night"],
  "haunted house": ["Nobody lives here", "mansion", "earth", "#5c5a6b", ["graves", "candles", "chest", "fence", "rocks", "barrels"], /\b(haunted|ghosts?|bhoot|spirits?|vampires?|graveyard|cemetery|chudail|zombies?|coffin|witch(?:es)?)\b|भूत|चुड़ैल|कब्र|आत्मा/gi, "night"],
  concert: ["Live tonight", "stage", "metal", "#4a3a78", ["drums", "speakers", "speakers", "flags", "crates"], /\b(concerts?|bands?|guitars?|drum(?:s|mer)?|singers?|songs?|music(?:ian|ians)?|tabla|sitar|dj|orchestra)\b|गायक|संगीत|गाना|तबला|सितार/gi, "night"],
  stadium: ["The final over", "skyline", "grass", "#6d8a52", ["wickets", "flags", "bench", "speakers", "fence"], /\b(stadium|cricket|football|match|umpire|batsman|bowler|wickets?|goalkeeper|referee|innings)\b|क्रिकेट|मैदान|अंपायर|मैच/gi, "day"],
  factory: ["Shift two", "brick", "metal", "#77685c", ["machine", "barrels", "crates", "machine", "trunks", "clock"], /\b(factor(?:y|ies)|machines?|gears?|conveyor|assembly line|generators?|furnace|mill|warehouse)\b|कारखाना|फैक्ट्री|मशीन/gi, "sunset"],
  fair: ["The mela", "skyline", "earth", "#a9566a", ["canopy", "stall", "drums", "barrels", "flags", "lamp"], /\b(mela|fair|circus|carnival|clowns?|magicians?|jokers?|puppets?|balloons?|acrobats?)\b|मेला|सर्कस|जादूगर|जोकर|कठपुतली/gi, "sunset"],
  city: ["The city", "skyline", "stone", "#7B90A8", ["auto", "stall", "bench", "postbox", "lamp"], /\b(city|mumbai|delhi|bengaluru|bangalore|kolkata|chennai|skyscrapers?|buildings?|elevators?|lifts?|shehar)\b|शहर|मुंबई|दिल्ली|इमारत/gi, "sunset"],
  elsewhere: ["Somewhere else", "stage", "carpet", "#9A7B6E", ["trunks", "lamp", "chairs", "crates"], /(?!)/g, "dawn"],
};

type Mood = { small: Detail[]; air?: Air[]; wear?: number };
/** How each kind of place looks before a word is written about it. */
const MOODS: Record<Place, Mood> = {
  home: { small: ["books", "cups", "radio", "toys"] }, kitchen: { small: ["fruit", "bottles", "basket", "bucket"] }, bedroom: { small: ["books", "lantern", "rug"], wear: 0.25 }, courtroom: { small: ["papers", "books"] }, classroom: { small: ["books", "papers", "toys"], wear: 0.45 },
  office: { small: ["papers", "cups", "telephone"] }, hospital: { small: ["bottles", "papers", "bucket"], wear: 0.2 }, shop: { small: ["basket", "fruit", "bottles", "ladder"] }, temple: { small: ["garland", "rangoli", "lantern", "birds"], air: ["petals"] }, palace: { small: ["fruit", "garland"], wear: 0.1 },
  wedding: { small: ["bulbs", "garland", "rangoli", "fruit"], air: ["petals"] }, market: { small: ["fruit", "basket", "cart", "bulbs"], air: ["dust"] }, village: { small: ["well", "bicycle", "basket", "logs"] }, forest: { small: ["mushrooms", "logs", "lantern"], air: ["mist"] }, mountain: { small: ["logs", "ropes", "birds"], air: ["mist"] },
  beach: { small: ["ropes", "basket", "birds"] }, rooftop: { small: ["laundry", "kite", "bulbs"] }, desert: { small: ["basket", "ropes", "lantern"], air: ["dust"] }, space: { small: ["papers"], wear: 0.1 }, lab: { small: ["bottles", "papers", "books"] },
  garden: { small: ["mushrooms", "birds", "basket"], air: ["petals"] }, farm: { small: ["scarecrow", "cart", "bucket", "birds"] }, cave: { small: ["lantern", "ropes", "puddles"], air: ["mist"] }, snow: { small: ["logs", "lantern"], air: ["snow"] }, underwater: { small: ["ropes"] },
  ship: { small: ["ropes", "lantern", "bucket"], air: ["rain"] }, airport: { small: ["papers", "cups"], wear: 0.1 }, restaurant: { small: ["cups", "bottles", "bulbs", "fruit"] }, bathroom: { small: ["bucket", "bottles"], wear: 0.25 }, gym: { small: ["bottles", "bucket"], wear: 0.5 },
  cinema: { small: ["cups", "papers"] }, museum: { small: ["papers", "ropes"], wear: 0.1 }, "post office": { small: ["papers", "typewriter", "telephone", "bicycle"], wear: 0.5 }, "police station": { small: ["papers", "telephone", "typewriter"], wear: 0.5 }, "haunted house": { small: ["cobwebs", "lantern", "birds"], air: ["mist"], wear: 0.95 },
  concert: { small: ["ropes", "bulbs"] }, stadium: { small: ["bottles", "birds"], wear: 0.2 }, factory: { small: ["ladder", "bucket", "ropes"], air: ["dust"], wear: 0.55 }, fair: { small: ["bulbs", "toys", "fruit", "garland"], air: ["dust"] }, city: { small: ["bicycle", "papers", "birds"] }, elsewhere: { small: ["lantern", "books", "ladder"] },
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
  const { small, air = [], wear = 0.35 } = MOODS[place];
  return { name: (name.trim() || title).slice(0, 40), place, backdrop, floor, wall, props: [...props], centre: null, sky, layout: 0, air: [...air], small: [...small], wear, glow: "natural", tints: {} };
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
  ["table", /\btables?\b|मेज़|मेज/i], ["chairs", /\b(chairs?|stools?)\b|कुर्सी/i], ["bench", /\bbench(?:es)?\b|बेंच/i], ["desk", /\bdesks?\b/i], ["plants", /\b(plants?|flower ?pots?|tulsi|ferns?)\b|पौधा|पौधे|तुलसी/i], ["crates", /\b(crates?|wooden box(?:es)?)\b|पेटी/i], ["barrels", /\b(barrels?|drums of)\b|पीपा/i],
  ["rocks", /\b(rocks?|boulders?)\b|चट्टान|पत्थर/i], ["fence", /\bfences?\b|बाड़/i], ["flags", /\b(flags?|bunting)\b|झंड/i], ["pillar", /\b(pillars?|columns?)\b|खंभ/i], ["stall", /\b(tea ?stall|stall|tapri)\b|टपरी/i], ["counter", /\bcounter\b/i],
];
const HOURS: [World["sky"], RegExp][] = [
  ["storm", /\b(storm(?:s|y)?|cyclone|monsoon|thunderstorm|heavy rain)\b|तूफ़ान|तूफान|आँधी/i], ["dawn", /\b(dawn|sunrise|early morning|subah)\b|सुबह|भोर/i], ["sunset", /\b(sunset|dusk|evening|shaam)\b|शाम/i],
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
const DETAIL_WORDS: [Detail, RegExp][] = [
  ["books", /\b(books?|diary|novels?|kitab)\b|किताब|डायरी/i], ["papers", /\b(papers?|files?|newspapers?|letters?|documents?|akhbar)\b|कागज|काग़ज़|अखबार|चिट्ठी/i], ["lantern", /\b(lanterns?|laltern|hurricane lamp)\b|लालटेन/i], ["basket", /\b(baskets?|tokri)\b|टोकरी/i],
  ["fruit", /\b(fruits?|mango(?:es)?|vegetables?|bananas?|tomato(?:es)?|onions?|oranges?|sabzi)\b|आम|फल|सब्ज़ी|सब्जी|प्याज/i], ["bicycle", /\b(bicycles?|cycle|bike)\b|साइकिल/i], ["ladder", /\bladders?\b|सीढ़ी/i], ["garland", /\b(garlands?|marigolds?|mala)\b|माला|गेंदा/i],
  ["bulbs", /\b(fairy lights?|string lights?|bulbs?|diwali)\b|बल्ब|दिवाली/i], ["bottles", /\b(bottles?|jars?|medicines?|perfumes?)\b|बोतल|दवा/i], ["cups", /\b(cups?|mugs?|tea|chai|coffee)\b|चाय|कप|प्याला/i], ["broom", /\b(brooms?|jhadu|sweep(?:s|ing|er)?)\b|झाड़ू/i],
  ["bucket", /\b(buckets?|pails?|mop)\b|बाल्टी/i], ["cobwebs", /\b(cobwebs?|spiders?|webs?)\b|मकड़ी|जाले/i], ["kite", /\b(kites?|patang)\b|पतंग/i], ["laundry", /\b(laundry|clothes ?line|washing|drying (?:clothes|saris?|shirts?)|saris?)\b|कपड़े|साड़ी/i],
  ["radio", /\b(radios?|transistor|gramophone)\b|रेडियो/i], ["telephone", /\b(tele)?phones?\b|फोन|फ़ोन/i], ["typewriter", /\btypewriters?\b/i], ["toys", /\b(toys?|dolls?|teddy|marbles)\b|खिलौन|गुड़िया/i], ["mushrooms", /\bmushrooms?\b/i], ["well", /\b(water |old |stone |village )well\b|कुआँ|कुआं/i],
  ["cart", /\b(carts?|bullock ?cart|thela)\b|ठेला|बैलगाड़ी/i], ["scarecrow", /\bscarecrows?\b/i], ["puddles", /\b(puddles?|leak(?:s|ing|y)?|drips?|dripping)\b|टपक/i], ["rangoli", /\brangolis?\b|रंगोली/i], ["birds", /\b(birds?|crows?|pigeons?|parrots?|seagulls?|sparrows?|bats?)\b|चिड़िया|कौआ|कबूतर|तोता/i],
  ["logs", /\b(logs?|firewood|stumps?)\b|लकड़ी/i], ["ropes", /\b(ropes?|nets?|chains?)\b|रस्सी|जाल/i], ["rug", /\b(rugs?|carpets?|kaleen|dari)\b|कालीन|दरी/i],
];
const AIR_WORDS: [Air, RegExp][] = [
  ["rain", /\b(rain(?:s|y|ing|ed)?|drizzl\w*|monsoon|downpour|thunderstorm|baarish)\b|बारिश|वर्षा/i], ["snow", /\b(snow(?:s|y|ing|fall|storm|flakes?)|blizzard)\b|बर्फ़बारी|बर्फबारी/i], ["mist", /\b(mist\w*|fog\w*|haze|hazy|smok\w*|kohra)\b|कोहरा|धुंध|धुआँ|धुआं/i],
  ["fireflies", /\b(firefl(?:y|ies)|glow ?worms?|jugnu)\b|जुगनू/i], ["leaves", /\b(autumn|falling leaves|dry leaves|fallen leaves|windy|gale)\b|पतझड़|सूखे पत्ते/i], ["petals", /\b(petals?|blossoms?|spring(?:time)?|confetti)\b|पंखुड़/i], ["embers", /\b(embers?|sparks?|burning|furnace|on fire)\b|चिंगारी|अंगार/i], ["dust", /\b(dust\w*|sandstorm|sunbeams?|cobwebs?)\b|धूल/i],
];
const FLOOR_WORDS: [World["floor"], RegExp][] = [
  ["wood", /\b(wooden|plank|parquet)\s+floor/i], ["tile", /\b(marble|tiled?|checkered|chequered|polished)\s+(floor|tiles)/i], ["carpet", /\b(carpeted|wall.to.wall carpet)\b/i], ["stone", /\b(stone|cobbled?|cobblestones?|flagstones?|paved|concrete)\s*(floor|street|yard|courtyard|path)?\b/i], ["earth", /\b(mud(?:dy)?|dirt|earthen)\s+(floor|ground|path|road|yard)/i], ["snow", /\bsnow(?:y|bound|-covered| covered)\b/i], ["grass", /\b(grassy|lawn|meadow)\b/i],
];
const PAINTS: [string, RegExp][] = [
  ["#b23a34", /red|crimson|scarlet|laal|लाल/], ["#3a6ea5", /blue|navy|neela|नीला|नीली|नीले/], ["#d9a93a", /yellow|golden|peela|पीला|पीली|पीले/], ["#4f8a55", /green|hara|हरा|हरी|हरे/], ["#e8e2d4", /white|cream|ivory|safed|सफ़ेद|सफेद/], ["#2c2b30", /black|kaala|काला|काली|काले/], ["#d9849c", /pink|rose|gulabi|गुलाबी/], ["#7a5a9c", /purple|violet|lavender|बैंगनी/], ["#cf7434", /orange|saffron|नारंगी|केसरिया/], ["#7d5638", /brown|भूरा|भूरी|भूरे/], ["#8b9096", /grey|gray|silver|स्लेटी/], ["#3f9a98", /turquoise|teal|फ़िरोज़ी/],
];
const COLOUR = new RegExp(`(?<![\\p{L}])(?:${PAINTS.map(([, r]) => r.source).join("|")})(?![\\p{L}])`, "giu");
/** The colour written just before a thing: "a faded blue wooden boat". */
function colourBefore(text: string, end: number): string | undefined {
  const last = [...text.slice(Math.max(0, end - 34), end).matchAll(COLOUR)].at(-1);
  if (!last) return;
  const between = text.slice(Math.max(0, end - 34), end).slice(last.index + last[0].length);
  return /[,.;:!?।\n]|\band\b/i.test(between) || between.trim().split(/\s+/).length > 2 ? undefined : PAINTS.find(([, r]) => new RegExp(`^(?:${r.source})$`, "iu").test(last[0]))?.[0];
}
/** Where a thing is really there, skipping "no trees" and "without a clock". */
function find(text: string, re: RegExp): number {
  for (const m of text.matchAll(new RegExp(re.source, "gi"))) if (!/\b(no|not a|without|never an?|nor)\s+(an?|any|the|single|more)?\s*$/i.test(text.slice(Math.max(0, m.index - 20), m.index))) return m.index;
  return -1;
}
export interface Reading { props: Prop[]; small: Detail[]; air: Air[]; tints: World["tints"]; sky?: World["sky"]; floor?: World["floor"]; wall?: string; wear?: number; glow?: World["glow"] }
/** Everything a piece of writing says about how its place looks. Free, offline, and the more it says the more comes out. */
export function readScene(story: string): Reading {
  const props: Prop[] = [], tints: World["tints"] = {};
  for (const [k, re] of MENTIONS) {
    const at = find(story, re);
    if (at < 0) continue;
    props.push(k);
    const c = colourBefore(story, at);
    if (c) tints[k] = c;
  }
  const has = (re: RegExp) => find(story, re) >= 0, pick = <T,>(list: [T, RegExp][]) => list.filter(([, re]) => has(re)).map(([k]) => k);
  const walls = /\bwalls?\b|दीवार/i.exec(story), after = story.match(new RegExp(`walls?\\s+(?:\\w+\\s+){0,3}?(${PAINTS.map(([, r]) => r.source).join("|")})\\b`, "iu"));
  return {
    props: props.slice(0, 9), tints, small: pick(DETAIL_WORDS).slice(0, 8), air: pick(AIR_WORDS).slice(0, 3), sky: pick(HOURS)[0], floor: pick(FLOOR_WORDS)[0],
    wall: (walls && colourBefore(story, walls.index)) || (after && colourBefore(`${after[1]} `, after[1].length + 1)) || undefined,
    wear: has(/\b(abandoned|ruin(?:s|ed)?|crumbling|derelict|haunted|decay\w*|broken.down|collapsing)\b|खंडहर|वीरान/i) ? 0.95 : has(/\b(old|rust\w*|dusty|faded|peeling|cracked|shabby|worn|ancient|run.?down|leaky)\b|पुरान|टूट|जर्जर/i) ? 0.7 : has(/\b(brand.?new|spotless|gleaming|modern|polished|luxur\w*|shiny|grand)\b|चमक|आलीशान/i) ? 0.05 : undefined,
    glow: has(/\b(candle ?lit|by candle ?light|diyas?|lamplight|lantern.?light|power cut)\b|दीया|दीये/i) ? "candle" : has(/\bneon\b/i) ? "neon" : has(/\b(dim(?:ly)?|dark|gloomy|shadowy|shadows)\b|अंधेर|अँधेर/i) ? "dim" : has(/\b(bright(?:ly)?|sunlit|sun-?drenched|dazzling|blazing)\b/i) ? "bright" : undefined,
  };
}
const join = <T,>(a: T[], b: T[], most: number) => [...a, ...b.filter((k) => !a.includes(k))].slice(0, most);
/** Puts what the writing says over a set, and leaves the rest of the set alone. */
export function honour(w: World, story: string): World {
  const r = readScene(story);
  // Weather that is written replaces weather that is only usual for the place.
  return { ...w, props: join(r.props, w.props, 12), small: join(r.small, w.small, 10), air: r.air.length ? r.air : w.air, tints: { ...w.tints, ...r.tints }, sky: r.sky ?? w.sky, floor: r.floor ?? w.floor, wall: r.wall ?? w.wall, wear: r.wear ?? w.wear, glow: r.glow ?? w.glow };
}
/** In plain words, what the writing put on stage. Shown while it is typed, so it is clear what more words would do. */
export function noticed(story: string): string[] {
  const r = readScene(story), set = guessSet(story);
  return [
    ...(set ? [setName(set)] : []), ...(r.sky ? [r.sky] : []), ...r.air, ...(r.glow ? [`${r.glow} light`] : []), ...(r.wear === undefined ? [] : [r.wear > 0.9 ? "in ruins" : r.wear > 0.5 ? "old and worn" : "spotless"]), ...(r.wall ? ["painted walls"] : []), ...(r.floor ? [`${r.floor} floor`] : []),
    ...r.props.map((k) => (r.tints[k] ? `${PAINTS.find(([c]) => c === r.tints[k])![1].source.split("|")[0]} ${k}` : k)), ...r.small,
  ].filter((k, i, all) => all.indexOf(k) === i);
}
/** Fits a recipe to one story: what it mentions comes on stage, its hour and weather are in the sky, and its own words decide paint and arrangement. Same story, same set. */
export function dress(set: SetChoice, story: string): SetChoice {
  if (!set.world) return set;
  const seed = seedOf(story);
  return { environment: "built", world: { ...honour({ ...set.world, wall: repaint(set.world.wall, seed) }, story), layout: seed % 4 } };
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
    // "in an old village kitchen" says where; a kitchen that is only talked about says less.
    for (const m of text.matchAll(words)) { hits += name.startsWith(m[0].toLowerCase()) && /\b(in|at|inside|into|on|behind|outside)\s+(?:[^\s,.;:!?]+\s+){0,4}$/i.test(text.slice(Math.max(0, m.index - 60), m.index)) ? 3 : 1; end = m.index + m[0].length; long = m[0].length; }
    const n = hits && hits + (end / (text.length + 1)) * 0.9 + long * 1e-6;
    if (n > most) [best, most] = [name, n];
  };
  for (const place of PLACES) count(place, RECIPES[place][5]);
  for (const name of Object.keys(FIXED) as (keyof typeof FIXED)[]) count(name, FIXED[name]);
  return best && setOf(best);
}

const INSIDE: readonly string[] = ["room", "arches", "brick", "stage"];
/** What Sarvam may answer. Anything missing or unknown falls back to the recipe for that place, so a set always comes out whole. */
export const WorldDraftSchema = z
  .object({ name: z.string().catch(""), place: z.enum(PLACES).catch("elsewhere"), backdrop: z.unknown(), floor: z.unknown(), wall: z.unknown(), centre: z.unknown(), props: z.array(z.unknown()).catch([]), sky: z.unknown(), layout: z.unknown(), air: z.unknown(), small: z.unknown(), wear: z.unknown(), glow: z.unknown(), tints: z.unknown() })
  .transform((d): World => {
    const base = worldFor(d.place, d.name);
    const props = d.props.filter((k): k is Prop => PROPS.includes(k as Prop)).filter((k, i, all) => all.indexOf(k) === i || all.indexOf(k, all.indexOf(k) + 1) === i).slice(0, 12);
    const known = <T extends string>(from: readonly T[], v: unknown, usual: T[], most: number) => { const got = Array.isArray(v) ? from.filter((k) => v.includes(k)).slice(0, most) : []; return got.length ? got : usual; };
    const tints = Object.fromEntries(Object.entries((d.tints ?? {}) as Record<string, unknown>).filter(([k, v]) => PROPS.includes(k as Prop) && WorldSchema.shape.wall.safeParse(v).success)) as World["tints"];
    const backdrop = WorldSchema.shape.backdrop.catch(base.backdrop).parse(d.backdrop);
    return {
      ...base,
      air: known(AIRS, d.air, base.air, 3), small: known(DETAILS, d.small, base.small, 10), wear: z.number().min(0).max(1).catch(base.wear).parse(d.wear), glow: z.enum(GLOWS).catch("natural").parse(d.glow), tints,
      // A kitchen in a village is still a room: 105B once put one out in the street.
      backdrop: d.place !== "elsewhere" && INSIDE.includes(base.backdrop) && !INSIDE.includes(backdrop) ? base.backdrop : backdrop,
      floor: WorldSchema.shape.floor.catch(base.floor).parse(d.floor),
      wall: WorldSchema.shape.wall.catch(base.wall).parse(d.wall),
      props: props.length ? props : base.props,
      centre: z.enum(PROPS).nullable().catch(null).parse(d.centre ?? null),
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
