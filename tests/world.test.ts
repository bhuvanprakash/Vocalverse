import assert from "node:assert/strict";
import { test } from "node:test";
import { applyActions } from "../web/src/lib/project/actions.ts";
import { speakerAt } from "../web/src/lib/project/events.ts";
import { readCommand } from "../web/src/lib/project/parser.ts";
import { planToProject, ScenePlanSchema, settle, TEMPLATES } from "../web/src/lib/project/scene.ts";
import { migrateProject } from "../web/src/lib/project/schema.ts";
import { parseScript, scriptToProject } from "../web/src/lib/project/script.ts";
import { guessSet, PLACES, WorldSchema, worldFor } from "../web/src/lib/project/world.ts";

const plan = (over: object) => ScenePlanSchema.parse({ ...TEMPLATES[0].plan, ...over });

test("a story gets a set of its own, and only a station story gets the station", () => {
  for (const [brief, place] of [
    ["A pressure cooker's farewell speech on a tiny stage, with a jealous tawa", "kitchen"], ["The gavel falls asleep during a murder trial, the judge panics", "courtroom"],
    ["एक जंगल में शेर को नींद नहीं आती, बंदर हँसते हैं", "forest"], ["Two fishermen and a boat argue with the sea", "beach"], ["A rocket is afraid of leaving its planet", "space"], ["Raja aur rani ka mahal", "palace"],
  ] as const) {
    const set = settle(plan({ environment: "station" }), brief);
    assert.deepEqual([set.environment, set.world?.place], ["built", place], brief);
  }
  assert.equal(settle(plan({ environment: "station" }), "Midnight at a railway station, the last train sulks").environment, "station");
  assert.equal(guessSet("nothing to go on"), null);
});

test("whatever the model says about a set, a whole and valid one comes out", () => {
  const w = plan({ environment: "built", world: { name: "रसोई".repeat(30), place: "kitchen", backdrop: "a volcano", floor: 7, wall: "red; }", props: ["stove", "dragon", { a: 1 }, "pots", "pots", "pots"] } }).world!;
  WorldSchema.parse(w);
  assert.deepEqual([w.backdrop, w.floor, w.wall, w.props], ["room", "tile", worldFor("kitchen").wall, ["stove", "pots", "pots"]]);
  assert.equal(plan({ environment: "built", world: "none" }).world, null);
  for (const p of PLACES) WorldSchema.parse(worldFor(p));
  const p = planToProject(plan({ environment: "built", world: { place: "temple" } }));
  assert.equal(migrateProject(JSON.parse(JSON.stringify(p))).world?.place, "temple");
  // Projects saved before sets could be built still open.
  const { world: _, ...old } = planToProject(TEMPLATES[0].plan);
  assert.deepEqual([migrateProject(old).environment, migrateProject(old).world], ["station", null]);
});

test("scripts and typed directions pick a set without a model", () => {
  const s = parseScript("SCENE: Hospital ward, night\n\nDOCTOR: Who unplugged the patient?\nMACHINE: I resigned.");
  assert.equal(scriptToProject(s).world?.place, "hospital");
  const p = planToProject(TEMPLATES[0].plan);
  const said = readCommand("set the scene in a haunted palace", p);
  assert.deepEqual(said.direction?.actions, [{ type: "build_world", place: "palace" }]);
  assert.equal(applyActions(p, { baseRevision: p.revision, actions: said.direction!.actions }).world?.place, "palace");
  assert.deepEqual(readCommand("change the set to a railway station", p).direction?.actions, [{ type: "change_environment", environment: "station" }]);
});

test("the speaker is the latest audible voiced line, never a background loop", () => {
  const p = planToProject(TEMPLATES[0].plan);
  assert.equal(speakerAt(p, p.clips[1].start + 0.1), null, "nothing is recorded yet");
  p.clips = p.clips.map((c) => ({ ...c, assetId: "a" }));
  const [bed, first, second] = p.clips;
  assert.ok(bed.loop);
  assert.equal(speakerAt(p, 0.05), null);
  assert.equal(speakerAt(p, first.start + 0.1), first.performerId);
  assert.equal(speakerAt(p, first.start + first.duration + 0.2), first.performerId, "held through a short pause");
  assert.equal(speakerAt(p, second.start + 0.1), second.performerId);
  p.performers = p.performers.map((a) => (a.id === second.performerId ? { ...a, mute: true } : a));
  assert.notEqual(speakerAt(p, second.start + second.duration - 0.05), second.performerId);
});
