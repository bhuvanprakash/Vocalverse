import type { FilmLook, Project, Room } from "./schema.ts";
import { planShots, shotLines } from "./shots.ts";

const ROOM_OF: Record<string, Room> = {
  station: "station", theatre: "theatre", cinema: "theatre", concert: "theatre", temple: "temple", palace: "temple", cave: "cave",
  museum: "station", airport: "station", factory: "station", stadium: "station", "haunted house": "station",
  home: "room", kitchen: "room", bedroom: "room", courtroom: "room", classroom: "room", office: "room", hospital: "room", shop: "room", bathroom: "room", restaurant: "room", gym: "room", lab: "room", "post office": "room", "police station": "room",
};
const LOOK_OF: Record<Project["genre"], FilmLook> = { default: "golden", drama: "golden", comedy: "colour", chaos: "colour", horror: "moonlight", scifi: "moonlight", detective: "noir" };
/** Furthest a line is turned up or down, in dB. More than this is a bad recording, not a quiet one. */
const REACH = 6;

/**
 * The finishing work: voices at one level, a room that fits the set, a clear mix, a look and a camera.
 * Fills in only what was never chosen, and never touches words, timing or a line that is locked.
 * `levels` is the loudness of each line's own recording in LUFS, before any gain.
 */
export function polish(p: Project, levels: ReadonlyMap<string, number>): { project: Project; did: string[] } {
  const did: string[] = [];
  let next = p;

  const fixed = new Set(p.performers.filter((a) => a.locks.includes("processing")).map((a) => a.id));
  const mood = (c: Project["clips"][number]) => c.emotion ?? p.performers.find((a) => a.id === c.performerId)?.emotion;
  // A whisper is meant to be quiet.
  const spoken = p.clips.filter((c) => c.kind === "dialogue" && Number.isFinite(levels.get(c.id) ?? NaN) && mood(c) !== "whispering");
  if (spoken.length > 1) {
    const sorted = spoken.map((c) => levels.get(c.id)!).sort((a, b) => a - b), middle = sorted[Math.floor(sorted.length / 2)];
    const gain = new Map<string, number>();
    for (const c of spoken) {
      if (c.locked || fixed.has(c.performerId)) continue;
      const want = 10 ** (Math.max(-REACH, Math.min(REACH, middle - levels.get(c.id)!)) / 20);
      // Under a decibel nobody hears it.
      if (Math.abs(20 * Math.log10(want / Math.max(c.gain, 0.001))) >= 1) gain.set(c.id, Math.round(want * 100) / 100);
    }
    if (gain.size) {
      next = { ...next, clips: next.clips.map((c) => (gain.has(c.id) ? { ...c, gain: gain.get(c.id)! } : c)) };
      did.push(gain.size === 1 ? "evened out one line" : `evened out ${gain.size} lines`);
    }
  }

  const room = ROOM_OF[p.environment === "built" ? p.world?.place ?? "" : p.environment];
  if (p.sound.room === "none" && room) {
    next = { ...next, sound: { ...next.sound, room, amount: 0.25 } };
    did.push("added the echo of the place");
  }
  if (p.sound.finish === "natural") {
    next = { ...next, sound: { ...next.sound, finish: "clear" } };
    did.push("made speech clearer");
  }
  const look = LOOK_OF[p.genre];
  if (p.picture.look === "natural") {
    next = { ...next, picture: { ...next.picture, look, strength: 0.6 } };
    did.push("graded the picture");
  }
  if (shotLines(p).length && shotLines(p).every((c) => c.shot === "auto")) {
    next = planShots(next);
    did.push("planned the camera");
  }
  return { project: next, did };
}
