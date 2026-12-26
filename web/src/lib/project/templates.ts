import type { ScenePlan } from "./scene.ts";
import { dress, worldFor, type Place } from "./world.ts";

/** A built set with its sign, dressed by the scene's own words. */
const at = (place: Place, sign: string, story = sign) => dress({ environment: "built", world: worldFor(place, sign) }, story) as Pick<ScenePlan, "environment" | "world">;


/** Handwritten scenes that need no AI, and show the planner what good looks like. */
export const TEMPLATES: { id: string; note: string; plan: ScenePlan }[] = [
  {
    id: "station",
    note: "A pigeon applies for the train's job.",
    plan: {
      title: "The Interview at Platform Zero", environment: "station", genre: "comedy",
      performers: [
        { name: "Tip-Tip Department", object: "rain", body: "rain", personality: "never agree on timing", emotion: "neutral", x: 0, z: -7 },
        { name: "Pintu", object: "pigeon", body: "pigeon", personality: "overconfident", emotion: "proud", x: 2.5, z: -1 },
        { name: "Raghu", object: "train", body: "train", personality: "exhausted", emotion: "tired", x: -4.5, z: -2 },
        { name: "Meera", object: "announcer", body: "announcer", personality: "serious professional", emotion: "neutral", x: 0.5, z: -4 },
      ],
      timeline: [
        { performer: "Tip-Tip Department", kind: "foley", text: "टिप टिप, टप टप, टिप टिप।", loop: true, pause: 0 },
        { performer: "Meera", kind: "dialogue", text: "Next candidate for the position of train, please.", loop: false, pause: 0.8 },
        { performer: "Pintu", kind: "dialogue", text: "नमस्ते मैडम। मेरे पास बीस साल का अनुभव है। छत पर बैठने का।", loop: false, pause: 0.6 },
        { performer: "Meera", kind: "dialogue", text: "Can you go chhuk chhuk?", loop: false, pause: 0.5 },
        { performer: "Pintu", kind: "foley", text: "गुटर गूँ... छुक?", loop: false, pause: 1 },
        { performer: "Raghu", kind: "dialogue", text: "इसे रख लो। मैं घर जा रहा हूँ।", loop: false, pause: 1.2 },
      ],
    },
  },
  {
    id: "street",
    note: "Rain, an autorickshaw and a streetlight with opinions.",
    plan: {
      title: "Rainy Street, 2 a.m.", environment: "street", genre: "detective",
      performers: [
        { name: "Baarish", object: "rain", body: "rain", personality: "gossip", emotion: "whispering", x: 0, z: -6 },
        { name: "Bijli", object: "streetlight", body: null, personality: "has seen everything", emotion: "suspicious", x: -4, z: -3 },
        { name: "Auto Uncle", object: "autorickshaw", body: null, personality: "refuses every fare", emotion: "tired", x: 4.5, z: -2 },
      ],
      timeline: [
        { performer: "Baarish", kind: "foley", text: "टप टप टप, टिप टिप।", loop: true, pause: 0 },
        { performer: "Bijli", kind: "dialogue", text: "दो बजे रात को, इस गली में सिर्फ दो लोग आते हैं। चोर, और उनके ऑटो वाले।", loop: false, pause: 1 },
        { performer: "Auto Uncle", kind: "foley", text: "टुक टुक टुक टुक।", loop: false, pause: 0.6 },
        { performer: "Auto Uncle", kind: "dialogue", text: "मीटर से नहीं जाऊँगा।", loop: false, pause: 0.5 },
        { performer: "Bijli", kind: "dialogue", text: "मैंने पूछा भी नहीं था।", loop: false, pause: 1.1 },
      ],
    },
  },
  {
    id: "theatre",
    note: "The understudies take over opening night.",
    plan: {
      title: "Opening Night, Wrong Cast", environment: "theatre", genre: "drama",
      performers: [
        { name: "Boom", object: "thunder", body: "thunder", personality: "painfully shy", emotion: "shy", x: 3.5, z: -4 },
        { name: "Ghanti", object: "bell", body: "bell", personality: "diva", emotion: "dramatic", x: -2.5, z: -1 },
        { name: "Hawa", object: "wind", body: "wind", personality: "sighs professionally", emotion: "sad", x: 0.5, z: -6 },
      ],
      timeline: [
        { performer: "Hawa", kind: "foley", text: "हूऊऊऊ... शूऊऊऊ।", loop: true, pause: 0 },
        { performer: "Ghanti", kind: "dialogue", text: "I do not ring. I arrive.", loop: false, pause: 1 },
        { performer: "Ghanti", kind: "foley", text: "टनननन!", loop: false, pause: 0.4 },
        { performer: "Boom", kind: "dialogue", text: "Sorry... is this a good time to go boom?", loop: false, pause: 1.4 },
        { performer: "Ghanti", kind: "dialogue", text: "No.", loop: false, pause: 0.7 },
        { performer: "Boom", kind: "foley", text: "...धड़ाम।", loop: false, pause: 1.5 },
      ],
    },
  },
  {
    id: "cooker",
    note: "A cooker retires. The tawa has opinions.",
    plan: {
      title: "The Last Whistle", ...at("kitchen", "Sharma Kitchen", "a pressure cooker by the fridge, late morning"), genre: "comedy",
      performers: [
        { name: "Seeti Devi", object: "pressure cooker", body: null, personality: "retiring star", emotion: "dramatic", x: -1.8, z: -1 },
        { name: "Tawa Singh", object: "tawa", body: null, personality: "jealous", emotion: "angry", x: 2.2, z: -1.2 },
        { name: "Chammach", object: "spoon", body: null, personality: "easily moved", emotion: "sad", x: 5, z: -3 },
      ],
      timeline: [
        { performer: "Seeti Devi", kind: "foley", text: "सीऽऽऽ! सीऽऽऽ!", loop: false, pause: 0 },
        { performer: "Seeti Devi", kind: "dialogue", text: "तीस साल सीटी बजाई है। आज आख़िरी बार बजेगी।", loop: false, pause: 0.6 },
        { performer: "Tawa Singh", kind: "dialogue", text: "और रोटी किसने बनाई? किसी ने मेरे लिए भाषण नहीं दिया।", loop: false, pause: 0.6 },
        { performer: "Chammach", kind: "dialogue", text: "मैं रो नहीं रहा। यह भाप है।", loop: false, pause: 0.8 },
        { performer: "Seeti Devi", kind: "dialogue", text: "Dal is ready. So am I.", loop: false, pause: 0.8 },
      ],
    },
  },
  {
    id: "haunted",
    note: "A ghost complains about the living.",
    plan: {
      title: "Nobody Lives Here", ...at("haunted house", "Raat Mahal", "ghost, candles, portraits, midnight storm"), genre: "horror",
      performers: [
        { name: "Bhootnath", object: "ghost", body: null, personality: "tired of tourists", emotion: "tired", x: -2, z: -1 },
        { name: "Darwaza", object: "old door", body: null, personality: "creaks for attention", emotion: "dramatic", x: 2.6, z: -2.4 },
        { name: "Kauwa", object: "crow", body: null, personality: "reports everything", emotion: "suspicious", x: 5, z: -1 },
      ],
      timeline: [
        { performer: "Darwaza", kind: "foley", text: "चर्रर्र... चर्रर्र...", loop: false, pause: 0 },
        { performer: "Bhootnath", kind: "dialogue", text: "फिर कोई आ गया। दो सौ साल से एक रात शांति नहीं मिली।", loop: false, pause: 0.8 },
        { performer: "Kauwa", kind: "dialogue", text: "Three people. One torch. No common sense.", loop: false, pause: 0.6 },
        { performer: "Bhootnath", kind: "dialogue", text: "Tell them the haunting is closed on Sundays.", loop: false, pause: 0.8 },
      ],
    },
  },
  {
    id: "pirates",
    note: "The parrot has the map and wants a contract.",
    plan: {
      title: "The Parrot's Terms", ...at("ship", "Jahaaz-e-Jugaad", "pirate ship in a storm with treasure"), genre: "comedy",
      performers: [
        { name: "Kaptaan Kohra", object: "pirate captain", body: null, personality: "loud, lost", emotion: "angry", x: -1.8, z: -1 },
        { name: "Mithu", object: "parrot", body: null, personality: "trained negotiator", emotion: "proud", x: 2, z: -1.2 },
        { name: "Lehar", object: "sea wave", body: null, personality: "bored of both", emotion: "suspicious", x: 5, z: -4 },
      ],
      timeline: [
        { performer: "Lehar", kind: "foley", text: "छपाक... छपाक...", loop: false, pause: 0 },
        { performer: "Kaptaan Kohra", kind: "dialogue", text: "नक्शा दे दे, मिट्ठू! खज़ाना आधा-आधा!", loop: false, pause: 0.6 },
        { performer: "Mithu", kind: "dialogue", text: "Sixty-forty. And I choose the music.", loop: false, pause: 0.5 },
        { performer: "Lehar", kind: "dialogue", text: "आप दोनों गोल-गोल घूम रहे हैं।", loop: false, pause: 0.9 },
      ],
    },
  },
  {
    id: "moon",
    note: "A chai order reaches the wrong planet.",
    plan: {
      title: "Chai on the Moon", ...at("space", "Moon Base Chai", "rocket and computers on the moon at night"), genre: "default",
      performers: [
        { name: "Commander Rao", object: "astronaut", body: null, personality: "follows procedure", emotion: "neutral", x: -2, z: -1 },
        { name: "Zub", object: "alien", body: null, personality: "very polite", emotion: "cheerful", x: 2, z: -1 },
        { name: "Robo Bhai", object: "robot", body: null, personality: "literal", emotion: "neutral", x: 5, z: -3 },
      ],
      timeline: [
        { performer: "Robo Bhai", kind: "foley", text: "बीप. बूप. बीप.", loop: false, pause: 0 },
        { performer: "Commander Rao", kind: "dialogue", text: "Base, someone here is asking for two cutting chai.", loop: false, pause: 0.6 },
        { performer: "Zub", kind: "dialogue", text: "और बिस्कुट। हम चार हज़ार साल से इंतज़ार कर रहे हैं।", loop: false, pause: 0.7 },
        { performer: "Robo Bhai", kind: "dialogue", text: "Milk floats. Recommend straw.", loop: false, pause: 0.8 },
      ],
    },
  },
  {
    id: "jungle",
    note: "The tiger is told about office hours.",
    plan: {
      title: "The Tiger's Day Off", ...at("forest", "Vanraj Colony", "trees at dawn"), genre: "comedy",
      performers: [
        { name: "Sheru", object: "tiger", body: null, personality: "wants a nap", emotion: "tired", x: -2, z: -1 },
        { name: "Bandar Babu", object: "monkey", body: null, personality: "self-appointed manager", emotion: "cheerful", x: 2, z: -1.2 },
        { name: "Gajraj", object: "elephant", body: null, personality: "slow and wise", emotion: "neutral", x: 5.2, z: -3.4 },
      ],
      timeline: [
        { performer: "Sheru", kind: "dialogue", text: "आज इतवार है। आज किसी को नहीं डराऊँगा।", loop: false, pause: 0.4 },
        { performer: "Bandar Babu", kind: "dialogue", text: "सर, दो हिरन अपॉइंटमेंट लेकर आए हैं!", loop: false, pause: 0.5 },
        { performer: "Gajraj", kind: "dialogue", text: "Let him sleep. We all live longer.", loop: false, pause: 0.9 },
        { performer: "Sheru", kind: "foley", text: "खर्रर्र... खर्रर्र...", loop: false, pause: 0.6 },
      ],
    },
  },
  {
    id: "court",
    note: "The alarm clock is on trial for waking people.",
    plan: {
      title: "State versus Alarm Clock", ...at("courtroom", "Sessions Court 5", "judge at noon"), genre: "drama",
      performers: [
        { name: "Judge Hathoda", object: "judge", body: null, personality: "has heard it all", emotion: "neutral", x: 0, z: -3 },
        { name: "Ghadi Prasad", object: "clock", body: "clock", personality: "insists on punctuality", emotion: "nervous", x: -3, z: -1 },
        { name: "Takiya", object: "pillow", body: null, personality: "the victim", emotion: "sad", x: 3, z: -1 },
      ],
      timeline: [
        { performer: "Judge Hathoda", kind: "dialogue", text: "Order! The clock will stop ticking while I am speaking.", loop: false, pause: 0.4 },
        { performer: "Ghadi Prasad", kind: "foley", text: "टिक. टिक. टिक.", loop: false, pause: 0.4 },
        { performer: "Takiya", kind: "dialogue", text: "रोज़ सुबह पाँच बजे, माई लॉर्ड। रोज़।", loop: false, pause: 0.7 },
        { performer: "Ghadi Prasad", kind: "dialogue", text: "मैंने सिर्फ सच बोला था।", loop: false, pause: 0.8 },
      ],
    },
  },
  {
    id: "reef",
    note: "A fish has news and everyone is underwater.",
    plan: {
      title: "Breaking News, Deep Water", ...at("underwater", "Machhli News 24", "coral and a treasure chest"), genre: "default",
      performers: [
        { name: "Machhli Mehta", object: "fish", body: null, personality: "breathless reporter", emotion: "cheerful", x: -1.8, z: -1 },
        { name: "Mendhak", object: "frog", body: null, personality: "only visiting", emotion: "suspicious", x: 2.2, z: -1.2 },
        { name: "Dabba", object: "suitcase", body: null, personality: "fell off a boat", emotion: "sad", x: 5, z: -3 },
      ],
      timeline: [
        { performer: "Machhli Mehta", kind: "foley", text: "बुड़ बुड़ बुड़!", loop: false, pause: 0 },
        { performer: "Machhli Mehta", kind: "dialogue", text: "ब्रेकिंग न्यूज़! ऊपर से एक सूटकेस गिरा है!", loop: false, pause: 0.5 },
        { performer: "Dabba", kind: "dialogue", text: "I was going to Goa. Technically, I arrived.", loop: false, pause: 0.8 },
        { performer: "Mendhak", kind: "dialogue", text: "मैं तो बस नहाने आया था।", loop: false, pause: 0.8 },
      ],
    },
  },
  {
    id: "farm",
    note: "A cow gives a press conference.",
    plan: {
      title: "The Cow Has a Statement", ...at("farm", "Gaay Kheti Farm", "cow and hay at sunrise"), genre: "comedy",
      performers: [
        { name: "Gauri", object: "cow", body: null, personality: "media trained", emotion: "proud", x: -1.6, z: -1 },
        { name: "Kisan Kaka", object: "farmer", body: null, personality: "did not agree to this", emotion: "tired", x: 2.2, z: -1.4 },
        { name: "Murga", object: "rooster", body: null, personality: "ran out of mornings", emotion: "angry", x: 5, z: -3 },
      ],
      timeline: [
        { performer: "Murga", kind: "foley", text: "कुकड़ूँ कूँऽऽ!", loop: false, pause: 0 },
        { performer: "Gauri", kind: "dialogue", text: "No questions about milk, please.", loop: false, pause: 0.6 },
        { performer: "Kisan Kaka", kind: "dialogue", text: "यह गाय कल से अंग्रेज़ी बोल रही है।", loop: false, pause: 0.7 },
        { performer: "Gauri", kind: "dialogue", text: "और किसान आज से दूध ख़ुद देगा।", loop: false, pause: 0.9 },
      ],
    },
  },
];
