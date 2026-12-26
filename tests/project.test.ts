import { test } from "node:test";
import assert from "node:assert/strict";
import { attachVoice, duplicateClip, moveClip, patchPerformer, removePerformer, settleDialogue, snap, splitClip, trimClip } from "../web/src/lib/project/edit.ts";
import { applyActions, type Action } from "../web/src/lib/project/actions.ts";
import { parseCommand } from "../web/src/lib/project/parser.ts";
import { planToProject, ScenePlanSchema, TEMPLATES } from "../web/src/lib/project/scene.ts";
import { migrateProject, newClip, projectEnd, type Asset, type Project } from "../web/src/lib/project/schema.ts";
import { packProject, toSrt, unpackProject, zip } from "../web/src/lib/project/files.ts";
import { detectLanguage, voiceRequest } from "../web/src/lib/project/cast.ts";

const asset = (id: string, duration: number): Asset => ({ id, text: "", speaker: "s", model: "m", language: "hi-IN", duration, latencyMs: null, source: "bulbul", createdAt: "", settings: null, requestId: null });

function scene(): Project {
  const p = planToProject(TEMPLATES[0].plan);
  // Give everyone audio so edits have something to protect.
  return { ...p, assets: { a1: asset("a1", 4) }, clips: p.clips.map((c) => ({ ...c, assetId: "a1", offset: c.loop ? 0 : 1, duration: c.loop ? c.duration : 2 })) };
}
const who = (p: Project, name: string) => p.performers.find((a) => a.name === name)!;
const clipsOf = (p: Project, name: string) => p.clips.filter((c) => c.performerId === who(p, name).id);
const run = (p: Project, ...actions: Action[]) => applyActions(p, { baseRevision: p.revision, actions });

test("split halves play exactly the same audio as the whole clip", () => {
  const p = scene();
  const c = p.clips.find((k) => !k.loop)!;
  const q = splitClip(p, c.id, c.start + 0.5);
  const parts = q.clips.filter((k) => k.performerId === c.performerId && !k.loop && k.start < c.start + c.duration);
  assert.equal(parts.length, 2);
  assert.equal(parts[1].offset, c.offset + 0.5);
  assert.ok(Math.abs(parts[0].duration + parts[1].duration - c.duration) < 1e-9);
  assert.equal(splitClip(p, c.id, c.start), p, "splitting at an edge changes nothing");
});

test("trims stay inside the recording and respect speed", () => {
  const p = scene();
  const c = p.clips.find((k) => !k.loop)!;
  const early = trimClip(p, c.id, "start", c.start - 100).clips.find((k) => k.id === c.id)!;
  assert.ok(early.offset >= 0 && early.start >= 0);
  const late = trimClip(p, c.id, "end", 999).clips.find((k) => k.id === c.id)!;
  assert.equal(late.duration, 3, "4 s of audio with 1 s already trimmed");
  const fast = patchPerformer(p, c.performerId, { rate: 2 });
  assert.equal(fast.clips.find((k) => k.id === c.id)!.duration, 1);
  assert.equal(trimClip(fast, c.id, "end", 999).clips.find((k) => k.id === c.id)!.duration, 1.5);
});

test("snapping, duplicating and moving to another performer", () => {
  assert.equal(snap(2.04, [0, 2, 5], 0.1), 2);
  assert.equal(snap(2.4, [0, 2, 5], 0.1), 2.4);
  const p = scene();
  const c = clipsOf(p, "Pintu")[0];
  assert.equal(duplicateClip(p, c.id).clips.at(-1)!.start, c.start + c.duration);
  const moved = moveClip(p, c.id, -5, who(p, "Meera").id).clips.find((k) => k.id === c.id)!;
  assert.deepEqual([moved.start, moved.performerId, moved.stale], [0, who(p, "Meera").id, true]);
});

