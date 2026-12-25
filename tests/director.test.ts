import { test } from "node:test";
import assert from "node:assert/strict";
import { applyDirectorPatch, matchLocalCommand, validateDirectorPatch } from "../web/src/lib/director/plan.ts";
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
