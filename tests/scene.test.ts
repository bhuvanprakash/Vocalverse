import assert from "node:assert/strict";
import { test } from "node:test";
import { applyScene, checkScene, EMPTY_SCENE, fixTypo, readSceneCommand, repairScene, SceneSchema, tellScene, type SceneState } from "../web/src/lib/director/scene.ts";
import { repairModelPatch, validateDirectorPatch } from "../web/src/lib/director/plan.ts";
import { decodeShare, encodeShare } from "../web/src/lib/director/share.ts";

const say = (text: string, s: SceneState = EMPTY_SCENE) => { const r = readSceneCommand(text, s); return { ...r, scene: applyScene(s, r.ops) }; };
const first = (text: string) => say(text).scene.guests[0];

test("the command that started this works, slips of the finger and all", () => {
  for (const text of ["add bbutterfly ", "add butterfly", "ADD A BUTERFLY", "please add a butterlfy", "तितली जोड़ो", "ek titli lao"]) assert.equal(first(text)?.kind, "butterfly", text);
  assert.equal(fixTypo("rain"), "rain");
  assert.equal(fixTypo("horse"), "horse");
});

test("how many, what colour, how big and where are all heard", () => {
  assert.equal(first("add 10 butterflies").count, 10);
  assert.equal(first("add 900 butterflies").count, 12);
  const g = first("add a big purple elephant on the left");
  assert.deepEqual([g.kind, g.color, g.size, g.spot, g.motion], ["elephant", "#8250c4", 1.4, "left", "walk"]);
  assert.equal(first("put a tiger on the train").spot, "roof");
  assert.equal(first("add a flying elephant").motion, "fly");
  assert.equal(first("add a dragon").plan?.type, "creature");
  const car = first("add a blue car").plan;
  assert.ok(car?.type === "vehicle" && car.main === "#2f6fc4");
  assert.deepEqual(say("add a cat, a dog and a rabbit").scene.guests.map((x) => x.kind), ["cat", "dog", "rabbit"]);
});

test("weather, sky, place and paint", () => {
  assert.deepEqual(say("make it snow").scene.weather, ["snow"]);
  assert.deepEqual(say("stop the snow", say("let it snow").scene).scene.weather, []);
  assert.equal(say("make it morning").scene.sky, "dawn");
  assert.equal(say("take us to the beach").scene.place, "beach");
  assert.equal(say("take us to the moon").scene.place, "moon");
  assert.equal(say("take us underwater").scene.place, "underwater");
  assert.equal(say("turn the station into a jungle").scene.place, "forest");
  assert.equal(say("paint the train blue").scene.paint, "#2f6fc4");
  assert.deepEqual(say("back to the station", say("take us to the moon").scene).scene, EMPTY_SCENE);
});

test("what is on stage can be changed and sent away", () => {
  let s = say("add a tiger and a balloon").scene;
  s = say("make it bigger", s).scene;
  assert.equal(s.guests[1].size, 1.4);
  s = say("make the tiger blue", s).scene;
  assert.equal(s.guests[0].color, "#2f6fc4");
  s = say("remove the tiger", s).scene;
  assert.deepEqual(s.guests.map((g) => g.kind), ["balloon"]);
  assert.equal(say("remove the tiger", s).note, "There is no tiger on stage.");
  assert.equal(say("remove everything", s).scene.guests.length, 0);
});

test("directions for the performers are left for the rest of the director", () => {
  for (const text of ["make the train louder", "make it horror but keep the train cheerful", "mute the bell", "make the pigeon a movie hero", "where is my mother", "hello"]) {
    const r = say(text);
    assert.equal(r.ops.length, 0, text);
    assert.ok(r.rest.length > 0, text);
  }
  const both = say("add a tiger and make the train sad");
  assert.equal(both.scene.guests.length, 1);
  assert.equal(both.rest, "make the train sad");
});

test("the stage never holds more than it can draw", () => {
  let s = EMPTY_SCENE;
  for (let i = 0; i < 12; i += 1) s = say("add 12 butterflies", s).scene;
  assert.ok(s.guests.length <= 8 && s.guests.reduce((n, g) => n + g.count, 0) <= 24);
  assert.equal(s.guests.at(-1)!.count, 12);
  assert.equal(new Set(s.guests.map((g) => g.id)).size, s.guests.length);
  assert.ok(SceneSchema.safeParse(s).success);
});

test("only a safe description is taken from a model, never anything else", () => {
  const add = (over: object) => repairScene([{ op: "add", thing: "samosa", says: "नमस्ते", en: "Hi", plan: { type: "cutout", emoji: "🥟" }, ...over }]);
  const [ok] = add({});
  assert.ok(ok.op === "add" && ok.guest.plan?.type === "cutout");
  assert.deepEqual(add({ plan: { type: "cutout", emoji: "<img src=x>" } }), []);
  assert.deepEqual(add({ plan: { type: "script", code: "alert(1)" } }), []);
  const [odd] = add({ thing: "kangaroo", count: 999, size: "huge", plan: { type: "creature", legs: 77, main: "javascript:", wings: "laser" } });
  assert.ok(odd.op === "add" && odd.guest.count === 12 && odd.guest.size === 1 && odd.guest.plan?.type === "creature" && odd.guest.plan.wings === "none");
  assert.deepEqual(repairScene([{ op: "eval", code: "1" }, { op: "place", name: "narnia" }, null, { op: "sky", name: "day" }]), [{ op: "sky", name: "day" }]);
  assert.equal(checkScene([{ op: "add", guest: { name: "x" } }]), null);

  const patch = validateDirectorPatch(repairModelPatch({ genre: "default", summary: "ok", changes: [], scene: [{ op: "add", thing: "samosa", says: "a", en: "b", plan: { type: "cutout", emoji: "🥟" } }] }, 2, "default"), 2);
  assert.ok(patch.ok && patch.patch.scene?.length === 1);
  // The browser checks the same answer again when it arrives.
  assert.ok(validateDirectorPatch(JSON.parse(JSON.stringify(patch.ok && patch.patch)), 2).ok);
});

test("a link carries the scene, and a tampered one is dropped", () => {
  const s = say("take us to the moon and add a dragon").scene, base = { b: "", g: "default" as const, l: "warm-platform" as const, a: [] };
  assert.deepEqual(decodeShare(encodeShare({ ...base, s }))?.s, s);
  assert.equal(decodeShare(encodeShare({ ...base, s: { ...s, place: "<script>" } as never }))?.s, undefined);
  assert.match(tellScene(EMPTY_SCENE, s), /dragon.*moon/);
});
