import { expect, test } from "bun:test";
import { applyActions } from "../web/src/lib/project/actions";
import { duplicateClips } from "../web/src/lib/project/edit";
import { filmOf, FILMS } from "../web/src/lib/project/film";
import { nightShift } from "../web/src/lib/project/nightShift";
import { readCommand } from "../web/src/lib/project/parser";
import { closeGaps, review } from "../web/src/lib/project/review";
import { migrateProject, projectEnd, type Project } from "../web/src/lib/project/schema";
import { planShots, shotLines } from "../web/src/lib/project/shots";

const p = nightShift();
const say = (words: string, q: Project = p) => { const r = readCommand(words, q); expect(r.missed, words).toEqual([]); return applyActions(q, r.direction!); };

test("projects saved before cameras and film looks open with the plain ones", () => {
  const old = JSON.parse(JSON.stringify(p));
  delete old.picture;
  for (const c of old.clips) delete c.shot;
  for (const v of old.variations) { delete v.scene.picture; for (const c of v.scene.clips) delete c.shot; }
  const q = migrateProject(old);
  expect(q.picture).toEqual({ look: "natural", strength: 1, bars: false, cuts: false });
  expect(q.clips.every((c) => c.shot === "auto")).toBe(true);
});

test("a planned camera opens wide, never repeats a shot, and leaves the sound alone", () => {
  const q = planShots(p), shots = shotLines(q).map((c) => c.shot);
  expect(shots[0]).toBe("wide");
  shots.forEach((s, i) => i && expect(s).not.toBe(shots[i - 1]));
  expect(new Set(shots).size).toBeGreaterThan(2);
  expect(q.clips.filter((c) => c.loop).every((c) => c.shot === "auto")).toBe(true);
  expect(q.clips.map((c) => ({ ...c, shot: "auto" }))).toEqual(p.clips.map((c) => ({ ...c, shot: "auto" })));
  expect(planShots(q).clips).toEqual(q.clips);
});

test("camera and film words are understood without a model", () => {
  const raghu = p.performers.find((a) => a.name === "Raghu")!.id;
  const near = say("close-up on Raghu");
  expect(shotLines(near).every((c) => (c.shot === "close") === (c.performerId === raghu))).toBe(true);
  expect(shotLines(say("low angle on the last line")).pop()!.shot).toBe("low");
  expect(say("make it black and white").picture.look).toBe("noir");
  expect(say("give it an old film look").picture.look).toBe("old");
  expect(shotLines(say("direct the camera"))[0].shot).toBe("wide");
  // The genre of the same name still works, and words inside a line are not orders.
  expect(say("make it noir").genre).toBe("detective");
  expect(readCommand('replace the last line with "close-up"', p).direction?.actions[0].type).toBe("say_instead");
});

test("the strength of a look runs from the plain picture to the whole look", () => {
  const at = (strength: number) => filmOf({ look: "noir", strength, bars: false, cuts: false }).sat;
  expect([at(0), at(0.5), at(1)]).toEqual([1, 0.5, 0]);
  expect(FILMS.natural.gain).toEqual([1, 1, 1]);
});

test("the scene check finds real problems, and each fix removes its own", () => {
  const [a, b, c] = shotLines(p).filter((k) => k.kind === "dialogue");
  const q: Project = { ...p, performers: p.performers.map((k, i) => ({ ...k, solo: i === 0 })), clips: p.clips.map((k) => (k.id === b.id ? { ...k, start: a.start + a.duration - 1 } : k.start >= c.start && !k.loop ? { ...k, start: k.start + 20 } : k)) };
  const found = review(q), ids = found.map((f) => f.id);
  for (const id of ["solo", "over", "gap"]) expect(ids).toContain(id);
  for (const id of ["solo", "over", "gap"]) expect(review(found.find((f) => f.id === id)!.fix!.run(q)).map((f) => f.id)).not.toContain(id);
  const shut = closeGaps(q);
  expect(projectEnd(shut)).toBeLessThan(projectEnd(q) - 15);
  expect(shotLines(shut).map((k) => k.id)).toEqual(shotLines(q).map((k) => k.id));
});

test("copying a group keeps its timing", () => {
  const two = shotLines(p).slice(1, 3), q = duplicateClips(p, two.map((c) => c.id)), made = q.clips.slice(p.clips.length);
  expect(made).toHaveLength(2);
  expect(made[1].start - made[0].start).toBeCloseTo(two[1].start - two[0].start);
  expect(made[0].start).toBeGreaterThanOrEqual(two[1].start + two[1].duration - 1e-9);
});

test("a direction only asks for voices it made necessary", async () => {
  const { changedVoices, needVoice } = await import("../web/src/lib/project/store");
  expect(needVoice(p).length).toBeGreaterThan(0);
  expect(changedVoices(p, say("make it black and white"))).toEqual([]);
  const raghu = p.performers.find((a) => a.name === "Raghu")!.id;
  const scared = changedVoices(p, say("make Raghu scared"));
  expect(scared.length).toBeGreaterThan(0);
  expect(p.clips.filter((c) => scared.includes(c.id)).every((c) => c.performerId === raghu)).toBe(true);
});
