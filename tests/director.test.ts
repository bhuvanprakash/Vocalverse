import { test } from "node:test";
import assert from "node:assert/strict";
import { applyDirectorPatch, matchLocalCommand, repairModelPatch, validateDirectorPatch } from "../web/src/lib/director/plan.ts";
import { HistoryStack } from "../web/src/lib/director/history.ts";
import scene from "../content/platform-zero.json" with { type: "json" };

const baseActors = scene.actors.map((a) => ({
  ...a,
  rate: 1,
  density: 1,
  role: "default",
  processed: false,
  source: "rehearsal" as const,
}));

test("horror with cheerful train preserves exception last", () => {
  const patch = matchLocalCommand("Make it horror but keep the train cheerful", 2);
  assert.equal(patch.genre, "horror");
  const next = applyDirectorPatch(baseActors, patch);
  const train = next.find((a) => a.id === "train");
  const rain = next.find((a) => a.id === "rain");
  assert.equal(train?.role, "cheerful");
  assert.equal(train?.rate, 1.08);
  assert.equal(train?.processed, false);
  assert.equal(rain?.role, "ominous");
  assert.equal(rain?.processed, true);
});

test("validator rejects extra keys, stale revisions, unknown actors and out-of-range gains", () => {
  assert.equal(validateDirectorPatch({ revision: 1, genre: "horror", changes: [], evil: true }, 1).ok, false);
  assert.equal(validateDirectorPatch({ revision: 1, genre: "horror", changes: [] }, 2).ok, false);
  assert.equal(validateDirectorPatch({ revision: 2, genre: "horror", changes: [{ id: "dragon" }] }, 1).ok, false);
  assert.equal(validateDirectorPatch({ revision: 2, genre: "horror", changes: [{ id: "train", gain: 99 }] }, 1).ok, false);
});

test("a model's small slip is repaired instead of losing the whole direction", () => {
  const fixed = validateDirectorPatch(repairModelPatch({ genre: "horror", mood: "x", changes: [{ id: "chai", gain: 1.15, pan: null, mute: "false", role: "loud" }, { id: "train", role: "cheerful", rate: "9" }, { id: "dragon", gain: 1 }] }, 3, "default"), 3);
  assert.ok(fixed.ok);
  assert.equal(fixed.patch.genre, "horror");
  assert.deepEqual(fixed.patch.changes, [{ id: "chai", gain: 1 }, { id: "train", role: "cheerful", rate: 2 }]);
  for (const junk of [null, "no", {}, { genre: "default", changes: [{ id: "dragon", gain: 1 }] }]) assert.equal(repairModelPatch(junk, 3, "default"), null);
});

test("studio brief maps rainfall, distant train and drama without inventing a child actor", () => {
  const patch = matchLocalCommand(
    "A railway station in India, 1998. Heavy rainfall. A little girl is waiting for her father. A train approaches from the distance. Make it emotionally intense.",
    1
  );
  assert.equal(patch.genre, "drama");
  const rain = patch.changes.find((c) => c.id === "rain");
  const train = patch.changes.find((c) => c.id === "train");
  assert.ok(rain && (rain.density ?? 0) > 1);
  assert.equal(train?.role, "distant");
  assert.equal(patch.changes.some((c) => String(c.id) === "girl"), false);
});

test("production redirect keeps genre, heavies rain, mutes crowd, panics announcer", () => {
  const patch = matchLocalCommand(
    "Make the rain heavier, remove the crowd, and make the announcer sound frightened.",
    4,
    "drama"
  );
  assert.equal(patch.genre, "drama");
  const next = applyDirectorPatch(baseActors, patch);
  assert.ok((next.find((a) => a.id === "rain")?.density ?? 0) > 1.2);
  assert.equal(next.find((a) => a.id === "chai")?.mute, true);
  assert.equal(next.find((a) => a.id === "steps")?.mute, true);
  assert.equal(next.find((a) => a.id === "announcer")?.role, "panicked");
});

test("history stack undoes snapshots cleanly", () => {
  const h = new HistoryStack<string>(2);
  h.push("a");
  h.push("b");
  h.push("c");
  assert.equal(h.size, 2);
  assert.equal(h.pop(), "c");
  assert.equal(h.pop(), "b");
  assert.equal(h.canUndo, false);
});
