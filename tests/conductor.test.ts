import { test } from "node:test";
import assert from "node:assert/strict";
import scene from "../content/platform-zero.json" with { type: "json" };
import takes from "../content/takes.json" with { type: "json" };
import { TransportMachine } from "../web/src/lib/audio/transport.ts";
import { crossed } from "../web/src/lib/audio/conductor.ts";

test("one-shots fire on the beat, not after a skip jump", () => {
  assert.equal(crossed(11.9, 12.05, 12), true);
  assert.equal(crossed(0, 15, 12), false);
  assert.equal(crossed(0, 0.02, 0), false);
});

test("before the reveal one voice is heard at a time, and the camera gets there first", () => {
  const tm = new TransportMachine(scene as never);
  const cues = tm.getCues();
  tm.fitDialogue(Object.fromEntries(cues.map((c, i) => [c.id, 1 + (i % 4) * 2])));
  tm.getCues().forEach((c, i, all) => { if (i) assert.ok(c.at >= all[i - 1].at + all[i - 1].duration, `${c.id} waits for ${all[i - 1].id}`); });
  assert.equal(tm.speaker(), null, "nobody before the show");
  tm.enter();
  assert.equal(tm.speaker(), null, "the whole station first");
  for (const c of tm.getCues()) {
    tm.tick(c.at - 0.3 - tm.snapshot().elapsed);
    assert.equal(tm.speaker(), c.actor, `looking at ${c.actor} just before ${c.id}`);
  }
  tm.tick(60);
  assert.equal(tm.speaker(), null, "everything again, waiting for the reveal");
});

test("every line of the show has a recording somebody approved, so it plays without live voices", () => {
  const kept = takes.approved.filter((t) => !["night", "story"].includes(t.kind));
  scene.strike.forEach((l, i) => assert.equal(kept.find((t) => t.id === `strike-${i}-${l.actor}`)?.text, l.speak ?? l.text));
  for (const l of scene.intro) assert.ok(kept.some((t) => t.actor === l.actor && ["foley", "speech"].includes(t.kind)), l.actor);
});
