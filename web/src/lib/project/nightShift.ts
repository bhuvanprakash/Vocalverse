import { applyActions } from "./actions.ts";
import { stationPerformer } from "./cast.ts";
import { guessSeconds } from "./guess.ts";
import { blankProject, newClip, type Performer, type Project } from "./schema.ts";
import type { ActorId, Genre } from "../types.ts";
import { addVariation, openVariation } from "./variations.ts";

const CAST: Partial<Record<ActorId, Partial<Performer> & { bible: Performer["bible"] }>> = {
  rain: { x: 0, z: -7, gain: 0.55, bible: { style: "A department of drops that cannot agree on timing.", relationships: "Everyone talks over them.", avoid: "" } },
  announcer: { x: 0.5, z: -5, effect: "radio", bible: { style: "Railway-official Hindi. Precise, never raises her voice.", relationships: "Covers for Raghu. Has reported Pintu eleven times.", avoid: "Never admits that anything is wrong." } },
  // His own voice is already worn out. "Tired" on top of it slowed him to a crawl, and listeners heard lag.
  train: { x: -5, z: -2.5, bible: { style: "Short, worn-out sentences.", relationships: "Trusts Meera. Thinks Pintu is after his job.", avoid: "Never sounds excited." } },
  pigeon: { x: 3, z: -1, emotion: "proud", bible: { style: "Talks like a film hero at the interval.", relationships: "Believes Raghu is his understudy.", avoid: "Never admits to being a pigeon." } },
  chai: { x: 5.5, z: -3, bible: { style: "Sells mid-sentence.", relationships: "Neutral. Everyone owes him money.", avoid: "" } },
};

/** The guided example: written, cast and wired up, but with no recordings, because none have been approved yet. */
export function nightShift(): Project {
  const performers = (Object.keys(CAST) as ActorId[]).map((id) => ({ ...stationPerformer(id), ...CAST[id] }));
  let at = 0;
  const say = (who: ActorId, text: string, pause: number, kind: "dialogue" | "foley" = "dialogue") => {
    const start = at + pause;
    const duration = guessSeconds(text);
    at = start + duration;
    return newClip(who, { text, kind, start, duration });
  };
  const clips = [
    say("announcer", "यात्रीगण कृपया ध्यान दें। रात की पाली शुरू होती है।", 1.5),
    say("train", "छुक छुक, छुक छुक, छुक...", 0.8, "foley"),
    say("train", "बस। आज से मैं छुक छुक नहीं करूँगा।", 0.9),
    say("announcer", "राघू जी, आप ट्रेन हैं।", 0.6),
    say("train", "मैं एक आवाज़ हूँ, मीरा। हम सब आवाज़ें हैं।", 0.9),
    say("pigeon", "तो आज रात ट्रेन मैं बनूँगा!", 0.5),
    say("pigeon", "गुटर... छुक! गुटर... छुक!", 0.4, "foley"),
    say("chai", "चाय! गरम चाय! हड़ताल स्पेशल!", 0.5),
    say("announcer", "असुविधा के लिए खेद है।", 1.1),
  ];
  const rain = newClip("rain", { text: "टिप टिप, टप टप, टिप टिप।", kind: "foley", loop: true, start: 0, duration: at + 1.5, gain: 0.7, fadeIn: 1.2, fadeOut: 1.5 });
  const base: Project = {
    ...blankProject("Platform Zero: The Night Shift"), environment: "station", brief: "Midnight. The train goes on strike, and a pigeon sees his chance.", genre: "default" as Genre, lighting: "amber-noir",
    performers, clips: [rain, ...clips],
    events: [{ id: "event_strike", name: "Raghu stops working", enabled: true, delay: 0, trigger: { on: "clip_end", clipId: clips[1].id }, actions: [{ do: "volume", performerId: "rain", value: 0.35, over: 1.5 }] }],
    markers: [{ id: "mark_strike", at: Math.round(clips[2].start * 10) / 10, label: "The strike" }],
  };
  // The second version, ready to compare: everyone terrified except the pigeon.
  const second = addVariation(base, { name: "Terrified", description: "Everyone is terrified except the pigeon. He thinks this is his big break." });
  const scared = applyActions(second, {
    baseRevision: second.revision,
    actions: [
      { type: "set_emotion", target: "all", emotion: "scared" }, { type: "set_emotion", target: "pigeon", emotion: "proud" }, { type: "change_lighting", lighting: "midnight-horror" },
      { type: "set_position", target: "pigeon", x: 0, z: 0 }, { type: "set_volume", target: "pigeon", value: 1 },
    ],
  });
  return { ...openVariation(scared, scared.variations[0].id), revision: 0 };
}
