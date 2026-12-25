import { test } from "node:test";
import assert from "node:assert/strict";
import { deriveStoryBeats, WORLD_TEMPLATES } from "../web/src/lib/director/briefs.ts";
import { matchLocalCommand, applyDirectorPatch } from "../web/src/lib/director/plan.ts";
import scene from "../content/platform-zero.json" with { type: "json" };

const baseActors = scene.actors.map((a) => ({
  ...a,
  rate: 1,
  density: 1,
  role: "default",
  processed: false,
  source: "rehearsal" as const,
}));

test("templates stay on the documented cast", () => {
  assert.ok(WORLD_TEMPLATES.length >= 4);
  for (const tpl of WORLD_TEMPLATES) {
    const beats = deriveStoryBeats(tpl.brief);
    assert.ok(beats.lines.length > 0);
    const patch = matchLocalCommand(tpl.brief, 1);
    assert.ok(patch.changes.every((c) => scene.actors.some((a) => a.id === c.id)));
  }
});

test("1998 beats refuse to invent a child actor", () => {
  const beats = deriveStoryBeats(WORLD_TEMPLATES[0].brief);
  assert.match(beats.lines.join(" "), /not a fake/i);
  assert.equal(beats.kicker, "Dramatic previz");
});

test("history class quiets the crowd and keeps a teacher announcer", () => {
  const patch = matchLocalCommand(WORLD_TEMPLATES[2].brief, 1);
  const next = applyDirectorPatch(baseActors, patch);
  assert.equal(patch.genre, "drama");
  assert.equal(next.find((a) => a.id === "announcer")?.role, "theatrical");
  assert.equal(next.find((a) => a.id === "chai")?.mute, true);
});
