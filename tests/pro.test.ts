import { expect, test } from "bun:test";
import { applyActions } from "../web/src/lib/project/actions";
import { readCommand } from "../web/src/lib/project/parser";
import { creditsOf } from "../web/src/lib/project/reel";
import { newClip, ProjectSchema, blankProject, type Project } from "../web/src/lib/project/schema";
import { rippleDelete } from "../web/src/lib/project/timeline";

const base = blankProject("Test");
const line = (id: string, start: number, duration: number, extra = {}) => ({ ...newClip("a", { text: "hello", start }), id, duration, ...extra });
const scene = (...clips: ReturnType<typeof line>[]): Project => ({ ...base, clips });
const starts = (p: Project) => Object.fromEntries(p.clips.map((c) => [c.id, c.start]));

test("deleting with the gap closed pulls the rest back and shortens the bed", () => {
  const p = scene(line("one", 0, 2), line("two", 3, 2), line("three", 6, 2), line("bed", 0, 8, { loop: true, kind: "foley" }));
  const q = rippleDelete(p, ["two"]);
  expect(starts(q)).toEqual({ one: 0, three: 4, bed: 0 });
  expect(q.clips.find((c) => c.id === "bed")!.duration).toBe(6);
});

test("closing a gap never runs over somebody still speaking in it", () => {
  const q = rippleDelete(scene(line("two", 3, 4), line("long", 2, 4), line("three", 8, 1)), ["two"]);
  expect(starts(q)).toEqual({ long: 2, three: 7 });
  expect(starts(rippleDelete(scene(line("two", 3, 1), line("long", 2, 4), line("three", 8, 1)), ["two"]))).toEqual({ long: 2, three: 8 });
});

test("a place can be asked for in words, and a character's own voice is left alone", () => {
  const room = (text: string) => { const { direction } = readCommand(text, base); return direction ? applyActions(base, direction).sound.room : null; };
  expect(room("make it sound like a cave")).toBe("cave");
  expect(room("make the scene sound like we are in a temple")).toBe("temple");
  expect(room("make it sound like a cave troll")).not.toBe("cave");
});

test("projects from before keep opening, with the sound they had", () => {
  const { sound: _sound, ...old } = base;
  expect(ProjectSchema.parse(old).sound).toEqual({ room: "none", amount: 0.35, duck: 0.62, finish: "natural" });
});

test("credits name only voices that are really in the scene", () => {
  expect(creditsOf(scene(line("one", 0, 2)))).toEqual([]);
  const asset = (id: string, source: string, speaker: string | null) => ({ id, source, speaker }) as unknown as Project["assets"][string];
  const p = { ...scene(line("one", 0, 2, { assetId: "x" }), line("two", 3, 2, { assetId: "y" })), performers: [{ id: "a", name: "Meera", object: "announcer" }] as unknown as Project["performers"], assets: { x: asset("x", "bulbul", "shreya_hi_news"), y: asset("y", "import", null) } };
  expect(creditsOf(p)).toEqual([{ name: "Meera", as: "announcer", voice: "Shreya, own recording" }]);
});

test("polish evens out voices, fills in only what was not chosen, and settles after one press", async () => {
  const { polish } = await import("../web/src/lib/project/polish");
  const p: Project = { ...scene(line("one", 0, 2), line("quiet", 3, 2), line("far", 6, 2), line("mine", 9, 2, { locked: true }), line("hush", 12, 2, { emotion: "whispering" })), environment: "station", picture: { ...base.picture, look: "old" } };
  const levels = new Map([["one", -20], ["quiet", -24], ["far", -40], ["mine", -14], ["hush", -35]]);
  const { project: q, did } = polish(p, levels);
  const gain = Object.fromEntries(q.clips.map((c) => [c.id, c.gain]));
  // -20 is the middle one of -40, -24, -20, -14.
  expect(gain).toEqual({ one: 1, quiet: 1.58, far: 2, mine: 1, hush: 1 });
  expect([q.sound.room, q.sound.finish, q.picture.look]).toEqual(["station", "clear", "old"]);
  expect(q.clips.map((c) => [c.text, c.start])).toEqual(p.clips.map((c) => [c.text, c.start]));
  expect(did).toHaveLength(4);
  expect(polish(q, levels).did).toEqual([]);
});
