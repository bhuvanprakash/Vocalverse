import scene from "@content/platform-zero.json";
import voices from "@content/voices.json";
import library from "@content/voice-library.json";
import type { ActorId, VoiceSettings } from "@/lib/types";
import { clamp, newId, type Emotion, type Performer } from "./schema";

/**
 * Bulbul has no emotion parameter. A direction like "nervous" is performed with its documented
 * pace, pitch, loudness and temperature controls.
 */
export const DELIVERY: Record<Emotion, { pace: number; pitch: number; loudness: number; temperature: number }> = {
  neutral: { pace: 1, pitch: 0, loudness: 1, temperature: 0.6 },
  cheerful: { pace: 1.12, pitch: 0.12, loudness: 1.1, temperature: 0.8 },
  nervous: { pace: 1.18, pitch: 0.1, loudness: 0.85, temperature: 0.95 },
  scared: { pace: 1.25, pitch: 0.2, loudness: 0.9, temperature: 1 },
  sad: { pace: 0.8, pitch: -0.1, loudness: 0.8, temperature: 0.7 },
  angry: { pace: 1.12, pitch: -0.05, loudness: 1.6, temperature: 0.9 },
  tired: { pace: 0.75, pitch: -0.12, loudness: 0.8, temperature: 0.6 },
  whispering: { pace: 0.85, pitch: 0, loudness: 0.4, temperature: 0.6 },
  dramatic: { pace: 0.82, pitch: -0.05, loudness: 1.35, temperature: 1 },
  shy: { pace: 0.9, pitch: 0.12, loudness: 0.55, temperature: 0.7 },
  proud: { pace: 0.92, pitch: -0.08, loudness: 1.4, temperature: 0.8 },
  suspicious: { pace: 0.85, pitch: -0.12, loudness: 0.8, temperature: 0.7 },
  robotic: { pace: 1, pitch: -0.05, loudness: 1, temperature: 0.05 },
};

export const lineVoice = (p: Pick<Performer, "voice" | "emotion">, c: { emotion: Emotion | null }): VoiceSettings => voiceRequest({ voice: p.voice, emotion: c.emotion ?? p.emotion });

export function voiceRequest(p: Pick<Performer, "voice" | "emotion">): VoiceSettings {
  // Same request the show makes, so a performance already in the cache is never paid for twice.
  if (p.emotion === "neutral") return { speaker: p.voice.speaker, pitch: p.voice.pitch, pace: p.voice.pace, loudness: p.voice.loudness };
  const d = DELIVERY[p.emotion];
  return {
    speaker: p.voice.speaker,
    pitch: clamp(p.voice.pitch + d.pitch, -0.5, 0.5),
    pace: clamp(p.voice.pace * d.pace, 0.5, 2),
    loudness: clamp(p.voice.loudness * d.loudness, 0.1, 2.5),
    temperature: d.temperature,
  };
}

export const VOICE_LIBRARY = library as { speaker: string; family: string; name: string; language: string; style: string }[];

export const BODY_COLORS: Record<ActorId, string> = {
  train: "#D93D48", rain: "#4CC99B", bell: "#F2BC4B", pigeon: "#9AA6DB", steps: "#F2945E",
  thunder: "#906DF2", clock: "#F5E5C9", wind: "#6BBBE0", chai: "#E69245", announcer: "#906DF2",
};
const SPARE = ["#E98BB0", "#7FC8A9", "#D9A441", "#7EA6E0", "#C98BD9", "#D97B5B"];

/** Voices that can speak a language on the current model. Bulbul v3 voices take any of them; v4 voices are made for one. */
export const voicesFor = (language: string) => voicesForModel().filter((v) => v.language === "any" || v.language === language);

/** The model family the server speaks with; set once from GET /api/speech. */
let family: "bulbul:v3" | "bulbul:v4" = "bulbul:v4";
export const setVoiceFamily = (model: string) => {
  family = model.startsWith("bulbul:v3") ? "bulbul:v3" : "bulbul:v4";
};
export const voicesForModel = () => VOICE_LIBRARY.filter((v) => v.family === family);
export const bodyVoice = (body: ActorId): VoiceSettings => voices[family][body];

/** Who plays a part nobody has cast yet: the station's own voice for its characters, otherwise someone who speaks the language. */
export function firstVoice(body: ActorId | null, language: string, index: number): string {
  if (body) return bodyVoice(body).speaker;
  const fits = voicesFor(language), pool = fits.length ? fits : voicesForModel();
  return pool[(index * 7 + 3) % pool.length].speaker;
}

export function makePerformer(over: Partial<Performer> & { name: string }, index = 0): Performer {
  const body = over.body ?? null;
  const pool = voicesForModel();
  const voice = over.voice ?? (body ? bodyVoice(body) : { speaker: pool[(index * 7 + 3) % pool.length].speaker, pitch: 0, pace: 1, loudness: 1 });
  return {
    id: newId("cast"), object: "", personality: "", color: body ? BODY_COLORS[body] : SPARE[index % SPARE.length],
    language: "hi-IN", emotion: "neutral", x: 0, z: -2, up: 0, turn: 0, size: 1, gain: 0.8, rate: 1, density: 1, mute: false, solo: false, effect: "none",
    bible: { style: "", relationships: "", avoid: "" }, locks: [],
    ...over, body, voice,
  };
}

/** One of the ten Platform Zero performers as an editable project member. */
export function stationPerformer(id: ActorId): Performer {
  const seed = scene.actors.find((a) => a.id === id)!;
  return makePerformer({
    id, name: seed.name, object: id, personality: seed.personality, body: id, x: Math.round(seed.pan * 50) / 10, z: -2,
    gain: Math.min(1, seed.gain * 1.3),
  });
}

/** Hindi typed in English letters, by small words English does not have. Two are needed, so a borrowed one is not enough. */
const HINGLISH = /\b(hai|hain|hoon|hun|ho|hoti|hota|hua|nahi|nahin|kya|kyun|kaun|kab|kahan|kaise|yahan|yahin|abhi|aaj|bhi|toh|tum|aap|mera|meri|mere|mujhe|humein|ki|ke|ka|ko|se|ek|yeh|woh|aur|lekin|raha|rahi|rahe|sakta|sakti|dijiye|kijiye|karo|chahiye|wali|wala|paas|liye|gaya|gayi|matlab|bahut|kuch|mein|aane)\b/gi;
export const detectLanguage = (text: string, fallback = "en-IN"): string => {
  const scripts: [RegExp, string][] = [
    [/[\u0980-\u09FF]/, "bn-IN"], [/[\u0A00-\u0A7F]/, "pa-IN"], [/[\u0A80-\u0AFF]/, "gu-IN"], [/[\u0B00-\u0B7F]/, "od-IN"],
    [/[\u0B80-\u0BFF]/, "ta-IN"], [/[\u0C00-\u0C7F]/, "te-IN"], [/[\u0C80-\u0CFF]/, "kn-IN"], [/[\u0D00-\u0D7F]/, "ml-IN"],
  ];
  const hit = scripts.find(([re]) => re.test(text));
  if (hit) return hit[1];
  if (/[\u0900-\u097F]/.test(text)) return fallback === "mr-IN" ? "mr-IN" : "hi-IN";
  return new Set(text.toLowerCase().match(HINGLISH)).size > 1 ? "hi-IN" : "en-IN";
};
