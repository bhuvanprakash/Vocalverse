import type { ScenePlan } from "./scene.ts";
import { worldFor, type Place, type World } from "./world.ts";

/** A built set with its sign. What the story is about stands in the `centre`. */
const at = (place: Place, sign: string, over: Partial<World>): Pick<ScenePlan, "environment" | "world"> => ({ environment: "built", world: { ...worldFor(place, sign), ...over } });
type Line = ScenePlan["timeline"][number];
const say = (performer: string, text: string, pause = 0.6, more: Partial<Line> = {}): Line => ({ performer, kind: "dialogue", text, loop: false, pause, ...more });
const sound = (performer: string, text: string, pause = 0.4, more: Partial<Line> = {}): Line => ({ performer, kind: "foley", text, loop: false, pause, ...more });
const under = (performer: string, text: string): Line => ({ performer, kind: "foley", text, loop: true, pause: 0 });

/**
 * Handwritten scenes that need no AI, and show the planner what good looks like. In each, somebody wants something, it goes wrong, and one of them
 * ends up changed. Everyone stands where the story puts them, at their own size, and walks when it turns.
 */
export const TEMPLATES: { id: string; note: string; plan: ScenePlan }[] = [
  {
    id: "station",
    note: "A pigeon applies for the train's job. Nobody has asked the train how he is.",
    plan: {
      title: "The Interview at Platform Zero", environment: "station", genre: "comedy",
      performers: [
        { name: "Tip-Tip Department", object: "rain", body: "rain", personality: "never agree on timing", emotion: "neutral", x: 5.6, z: -7 },
        { name: "Pintu", object: "pigeon", body: "pigeon", personality: "overconfident", emotion: "proud", x: 3.4, z: -1 },
        { name: "Raghu", object: "train", body: "train", personality: "exhausted", emotion: "tired", x: -4.5, z: -2 },
        { name: "Meera", object: "announcer", body: "announcer", personality: "serious professional", emotion: "neutral", x: 0.5, z: -4 },
      ],
      timeline: [
        under("Tip-Tip Department", "टिप टिप, टप टप, टिप टिप।"),
        say("Meera", "Next candidate for the position of train, please.", 0.8),
        say("Pintu", "नमस्ते मैडम। मेरे पास बीस साल का अनुभव है। छत पर बैठने का।", 0.6, { moveTo: 1.6 }),
        say("Meera", "Can you go chhuk chhuk?", 0.5),
        sound("Pintu", "गुटर गूँ... छुक? गुटर... छुक?", 1),
        say("Raghu", "तीस साल से यही कर रहा हूँ। किसी ने पूछा तक नहीं, थक गए क्या?", 1.2, { emotion: "sad" }),
        say("Meera", "राघू जी... आज आप यात्री हैं। बैठिए।", 1),
        say("Raghu", "तो सीटी इसे दे दो। ध्यान से, गरम है।", 0.8, { emotion: "cheerful" }),
        sound("Pintu", "कूऽऽऽ!", 0.7, { emotion: "dramatic" }),
        say("Meera", "The midnight train is now a pigeon. We regret nothing.", 0.8, { emotion: "proud" }),
      ],
    },
  },
  {
    id: "street",
    note: "An umbrella is left in an autorickshaw at 2 a.m. It is afraid of rain.",
    plan: {
      title: "Rainy Street, 2 a.m.", environment: "street", genre: "detective",
      performers: [
        { name: "Baarish", object: "rain", body: "rain", personality: "gentle when asked", emotion: "whispering", x: 0.5, z: -7 },
        { name: "Bijli", object: "streetlight", body: null, personality: "has seen everything", emotion: "suspicious", x: -3.4, z: -3, size: 1.35, turn: 0.5 },
        { name: "Chhatri", object: "umbrella", body: null, personality: "never been opened", emotion: "scared", x: 1.9, z: -1.2, size: 0.85, turn: -0.3 },
        { name: "Auto Uncle", object: "autorickshaw", body: null, personality: "refuses every fare", emotion: "tired", x: 4.6, z: -2.4, size: 1.25, turn: -0.4 },
      ],
      timeline: [
        under("Baarish", "टप टप टप, टिप टिप।"),
        say("Bijli", "रात के दो बजे। गली में एक छाता। बंद। और काँपता हुआ।", 1),
        say("Chhatri", "कोई मुझे ऑटो में भूल गया। और मुझे... बारिश से डर लगता है।", 0.8),
        say("Auto Uncle", "सवारी भूल जाए तो छाता मेरा। गली का क़ानून है।", 0.6),
        say("Bijli", "इसी गली में मैं भी खड़ी हूँ, चाचा। सब देखा है मैंने।", 0.7, { emotion: "angry" }),
        sound("Auto Uncle", "टुक टुक टुक... घर्रर्र।", 0.9),
        say("Auto Uncle", "ठीक है। घर छोड़ दूँगा इसे। मीटर से।", 0.6, { emotion: "shy" }),
        say("Baarish", "खुल जा, छोटी। मैं धीरे गिरूँगी।", 1, { emotion: "whispering" }),
        sound("Chhatri", "फटाक!", 0.9, { emotion: "proud", moveTo: -0.8 }),
        say("Bijli", "उस रात पहली बार किसी ने बारिश को शुक्रिया कहा।", 1.1, { emotion: "cheerful" }),
      ],
    },
  },
  {
    id: "theatre",
    note: "The cast missed the bus. A shy thundercloud has one line, and the critic is asleep.",
    plan: {
      title: "Opening Night, Wrong Cast", environment: "theatre", genre: "drama",
      performers: [
        { name: "Hawa", object: "wind", body: "wind", personality: "sighs professionally", emotion: "whispering", x: -4.8, z: -6, turn: 0.5 },
        { name: "Ghanti", object: "bell", body: "bell", personality: "diva", emotion: "dramatic", x: -1.6, z: -3, size: 1.15, turn: 0.2 },
        { name: "Boom", object: "thunder", body: "thunder", personality: "painfully shy", emotion: "shy", x: 4.6, z: -5.5, turn: -0.5 },
        { name: "Kursi", object: "front-row chair", body: null, personality: "the critic", emotion: "tired", x: 2.6, z: 1.2, size: 0.9, turn: -2.6 },
      ],
      timeline: [
        under("Hawa", "हूऊऊऊ... शूऊऊऊ।"),
        say("Ghanti", "I do not ring. I arrive.", 1),
        sound("Ghanti", "टनननन!", 0.4),
        say("Boom", "Sorry... is this where I go boom?", 1.2),
        say("Ghanti", "Page nine! This is page two.", 0.5, { emotion: "angry" }),
        say("Kursi", "पहली पंक्ति में बैठी हूँ। अब तक नींद बहुत अच्छी आई है।", 1),
        say("Ghanti", "The critic is asleep. We are finished.", 0.8, { emotion: "nervous", moveTo: -3 }),
        say("Hawa", "बेटा, अभी। कोई देख नहीं रहा।", 0.9),
        sound("Boom", "धड़ाऽऽऽम!", 1.4, { emotion: "dramatic", moveTo: 1 }),
        say("Kursi", "वाह! फिर से! फिर से!", 0.6, { emotion: "cheerful" }),
        say("Ghanti", "He is with me.", 0.9, { emotion: "proud" }),
      ],
    },
  },
  {
    id: "cooker",
    note: "A pressure cooker's last day at work, and the whistle will not come.",
    plan: {
      title: "The Last Whistle", genre: "comedy",
      ...at("kitchen", "Sharma Kitchen", { centre: "table", props: ["stove", "sink", "shelf", "pots", "clock", "plants"], small: ["cups", "fruit", "basket", "bottles"], sky: "sunset", wall: "#c99a5e", wear: 0.5 }),
      performers: [
        { name: "Seeti Devi", object: "pressure cooker", body: null, personality: "retiring star", emotion: "proud", x: -1.9, z: -3.7, up: 0.68, size: 1.35, turn: 0.2 },
        { name: "Tawa Singh", object: "tawa", body: null, personality: "jealous, and kind about it", emotion: "angry", x: 1.7, z: -3.7, up: 0.68, size: 1.25, turn: -0.2 },
        { name: "Thandi Rani", object: "fridge", body: null, personality: "always calm", emotion: "neutral", x: 5.2, z: -7, size: 1.25, turn: -0.45 },
        { name: "Chammach", object: "spoon", body: null, personality: "easily moved", emotion: "sad", x: -5, z: -1.6, size: 0.8, turn: 0.5 },
      ],
      timeline: [
        say("Seeti Devi", "तीस साल। नौ हज़ार दालें। आज मेरी आख़िरी सीटी है।", 0.6),
        say("Tawa Singh", "और उन दालों के साथ रोटी किसने दी? मेरे लिए तो किसी ने भाषण नहीं दिया।", 0.5),
        sound("Seeti Devi", "फुस्स्स...", 1.1, { emotion: "nervous" }),
        say("Chammach", "सीटी... नहीं बजी?", 0.9, { emotion: "scared", moveTo: -3.6 }),
        say("Thandi Rani", "Everyone stay calm. I am always calm. I am a fridge.", 0.5),
        say("Seeti Devi", "शायद मैं सच में ख़त्म हो गई।", 1.1, { emotion: "sad" }),
        say("Tawa Singh", "हट। मेरी आँच ले ले। आज रोटी कच्ची रह जाएगी, चलेगा।", 0.8, { emotion: "shy", moveTo: 0.4 }),
        sound("Seeti Devi", "सीऽऽऽ! सीऽऽऽ! सीऽऽऽ!", 1, { emotion: "dramatic" }),
        say("Chammach", "मैं रो नहीं रहा। यह भाप है।", 0.9),
        say("Seeti Devi", "Dal is ready. कल से सीटी तवा बजाएगा।", 0.9, { emotion: "cheerful" }),
      ],
    },
  },
  {
    id: "haunted",
    note: "A ghost says he is tired of visitors. Then they leave.",
    plan: {
      title: "Nobody Lives Here", genre: "horror",
      ...at("haunted house", "Raat Mahal", { centre: "graves", props: ["fence", "chest", "rocks", "barrels", "fence", "tree"], small: ["lantern", "cobwebs", "broom", "logs"], air: ["mist"], sky: "night", wear: 0.95 }),
      performers: [
        { name: "Bhootnath", object: "ghost", body: null, personality: "lonely, will not say so", emotion: "tired", x: -2.6, z: -2.2, size: 1.3, turn: 0.4 },
        { name: "Kauwa", object: "crow", body: null, personality: "reports everything", emotion: "suspicious", x: 0.25, z: -4, up: 1.03, size: 0.8 },
        { name: "Darwaza", object: "old door", body: null, personality: "creaks for attention", emotion: "dramatic", x: 3.4, z: -5, size: 1.35, turn: -0.4 },
        { name: "Mombatti", object: "candle", body: null, personality: "nervous flame", emotion: "nervous", x: 2.3, z: -0.4, size: 0.7, turn: -0.4 },
      ],
      timeline: [
        sound("Darwaza", "चर्रर्र... चर्रर्र...", 0.4),
        say("Kauwa", "Three people. One torch. No common sense.", 0.7),
        say("Bhootnath", "फिर कोई आ गया। दो सौ साल से एक रात शांति नहीं मिली।", 0.8),
        say("Bhootnath", "बूऽऽऽ!", 0.9, { emotion: "dramatic", moveTo: -1 }),
        say("Darwaza", "मैंने चर्र किया, तो वे बोले, इसमें तेल डालो।", 1, { emotion: "sad" }),
        say("Kauwa", "They are leaving. They gave us two stars.", 0.7),
        say("Bhootnath", "चले गए? डरे भी नहीं? ...अब फिर सौ साल कोई नहीं आएगा।", 1.3, { emotion: "sad", moveTo: -3.4 }),
        say("Mombatti", "रुको। एक लौट रही है। अपनी टॉर्च भूल गई।", 1, { emotion: "whispering" }),
        say("Bhootnath", "जल्दी! सब अपनी जगह! और मोमबत्ती, ज़रा कम जल!", 0.4, { emotion: "cheerful", moveTo: -1.6 }),
      ],
    },
  },
  {
    id: "pirates",
    note: "The parrot has the map. The wave has seen this before.",
    plan: {
      title: "The Parrot's Terms", genre: "comedy",
      ...at("ship", "Jahaaz-e-Jugaad", { centre: "chest", props: ["mast", "barrels", "crates", "barrels", "flags"], small: ["ropes", "lantern", "bucket", "bottles"], sky: "storm" }),
      performers: [
        { name: "Kaptaan Kohra", object: "pirate captain", body: null, personality: "loud, lost", emotion: "angry", x: -2.9, z: -2.4, size: 1.3, turn: 0.7 },
        { name: "Mithu", object: "parrot", body: null, personality: "trained negotiator", emotion: "proud", x: 0.2, z: -4.6, up: 1.08, size: 0.95 },
        { name: "Lehar", object: "sea wave", body: null, personality: "bored of both", emotion: "tired", x: 4, z: -3.2, size: 1.1, turn: -0.6 },
      ],
      timeline: [
        sound("Lehar", "छपाक... छपाक...", 0.2),
        say("Kaptaan Kohra", "नक्शा दे दे, मिट्ठू! ख़ज़ाना आधा-आधा!", 0.6),
        say("Mithu", "Sixty-forty. And I choose the music.", 0.5),
        say("Kaptaan Kohra", "साठ? तू एक पाव का तोता है!", 0.4, { moveTo: -1.9 }),
        say("Lehar", "माफ़ करना। आप दोनों तीन दिन से इसी संदूक के चारों ओर घूम रहे हैं।", 1),
        say("Kaptaan Kohra", "किस... संदूक?", 1.2, { emotion: "nervous" }),
        say("Mithu", "Ah. That one. It was in clause nine.", 0.8, { emotion: "shy" }),
        sound("Kaptaan Kohra", "चर्रर्र... खटाक!", 0.6, { sky: "sunset" }),
        say("Kaptaan Kohra", "यह तो... बिस्कुट हैं?", 1, { emotion: "sad" }),
        say("Mithu", "My biscuits. Fine. Fifty-fifty.", 1, { emotion: "cheerful" }),
      ],
    },
  },
  {
    id: "moon",
    note: "The aliens ordered chai four thousand years ago. It has just arrived.",
    plan: {
      title: "Chai on the Moon", genre: "scifi",
      ...at("space", "Moon Base Chai", { centre: "stall", props: ["screens", "rocket", "crates", "barrels", "plants"], small: ["cups", "papers", "radio", "ropes"], sky: "night" }),
      performers: [
        { name: "Commander Rao", object: "astronaut", body: null, personality: "follows procedure", emotion: "neutral", x: -3.8, z: -1.8, size: 1.25, turn: 0.7 },
        { name: "Zub", object: "alien", body: null, personality: "very polite, very late", emotion: "cheerful", x: 2.9, z: -1.2, size: 1.2, turn: -0.6 },
        { name: "Robo Bhai", object: "robot", body: null, personality: "literal", emotion: "robotic", x: 5.8, z: -5, size: 1.35, turn: -0.6 },
        { name: "Ketli", object: "kettle", body: null, personality: "grandmother of the base", emotion: "proud", x: -1.7, z: -0.6, size: 1.05, turn: 0.2 },
      ],
      timeline: [
        sound("Robo Bhai", "बीप. बूप. बीप.", 0.2),
        say("Commander Rao", "Base, there is someone at the door. Green. Holding a token.", 0.6),
        say("Zub", "दो कटिंग चाय। चार हज़ार साल पहले ऑर्डर दिया था।", 0.7),
        say("Robo Bhai", "Token valid. Estimated delay: apologies.", 0.6),
        say("Commander Rao", "First contact needs a form. Nobody moves.", 0.6, { emotion: "nervous" }),
        say("Ketli", "मेहमान को दरवाज़े पर खड़ा रखोगे? हटो।", 0.5, { emotion: "angry", moveTo: 0.6 }),
        sound("Ketli", "खुदबुद खुदबुद... सीऽऽऽ।", 0.6),
        say("Robo Bhai", "Warning. Milk is floating. Recommend straw.", 0.7),
        say("Zub", "हमारे ग्रह पर यही स्वाद था। फिर बनाने वाली चली गई।", 1.2, { emotion: "sad" }),
        say("Ketli", "तो बैठो, बेटा। बिस्कुट भी हैं।", 1, { emotion: "cheerful" }),
        say("Commander Rao", "Base... cancel the form. Send biscuits.", 0.9, { emotion: "cheerful", moveTo: -2.6 }),
      ],
    },
  },
  {
    id: "jungle",
    note: "The tiger wants one Sunday off. A rabbit has an appointment.",
    plan: {
      title: "The Tiger's Day Off", genre: "comedy",
      ...at("forest", "Vanraj Colony", { centre: "rocks", props: ["tree", "plants", "rocks", "plants", "tree"], small: ["mushrooms", "logs", "birds"], air: ["leaves"], sky: "dawn" }),
      performers: [
        { name: "Sheru", object: "tiger", body: null, personality: "wants a nap", emotion: "tired", x: -2.7, z: -1.8, size: 1.35, turn: 0.5 },
        { name: "Bandar Babu", object: "monkey", body: null, personality: "self-appointed manager", emotion: "cheerful", x: 2, z: -3, size: 0.9, turn: -0.4 },
        { name: "Khargosh", object: "rabbit", body: null, personality: "booked in advance", emotion: "nervous", x: 4, z: 0, size: 0.62, turn: -0.7 },
        { name: "Gajraj", object: "elephant", body: null, personality: "slow and wise", emotion: "neutral", x: 5.6, z: -6, size: 1.75, turn: -0.5 },
      ],
      timeline: [
        say("Sheru", "आज इतवार है। आज किसी को नहीं डराऊँगा।", 0.5),
        say("Bandar Babu", "सर, दस बजे का अपॉइंटमेंट आ गया है!", 0.5),
        say("Khargosh", "तीन महीने पहले बुक किया था। बस एक छोटी सी दहाड़?", 0.7, { moveTo: 1 }),
        sound("Sheru", "खर्रर्र... खर्रर्र...", 0.8),
        say("Gajraj", "Let him sleep. We all live longer.", 0.7),
        say("Khargosh", "मैं पूरा जंगल पार करके आया हूँ!", 0.6, { emotion: "sad" }),
        sound("Khargosh", "ग्रर्रर्र... दहाऽऽड़!", 0.8, { emotion: "dramatic", moveTo: -0.7 }),
        say("Sheru", "माँ! ...यह कौन था?", 0.5, { emotion: "scared", moveTo: -4 }),
        say("Bandar Babu", "सर, यह तो आपसे अच्छा है।", 0.8),
        say("Sheru", "रख लो इसे। हर इतवार।", 0.9, { emotion: "cheerful" }),
      ],
    },
  },
  {
    id: "court",
    note: "An alarm clock is on trial for waking people. The judge has slept badly too.",
    plan: {
      title: "State versus Alarm Clock", genre: "drama",
      ...at("courtroom", "Sessions Court 5", { centre: "desk", props: ["bench", "portraits", "shelf", "pillar", "pillar"], small: ["papers", "books", "typewriter"], sky: "day" }),
      performers: [
        { name: "Judge Hathoda", object: "judge", body: null, personality: "short of sleep", emotion: "tired", x: -0.1, z: -4.1, up: 1.41, size: 1.05 },
        { name: "Ghadi Prasad", object: "clock", body: "clock", personality: "insists on the truth", emotion: "nervous", x: -4, z: -1, size: 1.15, turn: 0.7 },
        { name: "Takiya", object: "pillow", body: null, personality: "the victim", emotion: "sad", x: 4, z: -1.6, turn: -0.7 },
        { name: "Murga", object: "rooster", body: null, personality: "lost his job to the accused", emotion: "angry", x: 5.8, z: -4.4, size: 0.95, turn: -0.6 },
      ],
      timeline: [
        say("Judge Hathoda", "Order! The clock will stop ticking while I am speaking.", 0.5),
        sound("Ghadi Prasad", "टिक. टिक. टिक.", 0.5),
        say("Takiya", "रोज़ सुबह पाँच बजे, माई लॉर्ड। रोज़। इतवार को भी।", 0.7, { moveTo: 3 }),
        say("Murga", "पाँच बजे मैं बोलता था! इसने मेरी नौकरी खा ली!", 0.4),
        say("Ghadi Prasad", "मैंने सिर्फ़ सच बोला था। वह भी समय पर।", 0.9),
        say("Judge Hathoda", "And who woke this court at five today?", 0.8, { emotion: "suspicious" }),
        say("Ghadi Prasad", "मैंने नहीं, माई लॉर्ड। आप सोए ही नहीं थे।", 1.3, { emotion: "whispering", moveTo: -2.6 }),
        say("Judge Hathoda", "...The court finds everybody tired.", 1.4, { emotion: "sad" }),
        say("Judge Hathoda", "Sentence: five more minutes. For the whole city.", 0.8, { emotion: "cheerful" }),
        sound("Murga", "कुकड़ूँ... अच्छा, कल सही।", 0.7, { emotion: "shy" }),
      ],
    },
  },
  {
    id: "reef",
    note: "A suitcase has fallen into the sea, and it is the biggest news in years.",
    plan: {
      title: "Breaking News, Deep Water", genre: "default",
      ...at("underwater", "Machhli News 24", { centre: "coral", props: ["coral", "rocks", "chest", "coral", "coral", "rocks"], small: ["ropes", "bottles"] }),
      performers: [
        { name: "Machhli Mehta", object: "fish", body: null, personality: "breathless reporter", emotion: "dramatic", x: -2.8, z: -1.2, up: 0.25, size: 1.25, turn: 0.4 },
        { name: "Dabba", object: "suitcase", body: null, personality: "was going to Goa", emotion: "sad", x: 2, z: -0.8, size: 1.05, turn: -0.3 },
        { name: "Mendhak", object: "frog", body: null, personality: "only visiting", emotion: "suspicious", x: 4.8, z: -3, size: 0.8, turn: -0.6 },
      ],
      timeline: [
        sound("Machhli Mehta", "बुड़ बुड़ बुड़!", 0.2),
        say("Machhli Mehta", "ब्रेकिंग न्यूज़! ऊपर से एक सूटकेस गिरा है! हम सबसे पहले पहुँचे!", 0.4, { moveTo: -1 }),
        say("Dabba", "I was going to Goa. Technically, I arrived.", 0.8),
        say("Machhli Mehta", "अंदर क्या है? बम? सोना? घोटाला?", 0.4),
        say("Dabba", "एक स्वेटर। दादी ने बुना था। वह रास्ता देख रही होंगी।", 1.2),
        say("Mendhak", "मैं तो बस नहाने आया था... पर ऊपर का रास्ता मुझे पता है।", 1, { emotion: "shy", moveTo: 3.3 }),
        say("Dabba", "You can carry a suitcase?", 0.7, { emotion: "nervous" }),
        say("Mendhak", "नहीं। पर यहाँ तो सब तैरता है।", 0.7, { emotion: "proud" }),
        say("Machhli Mehta", "ब्रेकिंग न्यूज़: एक सूटकेस घर जा रहा है। कैमरा बंद करो, मैं रो रही हूँ।", 1, { emotion: "sad" }),
      ],
    },
  },
  {
    id: "farm",
    note: "The cow has called a press conference. Her demand is one word long.",
    plan: {
      title: "The Cow Has a Statement", genre: "comedy",
      ...at("farm", "Gaay Kheti Farm", { centre: "hay", props: ["hut", "fence", "barrels", "tree", "fence"], small: ["bucket", "cart", "scarecrow", "basket"], sky: "dawn" }),
      performers: [
        { name: "Gauri", object: "cow", body: null, personality: "media trained", emotion: "proud", x: -2.9, z: -1.8, size: 1.55, turn: 0.5 },
        { name: "Murga", object: "rooster", body: null, personality: "ran out of mornings", emotion: "angry", x: 0.1, z: -4, up: 1.36, size: 0.85 },
        { name: "Moti", object: "dog", body: null, personality: "the press", emotion: "cheerful", x: 1.6, z: 0.2, size: 0.8, turn: -0.9 },
        { name: "Kisan Kaka", object: "farmer", body: null, personality: "did not agree to this", emotion: "tired", x: 3.9, z: -2.4, size: 1.2, turn: -0.6 },
      ],
      timeline: [
        sound("Murga", "कुकड़ूँ कूँऽऽ!", 0.2),
        say("Gauri", "Good morning. No questions about milk, please.", 0.6),
        say("Moti", "मैडम! मैडम! दूध के बारे में एक सवाल!", 0.4, { moveTo: 0.2 }),
        say("Kisan Kaka", "यह गाय कल से अंग्रेज़ी बोल रही है।", 0.7),
        say("Gauri", "बारह साल से पैकेट पर किसी और गाय की फ़ोटो है।", 1, { emotion: "sad" }),
        say("Murga", "उस गाय का तो रंग भी अलग है!", 0.4),
        say("Kisan Kaka", "अरे... किसी ने बताया क्यों नहीं? तेरी फ़ोटो तो मेरे बटुए में है।", 1.2, { emotion: "shy", moveTo: 1.9 }),
        say("Gauri", "...Twelve years? In your wallet?", 1.1, { emotion: "shy" }),
        say("Moti", "ब्रेकिंग! हड़ताल ख़त्म! सब लोग रो रहे हैं!", 0.6, { sky: "day" }),
        say("Gauri", "I will now take questions about milk.", 0.9, { emotion: "cheerful" }),
      ],
    },
  },
];
