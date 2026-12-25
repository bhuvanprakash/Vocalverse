import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeShare, encodeShare } from "../web/src/lib/director/share.ts";

test("share tokens round-trip a studio mix", () => {
  const payload = {
    b: "Heavy rainfall. Distant train.",
    g: "drama" as const,
    l: "velvet-drama" as const,
    a: [{ id: "rain" as const, role: "melancholy", gain: 0.8, pan: 0, rate: 1, density: 1.5, mute: false, solo: false, processed: true }],
  };
  const again = decodeShare(encodeShare(payload));
  assert.deepEqual(again, payload);
});

test("garbage share tokens fail closed", () => {
  assert.equal(decodeShare("not-a-world"), null);
});
