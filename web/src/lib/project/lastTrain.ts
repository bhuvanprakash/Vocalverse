import { character, insertAfter, newEvent, readAsWritten, type Story } from "./story.ts";
import { toParagraphs, type Source } from "./source.ts";

/** The built-in story: a page of script, so the whole way from paper to performance can be tried without a file. */
export const LAST_TRAIN = `THE LAST TRAIN TO PLATFORM ZERO

SCENE 1 — MIDNIGHT

Rain falls over an almost empty railway station.

An old clock struggles to reach midnight.

A tired announcer switches on her microphone.

MEERA:
Yatriyon se nivedan hai ki platform number zero par aane wali train kuch samay ke liye late hai.

RAGHU:
Late nahi hoon. Main break par hoon.

MEERA:
Raghu, tum train ho.

RAGHU:
Toh? Train ko thakaan nahi hoti?

The rain suddenly becomes quieter.

RAIN:
Agar Raghu ko break mil raha hai, toh mujhe bhi chahiye.

A pigeon steps forward.

PINTU:
Sir, ek mauka dijiye. Main train chala sakta hoon.

MEERA:
Tum kabootar ho.

PINTU:
Exactly. Mere paas already flight experience hai.

The station becomes silent.

A tiny thundercloud nervously enters.

BOOM:
Sorry... meri entry abhi hai kya?`;

const CAST: Record<string, Parameters<typeof character>[1]> = {
  Meera: { object: "announcer", body: "announcer", personality: "Tired, official, unsurprised" },
  Raghu: { object: "train", body: "train", personality: "Worn out and stubborn" },
  Rain: { object: "rain", body: "rain", personality: "Always wants what others have" },
  Pintu: { object: "pigeon", body: "pigeon", personality: "Sure of himself, wrongly" },
  Boom: { object: "thundercloud", body: "thunder", personality: "Tiny and terrified" },
};

/** Read by rules, then given what a stage manager would add: three sounds and the pauses the jokes need. */
export function lastTrain(): { source: Source; story: Story } {
  const source: Source = { from: "paste", paragraphs: toParagraphs(LAST_TRAIN) };
  let story = readAsWritten(source);
  const from = (words: string) => source.paragraphs.find((p) => p.text.startsWith(words))!.id;
  const event = (words: string) => story.scenes.flatMap((s) => s.events).find((e) => e.text.startsWith(words))!.id;
  story = { ...story, title: "The Last Train to Platform Zero", characters: story.characters.map((c) => ({ ...c, ...CAST[c.name] })) };
  const sound = (who: string, text: string, words: string) => newEvent({ type: "vocal_foley", who, text, loop: true, source: from(words), origin: "adapted" });
  story = insertAfter(story, event("Rain falls"), sound("Rain", "टिप टिप, टप टप, टिप टिप।", "Rain falls"));
  story = insertAfter(story, event("An old clock"), sound("Clock", "टिक टॉक, टिक टॉक, टिक टॉक।", "An old clock"));
  // The pigeon's own approved recording, so one sound is already there before anything is spent.
  story = insertAfter(story, event("A pigeon"), newEvent({ type: "vocal_foley", who: "Pintu", text: "गुटर गूँ, गुटर गूँ।", source: from("A pigeon"), origin: "adapted", seconds: 0.2 }));
  story.characters.push(character("Clock", { object: "station clock", body: "clock" }));
  const wait: Record<string, number> = { "Late nahi": 0.9, "Toh? Train": 0.8, "Tum kabootar": 0.9, "Exactly": 0.7, "A tiny thundercloud": 1.6, "Sorry": 1.2 };
  for (const [words, seconds] of Object.entries(wait)) { const id = event(words); story = { ...story, scenes: story.scenes.map((s) => ({ ...s, events: s.events.map((e) => (e.id === id ? { ...e, seconds } : e)) })) }; }
  const id = event("Sorry");
  return { source, story: { ...story, scenes: story.scenes.map((s) => ({ ...s, events: s.events.map((e) => (e.id === id ? { ...e, emotion: "nervous" } : e)) })) } };
}
