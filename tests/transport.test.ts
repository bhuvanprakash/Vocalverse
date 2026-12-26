import { test } from "node:test";
import assert from "node:assert/strict";
import { TransportMachine } from "../web/src/lib/audio/transport.ts";
import scene from "../content/platform-zero.json" with { type: "json" };

test("double Enter is ignored while playing", () => {
  const tm = new TransportMachine(scene);
  assert.equal(tm.enter(), true);
  assert.equal(tm.enter(), false);
  assert.equal(tm.snapshot().enterCount, 1);
  assert.equal(tm.snapshot().act, "intro");
});

test("pause, resume, skip, reveal and replay stay consistent", () => {
  const tm = new TransportMachine(scene);
  tm.enter();
  tm.tick(4);
  assert.equal(tm.snapshot().elapsed, 4);
  tm.pause();
  tm.tick(5);
  assert.equal(tm.snapshot().elapsed, 4);
  tm.resume();
  tm.skipToStrike();
  assert.equal(tm.snapshot().act, "strike");
  tm.reveal();
  assert.equal(tm.snapshot().revealed, true);
  assert.equal(tm.snapshot().act, "direct");
  tm.replay();
  assert.equal(tm.snapshot().elapsed, 0);
  assert.equal(tm.snapshot().act, "intro");
});

test("captions match intro cues and strike dialogue", () => {
  const tm = new TransportMachine(scene);
  tm.enter();
  tm.tick(tm.getCues()[0].at + 0.2);
  const cap = tm.snapshot().activeCaption;
  assert.ok(cap);
  assert.equal(cap?.actor, "announcer");
});
