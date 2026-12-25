import { test } from "node:test";
import assert from "node:assert/strict";
import { applyDirectorPatch, matchLocalCommand } from "../web/src/lib/director/plan.ts";
import { beatInterval, beatTimes, introPan } from "../web/src/lib/audio/beats.ts";
import { TransportMachine } from "../web/src/lib/audio/transport.ts";
import scene from "../content/platform-zero.json" with { type: "json" };
import voices from "../content/voices.json" with { type: "json" };

const base = scene.actors.map((a) => ({ ...a, rate: 1, density: 1, role: "default", processed: false, source: "live" as const }));
const find = (list: typeof base, id: string) => list.find((a) => a.id === id)!;

test("refining keeps earlier exceptions; a new genre starts clean", () => {
  const horror = applyDirectorPatch(base as never, matchLocalCommand("Make it horror but keep the train cheerful", 2), "default");
  const refined = applyDirectorPatch(horror, matchLocalCommand("make the rain heavier", 3, "horror", horror), "horror");
  assert.equal(find(refined as never, "train").role, "cheerful");
  assert.ok(find(refined as never, "rain").gain > 0.8);
  const comedy = applyDirectorPatch(refined, matchLocalCommand("make it comedy", 4, "horror"), "horror");
  assert.equal(find(comedy as never, "wind").processed, false);
});

test("actor clauses work in English and Hindi, and train is not rain", () => {
  const change = (cmd: string, id: string) => matchLocalCommand(cmd, 1, "default", base as never).changes.find((c) => c.id === id);
  assert.equal(change("only the train", "train")?.solo, true);
  assert.equal(change("only the train", "rain"), undefined);
  assert.equal(change("make the train sad", "train")?.role, "melancholy");
  assert.ok((change("make the pigeon louder", "pigeon")?.gain ?? 0) > 0.6);
  assert.ok((change("बारिश तेज़ करो", "rain")?.gain ?? 0) > 0.4);
  assert.equal(change("घड़ी बंद करो", "clock")?.mute, true);
  assert.equal(change("unmute the train", "train")?.mute, false);
  assert.equal(change("make the bell an opera diva", "bell")?.role, "opera diva");
});

test("directed beats follow density and solo without cutting a line short", () => {
  const rain = find(base, "rain") as never as Parameters<typeof beatInterval>[0];
  assert.ok(beatInterval({ ...rain, density: 2 }) < beatInterval(rain));
  assert.ok(beatInterval({ ...rain, density: 2 }, 5) > 5);
  assert.equal(beatTimes({ ...rain, solo: true }, 10)[0], 0);
  assert.ok(introPan("train", 8, 0) > 0.9 && introPan("train", 12, 0) < -0.9);
});

test("dialogue is timed to real clips", () => {
  const tm = new TransportMachine(scene as never);
  tm.fitDialogue({ "strike-0-train": 9 });
  const [a, b] = tm.getCues().filter((c) => c.id.startsWith("strike-"));
  assert.ok(b.at >= a.at + 9 + 2, "the announcer waits out the silence");
  assert.ok(tm.hushAt > a.at + 9 && tm.hushAt < b.at, "rain and clock outlast the train, then hush before the announcement");
});

test("dialogue arriving mid-reveal does not skip the reveal", () => {
  const tm = new TransportMachine(scene as never);
  tm.enter();
  tm.reveal();
  tm.tick(2);
  const short = Object.fromEntries(tm.getCues().filter((c) => c.act === "strike").map((c) => [c.id, 0.5]));
  tm.fitDialogue(short);
  assert.ok(Math.abs(tm.snapshot().elapsed - tm.totalDuration - 2) < 1e-9);

  const mid = new TransportMachine(scene as never);
  mid.enter();
  mid.skipToStrike();
  mid.tick(9);
  const line = mid.activeCaption()!.id;
  mid.fitDialogue(short);
  assert.equal(mid.tick(0.1).activeCaption?.id, line, "the line being spoken is not lost");
});

test("every actor has a different voice on each model", () => {
  for (const cast of Object.values(voices)) {
    assert.deepEqual(Object.keys(cast).sort(), base.map((a) => a.id).sort());
    assert.equal(new Set(Object.values(cast).map((v) => v.speaker)).size, 10);
  }
});
