import type { ScenePlan } from "./scene.ts";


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
];