test("a finished voice takes its real length without overlapping anyone, and beds follow", () => {
  const p = planToProject(TEMPLATES[0].plan);
  const [first, second] = p.clips.filter((c) => !c.loop);
  const gap = second.start - (first.start + first.duration);
  const q = settleDialogue(attachVoice(p, first.id, asset("x", 20), { start: 0.5, end: 10.5 }));
  const [a, b] = [first, second].map((c) => q.clips.find((k) => k.id === c.id)!);
  assert.equal(a.duration, 10);
  assert.ok(Math.abs(b.start - (a.start + a.duration) - gap) < 1e-6, "the written pause survives");
  const lines = q.clips.filter((c) => c.kind === "dialogue").sort((l, r) => l.start - r.start);
  lines.slice(1).forEach((l, i) => assert.ok(l.start >= lines[i].start + lines[i].duration));
  const bed = q.clips.find((c) => c.loop)!;
  assert.ok(bed.start + bed.duration >= Math.max(...lines.map((l) => l.start + l.duration)));
});

test("genre changes everyone except the named exception, in any order", () => {
  const p = scene();
  const raghu = who(p, "Raghu").id;
  const q = run(p, { type: "set_emotion", target: raghu, emotion: "cheerful" }, { type: "set_genre", genre: "horror" });
  assert.equal(who(q, "Raghu").emotion, "cheerful");
  assert.equal(who(q, "Pintu").emotion, "whispering");
  assert.equal(q.lighting, "midnight-horror");
  assert.notEqual(who(q, "Pintu").z, who(p, "Pintu").z);
  assert.ok(clipsOf(q, "Pintu").every((c) => c.assetId === "a1" && c.stale), "old audio stays until replaced");
});

test("edits leave unmentioned performers byte for byte the same", () => {
  const p = scene();
  const q = run(p, { type: "set_density", target: who(p, "Tip-Tip Department").id, value: 2 });
  for (const name of ["Pintu", "Raghu", "Meera"]) {
    assert.equal(who(q, name), who(p, name));
    assert.deepEqual(clipsOf(q, name), clipsOf(p, name));
  }
});

test("a bad action rolls the whole direction back", () => {
  const p = scene();
  const before = structuredClone(p);
  assert.throws(() => run(p, { type: "set_volume", target: "Raghu", value: 0.1 }, { type: "remove_character", target: "ghost" }), /no "ghost"/);
  assert.deepEqual(p, before);
  assert.throws(() => applyActions(p, { baseRevision: 99, actions: [{ type: "set_genre", genre: "comedy" }] }), /scene changed/);
});

test("scheduling, walking and restoring", () => {
  const p = scene();
  const stop = run(p, { type: "schedule_action", target: "Tip-Tip Department", action: "stop", at: 5 });
  assert.equal(clipsOf(stop, "Tip-Tip Department")[0].duration, 5);
  const walk = run(p, { type: "move_character", target: "Raghu", fromX: 7, toX: -7 });
  assert.deepEqual([who(walk, "Raghu").x, clipsOf(walk, "Raghu")[0].moveToX], [7, -7]);
  const back = applyActions(walk, { baseRevision: walk.revision, actions: [{ type: "restore_scene" }] }, p);
  assert.deepEqual(back.performers, p.performers);
  assert.equal(removePerformer(p, who(p, "Raghu").id).clips.length, p.clips.length - clipsOf(p, "Raghu").length);
});

test("the offline director understands the promised commands", () => {
  const p = scene();
  const acts = (cmd: string) => parseCommand(cmd, p)?.actions ?? [];
  const id = (n: string) => who(p, n).id;
  assert.deepEqual(acts("Stop the rain after five seconds"), [{ type: "schedule_action", target: id("Tip-Tip Department"), action: "stop", at: 5 }]);
  assert.deepEqual(acts("Move the train from right to left"), [{ type: "move_character", target: id("Raghu"), fromX: 7, toX: -7 }]);
  assert.deepEqual(acts("Remove everyone except the pigeon").map((a) => (a as { target: string }).target).sort(), [id("Tip-Tip Department"), id("Raghu"), id("Meera")].sort());
  assert.deepEqual(acts("Make everyone speak Hindi"), [{ type: "set_language", target: "all", language: "hi-IN" }]);
  assert.ok(acts("make the rain twice as heavy").some((a) => a.type === "set_density" && a.value === 2));
  const mixed = applyActions(p, { baseRevision: p.revision, actions: acts("Make it horror but keep the train cheerful") });
  assert.deepEqual([mixed.genre, who(mixed, "Raghu").emotion], ["horror", "cheerful"]);
  assert.ok(acts("कबूतर को चुप करो").some((a) => a.type === "mute_character" && a.target === id("Pintu")));
  assert.equal(parseCommand("what is the capital of France", p), null);
  assert.equal(acts("restore the original scene")[0].type, "restore_scene");
});

