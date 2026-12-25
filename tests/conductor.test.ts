import { test } from "node:test";
import assert from "node:assert/strict";
import { crossed, shouldHoldLoop } from "../web/src/lib/audio/conductor.ts";

test("one-shots fire on the beat, not after a skip jump", () => {
  assert.equal(crossed(11.9, 12.05, 12), true);
  assert.equal(crossed(0, 15, 12), false);
  assert.equal(crossed(0, 0.02, 0), false);
});

test("beds loop only during intro", () => {
  assert.equal(shouldHoldLoop(0.1, 0), true);
  assert.equal(shouldHoldLoop(1.2, 1), true);
  assert.equal(shouldHoldLoop(15, 0), false);
  assert.equal(shouldHoldLoop(0.5, 1), false);
});
