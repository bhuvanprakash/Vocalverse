import { test } from "node:test";
import assert from "node:assert/strict";
import { lookOf } from "../web/src/lib/project/looks.ts";
import { migrateProject } from "../web/src/lib/project/schema.ts";
import { planToProject, TEMPLATES } from "../web/src/lib/project/scene.ts";
import { parseScript, scriptToProject } from "../web/src/lib/project/script.ts";
import { dress, guessSet, imagine, PLACES, setAt, setOf, WorldSchema } from "../web/src/lib/project/world.ts";

test("every place makes a whole set, and no two places are the same set", () => {
  const seen = new Set<string>();
  for (const k of PLACES) {
    const { world } = setOf(k);
    WorldSchema.parse(world);
    seen.add(JSON.stringify([world!.backdrop, world!.floor, world!.wall, world!.props]));
  }
  assert.equal(seen.size, PLACES.length);
});

test("a story brings its own things, hour and paint, and always the same ones", () => {
  const story = "Midnight. The pressure cooker shouts at the fridge about a treasure.";
  const a = dress(setOf("kitchen"), story).world!;
  assert.deepEqual(a.props.slice(0, 3), ["fridge", "stove", "chest"]);
  assert.equal(a.sky, "night");
  assert.deepEqual(dress(setOf("kitchen"), story).world, a);
  assert.notDeepEqual(dress(setOf("kitchen"), "Two spoons argue about soup.").world, a);
  assert.match(imagine("nobody knows where this is").world!.wall, /^#[0-9a-f]{6}$/);
});

test("places are read from the words of the story", () => {
  for (const [text, place] of [["A pressure cooker retires", "kitchen"], ["a haunted post office", "post office"], ["Pirates on a ship", "ship"], ["cricket umpire loses the match", "stadium"], ["भूत की आत्मा", "haunted house"], ["a haunted palace", "palace"]])
    assert.equal(guessSet(text)?.world?.place, place, text);
});

test("objects, animals and people get a costume that says what they are", () => {
  assert.equal(lookOf({ name: "Seeti Devi", object: "pressure cooker" }), "cooker");
  assert.equal(lookOf({ name: "PRESSURE COOKER", object: "" }), "cooker");
  assert.equal(lookOf({ name: "कुकर", object: "" }), "cooker");
  assert.equal(lookOf({ name: "Sheru", object: "tiger" }), "tiger");
  assert.equal(lookOf({ name: "Ravi", object: "" }), null);
  for (const t of TEMPLATES.slice(3)) for (const p of t.plan.performers) assert.ok(lookOf({ name: p.name, object: p.object }) || p.body, `${t.id}: ${p.name}`);
});

test("a script that changes scene changes the set on that line", () => {
  const p = scriptToProject(parseScript("INT. KITCHEN - DAY\n\nCOOKER: I am leaving.\nTAWA: Good.\n\nEXT. BEACH - SUNSET\n\nCOOKER: This is not a kitchen.\nCOCONUT: Climb my palm tree."));
  assert.ok(!p.world?.props.includes("palm"), "the beach's coconut stays out of the kitchen");
  assert.ok(p.setChanges[0].world?.props.includes("palm"));
  assert.ok(!p.setChanges[0].world?.props.includes("stove"));
  assert.equal(p.world?.place, "kitchen");
  assert.equal(p.setChanges.length, 1);
  const [, , third] = [...p.clips].sort((a, b) => a.start - b.start);
  assert.equal(p.setChanges[0].clipId, third.id);
  assert.equal(setAt(p, 0).world?.place, "kitchen");
  assert.equal(setAt(p, third.start).world?.place, "beach");
  assert.equal(setAt(p, third.start).world?.sky, "sunset");
  assert.equal(setAt({ ...p, clips: p.clips.filter((c) => c.id !== third.id) }, 99).world?.place, "kitchen", "a deleted line takes its move with it");
});

test("old projects left at the station move to where their story is", () => {
  const { world: _w, setChanges: _s, ...old } = planToProject(TEMPLATES[0].plan);
  const cooker = { ...old, name: "The cooker", brief: "", performers: old.performers.map((a) => ({ ...a, name: "Cooker", object: "pressure cooker" })), clips: old.clips.map((c) => ({ ...c, text: "The dal is ready." })) };
  assert.equal(migrateProject(cooker).world?.place, "kitchen");
  assert.equal(migrateProject(old).environment, "station", "a real station story stays");
});