test("scene plans from a model are clamped or refused, never trusted", () => {
  const plan = structuredClone(TEMPLATES[0].plan) as unknown as Record<string, never>;
  const wild = ScenePlanSchema.parse({ ...plan, environment: "the moon", performers: [{ name: "A", body: "dragon", emotion: "???", x: 900, z: -900 }], timeline: [{ performer: "A", kind: "dialogue", text: "hi" }, { performer: "Nobody", kind: "dialogue", text: "boo" }] });
  assert.equal(wild.environment, "built");
  assert.deepEqual([wild.performers[0].body, wild.performers[0].emotion, wild.performers[0].x, wild.performers[0].z], [null, "neutral", 8, -12]);
  assert.equal(planToProject(wild).clips.length, 1, "lines for unknown performers are dropped");
  assert.equal(ScenePlanSchema.safeParse({ ...plan, timeline: [] }).success, false);
  for (const t of TEMPLATES) migrateProject(structuredClone(planToProject(t.plan)));
});

test("projects survive a round trip with their audio, and bad files are refused", async () => {
  const p = scene();
  const audio = new Uint8Array([1, 2, 3, 250]);
  const packed = await (await packProject(p, async () => new Blob([audio]))).text();
  const back = unpackProject(packed);
  assert.notEqual(back.project.id, p.id, "importing never overwrites");
  assert.deepEqual({ ...back.project, id: p.id }, p);
  assert.deepEqual(new Uint8Array(await back.audio.get("a1")!.arrayBuffer()), audio);
  assert.throws(() => unpackProject("{}"), /not a VOCALVERSE project/);
  assert.throws(() => migrateProject({ ...p, version: 99 }), /newer/);
  assert.throws(() => migrateProject({ ...p, clips: [newClip("ghost")] }), /not in the project/);
});

test("subtitles and zip archives are well formed", async () => {
  const p = scene();
  const srt = toSrt(p);
  assert.match(srt, /^1\n00:00:01,\d{3} --> 00:00:\d\d,\d{3}\nMeera: Next candidate/);
  assert.ok(!srt.includes("टिप टिप"), "sound effects are not subtitles");
  const z = new Uint8Array(await zip([{ name: "a.txt", data: new TextEncoder().encode("123456789") }]).arrayBuffer());
  const v = new DataView(z.buffer);
  assert.equal(v.getUint32(0, true), 0x04034b50);
  assert.equal(v.getUint32(14, true), 0xcbf43926, "standard CRC-32 check value");
  assert.equal(v.getUint32(z.length - 22, true), 0x06054b50);
});

test("voices: emotions stay inside Sarvam's limits and scripts choose the language", () => {
  const p = scene().performers[0];
  for (const emotion of ["scared", "angry", "whispering", "robotic"] as const) {
    const v = voiceRequest({ ...p, emotion, voice: { speaker: "x", pitch: 0.5, pace: 2, loudness: 2.5 } });
    assert.ok(v.pitch <= 0.5 && v.pace <= 2 && v.loudness <= 2.5 && v.temperature! <= 1);
  }
  assert.equal(detectLanguage("गरम चाय"), "hi-IN");
  assert.equal(detectLanguage("வணக்கம்"), "ta-IN");
  assert.equal(detectLanguage("Hello"), "en-IN");
  assert.ok(projectEnd(scene()) > 0);
});
