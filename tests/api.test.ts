import { test } from "node:test";
import assert from "node:assert/strict";
import { validateDirectorPatch, matchLocalCommand } from "../web/src/lib/director/plan.ts";

test("offline matcher handles unsupported free text honestly", () => {
  const patch = matchLocalCommand("do something totally random purple banana", 5);
  assert.equal(patch.genre, "default");
  assert.equal(patch.changes.length, 0);
  assert.ok(patch.unsupportedNote && patch.unsupportedNote.length > 0);
  const check = validateDirectorPatch(patch, 5);
  assert.equal(check.ok, true);
});

test("pigeon promotion and thunder stage fright rules work offline", () => {
  const p = matchLocalCommand("promote the pigeon to lead and give thunder stage fright", 3);
  assert.equal(p.changes.find((c) => c.id === "pigeon")?.role, "leading actor");
  assert.equal(p.changes.find((c) => c.id === "thunder")?.role, "stage fright");
});
