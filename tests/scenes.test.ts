import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { xAt } from "../web/src/lib/project/events.ts";
import { lookOf } from "../web/src/lib/project/looks.ts";
import { migrateProject } from "../web/src/lib/project/schema.ts";
import { planToProject, ScenePlanSchema, TEMPLATES } from "../web/src/lib/project/scene.ts";
import { parseScript, scriptToProject } from "../web/src/lib/project/script.ts";
import { dress, guessSet, honour, imagine, noticed, PLACES, readScene, setAt, setOf, worldFor, WorldDraftSchema, WorldSchema } from "../web/src/lib/project/world.ts";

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

const DETAILED = "Midnight in an abandoned village kitchen. Rain leaks through the roof into a red bucket. A faded blue fridge hums beside an old wooden table with no chairs; cobwebs hang over the brass pots, a lantern swings, and a yellow sofa has lost its stuffing. The green walls are peeling.";
test("the more the writing says, the more of it is on stage", () => {
  const r = readScene(DETAILED);
  assert.deepEqual([r.sky, r.wear, r.wall], ["night", 0.95, "#4f8a55"]);
  assert.deepEqual(r.tints, { fridge: "#3a6ea5", sofa: "#d9a93a" }, "a colour belongs to the thing it is written before");
  assert.ok(!r.props.includes("chairs"), "no chairs means no chairs");
  for (const k of ["bucket", "cobwebs", "lantern", "puddles"] as const) assert.ok(r.small.includes(k), k);
  const set = guessSet(DETAILED)!, world = dress(set, DETAILED).world!;
  assert.equal(world.place, "kitchen", "the place it happens in beats the things it mentions");
  assert.ok(world.air.includes("rain") && world.props.includes("table"));
  const [a, b, c] = ["A kitchen.", "A kitchen at night with a blue fridge.", DETAILED].map((s) => noticed(s).length);
  assert.ok(a < b && b < c);
  assert.deepEqual(readScene("शाम को लाल पतंग और बारिश").air, ["rain"]);
});

test("what a person wrote about a place overrules what the model made of it", () => {
  const draft = WorldDraftSchema.parse({ place: "kitchen", props: ["stove"], sky: "day", air: ["snow", "lava"], small: ["books", 4], wear: 9, glow: "disco", tints: { stove: "#112233", sofa: "red;", dragon: "#111111" } });
  WorldSchema.parse(draft);
  assert.deepEqual([draft.air, draft.small, draft.glow, draft.tints], [["snow"], ["books"], "natural", { stove: "#112233" }]);
  assert.equal(WorldDraftSchema.parse({ place: "kitchen", backdrop: "houses" }).backdrop, worldFor("kitchen").backdrop, "a room stays indoors");
  assert.equal(WorldDraftSchema.parse({ place: "elsewhere", backdrop: "hills" }).backdrop, "hills");
  const w = honour(draft, DETAILED);
  WorldSchema.parse(w);
  assert.deepEqual([w.sky, w.tints.fridge, w.tints.stove, w.air.includes("rain")], ["night", "#3a6ea5", "#112233", true]);
  // Sets saved before they had weather and small things still open.
  const { air: _a, small: _s, wear: _w, glow: _g, tints: _t, ...old } = worldFor("forest");
  assert.deepEqual(WorldSchema.parse(old).air, []);
});

test("every moving shader shares its clock instead of getting a copy", () => {
  for (const f of ["props", "nature"]) {
    const source = readFileSync(new URL(`../web/src/lib/stage/${f}.tsx`, import.meta.url), "utf8");
    const all = source.match(/<shaderMaterial[^>]*?vertexShader/g) ?? [];
    assert.ok(all.length > 0 && all.every((m) => m.includes("ref={sharing(") && !m.includes("uniforms={")), f);
  }
});

test("templates are staged as stories: something to stand round, a turn, and people who move", () => {
  for (const { id, plan } of TEMPLATES) {
    const p = planToProject(ScenePlanSchema.parse(plan)), lines = p.clips.filter((c) => !c.loop);
    assert.ok(lines.length >= 9 && lines.some((c) => c.moveToX !== null) && lines.some((c) => c.emotion), id);
    assert.ok(p.environment !== "built" || p.world?.centre, `${id} has a centre`);
    for (const a of p.performers) for (const b of p.performers) if (a.id < b.id) assert.ok(Math.hypot((a.x - b.x) * 0.6, (a.z - b.z) * 0.37) > 0.6, `${id}: ${a.name} and ${b.name} overlap`);
  }
});

test("whoever walks stays where they walked to", () => {
  const p = planToProject(ScenePlanSchema.parse(TEMPLATES.find((t) => t.id === "jungle")!.plan)), who = p.performers.find((a) => a.name === "Khargosh")!;
  const walks = p.clips.filter((c) => c.performerId === who.id && c.moveToX !== null).sort((a, b) => a.start - b.start);
  assert.equal(xAt(p, who.id, 0), who.x);
  assert.equal(xAt(p, who.id, walks[1].start), walks[0].moveToX);
  assert.equal(xAt(p, who.id, 999), walks[1].moveToX);
});
