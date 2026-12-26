import assert from "node:assert/strict";
import { test } from "node:test";
import { applyActions } from "../web/src/lib/project/actions.ts";
import { laneOf, valueAt } from "../web/src/lib/project/automation.ts";
import { playable, resolveEvents } from "../web/src/lib/project/events.ts";
import { nightShift } from "../web/src/lib/project/nightShift.ts";
import { readCommand } from "../web/src/lib/project/parser.ts";

const p = nightShift();
const read = (c: string) => readCommand(c, p);
const lines = (id: string) => p.clips.filter((c) => c.performerId === id && !c.loop).sort((a, b) => a.start - b.start);

test("a manner of speaking is never read out as the line", () => {
  assert.deepEqual(read("Replace the second announcement with a nervous performance.").direction?.actions, [{ type: "set_delivery", clip: { who: "announcer", kind: "dialogue", pick: 1 }, emotion: "nervous" }]);
  assert.equal(read("Replace the second announcement with a velvety performance.").direction, null);
  assert.equal(read("Replace the second announcement with “Go home”").direction?.actions[0].type, "say_instead");
});

test("silence goes where it was asked for", () => {
  const at = (c: string) => (read(c).direction?.actions[0] as { at: unknown }).at;
  assert.equal(at("Insert a moment of silence before the train arrives."), lines("train")[0].start);
  const last = lines("announcer").at(-1)!;
  assert.equal(at("insert two seconds of silence after the last announcement"), last.start + last.duration);
  assert.equal(at("insert two seconds of silence"), "playhead");
  assert.equal(read("insert a pause before the elephants dance").direction, null);
});

test("longer numbers and a harmless half sentence need no model", () => {
  assert.deepEqual(read("Make this entire scene fifteen seconds long.").direction?.actions, [{ type: "fit_length", seconds: 15 }]);
  assert.deepEqual(read("Keep the dialogue but remove all environmental sounds."), { direction: read("remove all environmental sounds").direction, missed: [] });
});

test("a background thickens when its cue comes, not before", () => {
  const said = read("when the train arrives, make the rain twice as heavy");
  assert.deepEqual(said.missed, []);
  const q = applyActions(p, { baseRevision: p.revision, actions: said.direction!.actions });
  const rain = q.performers.find((a) => a.id === "rain")!;
  assert.equal(rain.density, p.performers.find((a) => a.id === "rain")!.density);
  const at = resolveEvents(q).find((r) => r.event.actions[0].do === "density")!.at!;
  const curve = laneOf(playable(q), "rain", "density")!.points;
  assert.equal(valueAt(curve, at), rain.density);
  assert.equal(valueAt(curve, at + 1.1), rain.density * 2);
  // A cause nobody understood must not turn into "do it now".
  assert.deepEqual(read("when the moon explodes, mute the rain"), { direction: null, missed: ["when the moon explodes, mute the rain"] });
});
