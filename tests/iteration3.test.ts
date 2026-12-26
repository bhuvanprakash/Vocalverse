import { test } from "node:test";
import assert from "node:assert/strict";
import { applyActions, type Action } from "../web/src/lib/project/actions.ts";
import { laneOf, rampTo, setLane, travel, valueAt } from "../web/src/lib/project/automation.ts";
import { attachVoice, duplicateClip, moveClip, patchClip, patchPerformer, removePerformer } from "../web/src/lib/project/edit.ts";
import { hasCycle, playable, resolveEvents } from "../web/src/lib/project/events.ts";
import { packProject, unpackProject } from "../web/src/lib/project/files.ts";
import { respectLocks } from "../web/src/lib/project/locks.ts";
import { nightShift } from "../web/src/lib/project/nightShift.ts";
import { parseCommand, readCommand } from "../web/src/lib/project/parser.ts";
import { planToProject, TEMPLATES } from "../web/src/lib/project/scene.ts";
import { migrateProject, projectEnd, tidy, type Asset, type Lock, type Project } from "../web/src/lib/project/schema.ts";
import { estimate, EXAMPLE_SCRIPT, parseScript, scriptToProject } from "../web/src/lib/project/script.ts";
import { acceptTake, activeTake, addTake, matchGain, takesOf } from "../web/src/lib/project/takes.ts";
import { isDestructive, pauses, Unclear } from "../web/src/lib/project/timeline.ts";
import { assetsInUse } from "../web/src/lib/project/uses.ts";
import { addVariation, borrowClip, openVariation, pairLines, REALITIES, removeVariation, sceneOf, viewOf } from "../web/src/lib/project/variations.ts";

const asset = (id: string, duration: number, text = ""): Asset => ({ id, text, speaker: "s", model: "m", language: "hi-IN", duration, latencyMs: null, source: "bulbul", createdAt: "", settings: { pitch: 0, pace: 1, loudness: 1 }, requestId: null });
function scene(): Project {
  const p = planToProject(TEMPLATES[0].plan);
  const assets: Record<string, Asset> = {};
  const clips = p.clips.map((c, i) => {
    const a = asset(`a${i}`, 4, c.text);
    assets[a.id] = a;
    return { ...c, assetId: a.id, offset: c.loop ? 0 : 1, duration: c.loop ? c.duration : 2 };
  });
  return { ...p, assets, clips };
}
const who = (p: Project, name: string) => p.performers.find((a) => a.name === name)!;
const linesOf = (p: Project, name: string) => p.clips.filter((c) => c.performerId === who(p, name).id && !c.loop).sort((a, b) => a.start - b.start);
const offline = (p: Project, cmd: string, pointer = { clipId: null as string | null, playhead: 0 }) => {
  const d = parseCommand(cmd, p);
  assert.ok(d, `understood: ${cmd}`);
  return applyActions(p, d, undefined, pointer);
};

test("a retake joins the history and changes nothing you hear until it is accepted", () => {
  const p = scene();
  const c = linesOf(p, "Pintu")[0];
  const { project: q, take } = addTake(p, c.id, asset("new", 5, "नई लाइन"), { start: 0.5, end: 4.5 }, { direction: "scared" });
  assert.deepEqual(q.clips, p.clips, "the timeline is untouched");
  const all = takesOf(q, c);
  assert.equal(all.length, 2, "the first recording was kept as a take too");
  assert.equal(all[0].assetId, c.assetId);
  assert.equal(take.parentTakeId, all[0].id);
  assert.equal(activeTake(q, c)!.id, all[0].id);

  const others = (x: Project) => x.clips.filter((k) => k.id !== c.id);
  const fit = acceptTake(q, c.id, take.id, "fit").project;
  assert.deepEqual(others(fit), others(q), "fit moves nobody else");
  const now = fit.clips.find((k) => k.id === c.id)!;
  assert.deepEqual([now.assetId, now.duration, now.offset, now.text, now.emotion], ["new", 4, 0.5, "नई लाइन", "scared"]);

  const shift = acceptTake(q, c.id, take.id, "shift").project;
  const next = linesOf(p, "Meera")[1];
  assert.ok(Math.abs(shift.clips.find((k) => k.id === next.id)!.start - next.start - 2) < 1e-9, "what follows moves by the difference");

  const keep = acceptTake(q, c.id, take.id, "keep");
  const kept = keep.project.clips.find((k) => k.id === c.id)!;
  assert.ok(Math.abs(kept.duration - c.duration) < 1e-9);
  assert.equal(kept.rate, 2, "a 4 s take in a 2 s slot plays twice as fast, never cut");
  assert.match(keep.notes.join(), /2.00× faster/);

  const back = acceptTake(keep.project, c.id, all[0].id, "fit").project.clips.find((k) => k.id === c.id)!;
  assert.deepEqual([back.assetId, back.rate, back.offset, back.duration, back.text], [c.assetId, 1, 1, 2, c.text], "the original comes back exactly");
  assert.equal(keep.project.takes, q.takes, "accepting never edits the history");
  assert.throws(() => acceptTake(q, linesOf(q, "Raghu")[0].id, take.id, "fit"), /does not belong/);
});

test("copies of a clip share its takes, and loudness matching is even", () => {
  const p = scene();
  const c = linesOf(p, "Raghu")[0];
  const q = duplicateClip(addTake(p, c.id, asset("n", 3), { start: 0, end: 3 }, { direction: "tired" }).project, c.id);
  const copy = q.clips[q.clips.length - 1];
  assert.equal(takesOf(q, copy).length, 2);
  const [a, b] = matchGain({ rms: 0.1, peak: 0.5 }, { rms: 0.02, peak: 0.2 });
  assert.ok(Math.abs(0.1 * a - 0.02 * b) < 1e-9);
  assert.ok(0.2 * b <= 0.98 + 1e-9);
});

test("versions share recordings but never each other's edits", () => {
  const p = scene();
  const before = sceneOf(p);
  let q = addVariation(p, { name: "Horror" });
  assert.equal(q.variations.length, 2);
  q = applyActions(q, { baseRevision: q.revision, actions: REALITIES[0].offline(q) });
  assert.equal(q.genre, "horror");
  const original = q.variations[0];
  assert.deepEqual(viewOf(q, original.id).clips, before.clips, "the original did not move");
  assert.equal(Object.keys(q.assets).length, Object.keys(p.assets).length, "no recording was copied");
  const horror = q.variationId!;
  q = openVariation(q, original.id);
  assert.deepEqual(sceneOf(q), before);
  q = patchClip(q, q.clips[1].id, { text: "changed" });
  assert.notEqual(viewOf(q, horror).clips[1].text, "changed");
  assert.equal(openVariation(q, horror).genre, "horror");
  assert.throws(() => removeVariation(q, original.id), /original/);
  assert.equal(removeVariation(openVariation(q, horror), horror).variationId, original.id);
  migrateProject(structuredClone(q));
});

test("one performance can be borrowed from another version", () => {
  const p = addVariation(scene(), { name: "B" });
  const c = linesOf(p, "Pintu")[0];
  const b = { ...addTake(p, c.id, asset("b1", 3, "दूसरी"), { start: 0, end: 3 }, { direction: "sad" }).project };
  const changed = acceptTake(b, c.id, b.takes[b.takes.length - 1].id, "fit").project;
  const home = openVariation(changed, changed.variations[0].id);
  const other = viewOf(home, changed.variationId);
  assert.equal(pairLines(home, other).filter((r) => !r.same).length, 1);
  const got = borrowClip(home, other, c.id);
  assert.equal(got.clips.find((k) => k.id === c.id)!.assetId, "b1");
  assert.equal(got.clips.filter((k, i) => k !== home.clips[i]).length, 1);
});

test("every ready-made reality is a valid set of edits", () => {
  for (const t of TEMPLATES) for (const r of REALITIES) {
    const p = planToProject(t.plan);
    migrateProject(structuredClone(tidy(applyActions(p, { baseRevision: p.revision, actions: r.offline(p) }))));
  }
});

test("locks hold against directors, deletions and genre changes, and can be lifted", () => {
  const p = scene();
  const lock = (q: Project, name: string, ...locks: Lock[]) => patchPerformer(q, who(q, name).id, { locks });
  const q = lock(p, "Pintu", "voice", "personality", "position", "dialogue");
  const horror = applyActions(q, { baseRevision: q.revision, actions: [{ type: "set_genre", genre: "horror" }] });
  const { project: safe, conflicts } = respectLocks(q, horror);
  assert.ok(conflicts.some((c) => c.name === "Pintu"));
  for (const f of ["voice", "emotion", "x", "z"] as const) assert.deepEqual(who(safe, "Pintu")[f], who(q, "Pintu")[f]);
  assert.deepEqual(linesOf(safe, "Pintu").map((c) => [c.start, c.stale]), linesOf(q, "Pintu").map((c) => [c.start, c.stale]));
  assert.equal(who(safe, "Raghu").emotion, "whispering", "everyone else still changed");
  const gone = respectLocks(q, removePerformer(q, who(q, "Pintu").id));
  assert.equal(who(gone.project, "Pintu").id, "Pintu" && who(q, "Pintu").id);
  assert.equal(gone.project.clips.length, q.clips.length);
  assert.equal(respectLocks(q, lock(q, "Pintu")).conflicts.length, 0, "unlocking is allowed");
  const c = linesOf(p, "Raghu")[0];
  const pinned = patchClip(p, c.id, { locked: true });
  const moved = respectLocks(pinned, moveClip(pinned, c.id, 30));
  assert.equal(moved.project.clips.find((k) => k.id === c.id)!.start, c.start);
  assert.equal(moved.conflicts.length, 1);
});

test("spoken timing edits are exact arithmetic on the right clip", () => {
  const p = scene();
  const [m1, m2] = linesOf(p, "Meera"), last = linesOf(p, "Meera").at(-1)!;
  const at = (q: Project, id: string) => q.clips.find((c) => c.id === id)!;
  assert.ok(Math.abs(at(offline(p, "Move the second announcement 2 seconds later"), m2.id).start - m2.start - 2) < 1e-9);
  assert.ok(Math.abs(at(offline(p, "move it one second earlier", { clipId: m2.id, playhead: 0 }), m2.id).start - m2.start + 1) < 1e-9);
  assert.equal(at(offline(p, "Fade out the final announcement over 1.5 seconds"), last.id).fadeOut, 1.5);
  const thrice = offline(p, "repeat the first announcement three times");
  assert.equal(linesOf(thrice, "Meera").length, linesOf(p, "Meera").length + 2);
  assert.ok(Math.abs(linesOf(thrice, "Raghu")[0].start - linesOf(p, "Raghu")[0].start - 2 * 2.1) < 1e-9);
  const quiet = offline(p, "insert 2 seconds of silence", { clipId: null, playhead: m2.start });
  assert.deepEqual([at(quiet, m1.id).start, at(quiet, m2.id).start - m2.start], [m1.start, 2]);
  const long = pauses(p).reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
  const short = offline(p, "shorten the longest pause to half a second");
  assert.ok(Math.abs(projectEnd({ clips: short.clips.filter((c) => !c.loop) }) - projectEnd({ clips: p.clips.filter((c) => !c.loop) }) + (long.to - long.from - 0.5)) < 1e-6);
  assert.ok(Math.abs(projectEnd(offline(p, "make the scene exactly 20 seconds long")) - 20) < 0.01);
  assert.ok(Math.abs(projectEnd(offline(p, "Remove the final 3 seconds")) - projectEnd(p) + 3) < 1e-6);
  const bare = offline(p, "Remove all environmental sounds");
  assert.ok(bare.clips.every((c) => !c.loop) && bare.clips.length === p.clips.length - 1);
  assert.equal(isDestructive(p, bare), true);
  assert.equal(isDestructive(p, offline(p, "Move the second announcement 2 seconds later")), false);
  const behind = offline(p, "Make the train pass behind me");
  assert.ok(Math.min(...laneOf(behind, who(p, "Raghu").id, "distance")!.points.map((q) => q.v)) < 0);
  assert.equal(laneOf(offline(p, "make the train approach from the left"), who(p, "Raghu").id, "pan")!.points[0].v, -8);
  assert.equal(at(offline(p, 'Replace the second announcement with "Next!"'), m2.id).text, "Next!");
});

test("an ambiguous direction asks instead of guessing", () => {
  const p = scene();
  assert.throws(() => offline(p, "fade out the announcement over 1 second"), (e) => e instanceof Unclear && e.options.length === linesOf(p, "Meera").length);
  assert.throws(() => offline(p, "make the scene exactly 2 seconds long"), /too short/);
  assert.throws(() => offline(p, "remove the final 300 seconds"), /whole scene/);
});

test("when the train arrives: one sentence becomes editable, ordered events", () => {
  const p = scene();
  const q = offline(p, "When the train arrives, stop the rain, make the pigeon panic and have the announcer apologize");
  assert.equal(q.events.length, 2);
  assert.equal(hasCycle(q), false);
  const [first, second] = resolveEvents(q);
  const raghu = linesOf(p, "Raghu")[0];
  assert.equal(first.at, raghu.start);
  assert.ok(second.at! > first.at!);
  const heard = playable(q);
  const rain = heard.clips.find((c) => c.loop)!;
  assert.ok(Math.abs(rain.start + rain.duration - raghu.start - 0.4) < 1e-6, "the rain stops when the train arrives");
  assert.equal(heard.clips.find((c) => c.emotion === "scared")!.start, first.at);
  assert.deepEqual(q.clips.find((c) => c.loop), p.clips.find((c) => c.loop), "the saved clip is not cut");
  migrateProject(structuredClone(q));
});

test("events cannot loop forever, and a cue that never comes is silent", () => {
  const p = scene();
  const c = linesOf(p, "Pintu")[0];
  const mk = (id: string, on: string): Project["events"][number] => ({ id, name: id, enabled: true, delay: 0, trigger: { on: "event", eventId: on }, actions: [{ do: "stop", performerId: who(p, "Raghu").id, fade: 0 }] });
  const round = { ...p, events: [mk("e1", "e2"), mk("e2", "e1")] };
  assert.equal(hasCycle(round), true);
  assert.ok(resolveEvents(round).every((r) => r.at === null));
  const press: Project = { ...p, events: [{ id: "u", name: "u", enabled: true, delay: 0, trigger: { on: "user" }, actions: [{ do: "play", clipId: c.id }] }] };
  assert.equal(playable(press).clips.some((k) => k.id === c.id), false);
  assert.equal(playable(press, { u: 7 }).clips.find((k) => k.id === c.id)!.start, 7);
  const region: Project = { ...patchClip(p, c.id, { moveToX: -7.5 }), events: [{ id: "r", name: "r", enabled: true, delay: 1, trigger: { on: "region", performerId: c.performerId, from: -3, to: -2 }, actions: [{ do: "volume", performerId: who(p, "Raghu").id, value: 0.2, over: 1 }] }] };
  const [r] = resolveEvents(region);
  assert.ok(r.at! > c.start + 1 && r.at! < c.start + c.duration + 1);
  assert.equal(laneOf(playable(region), who(p, "Raghu").id, "volume")!.points.at(-1)!.v, 0.2);
});

test("automation curves interpolate, integrate and clamp", () => {
  const line = [{ t: 0, v: 0, smooth: false }, { t: 2, v: 1, smooth: false }];
  assert.deepEqual([valueAt(line, -1), valueAt(line, 1), valueAt(line, 9)], [0, 0.5, 1]);
  const curve = [{ t: 0, v: 0, smooth: true }, { t: 2, v: 1, smooth: false }];
  assert.ok(valueAt(curve, 0.5) < 0.25 && Math.abs(valueAt(curve, 1) - 0.5) < 1e-9);
  assert.ok(Math.abs(travel(line, 0, 2) - 1) < 1e-9 && Math.abs(travel(curve, 0, 2) - 1) < 1e-3);
  const p = scene();
  const id = p.performers[0].id;
  const q = setLane(p, id, "volume", [{ t: 5, v: 9, smooth: false }, { t: 1, v: -4, smooth: false }]);
  assert.deepEqual(laneOf(q, id, "volume")!.points.map((k) => [k.t, k.v]), [[1, 0], [5, 1.5]]);
  assert.equal(laneOf(setLane(q, id, "volume", []), id, "volume"), undefined);
  assert.equal(valueAt(laneOf(rampTo(p, id, "volume", 3, 1, 0.2, 1), id, "volume")!.points, 3), 1);
});

test("everything new survives saving, exporting and an old project file", async () => {
  let p = addVariation(scene(), { name: "Second" });
  const c = linesOf(p, "Pintu")[0];
  p = addTake(p, c.id, asset("spare", 2), { start: 0, end: 2 }, { direction: "neutral" }).project;
  p = setLane(p, who(p, "Raghu").id, "pan", [{ t: 0, v: 1, smooth: true }]);
  const back = unpackProject(await (await packProject(p, async (id) => new Blob([id]))).text());
  assert.deepEqual({ ...back.project, id: p.id }, p);
  assert.deepEqual(new Set(back.audio.keys()), assetsInUse(p));
  assert.ok(back.audio.has("spare"), "takes nobody is using travel with the project");
  const old = structuredClone(scene()) as unknown as Record<string, unknown>;
  for (const k of ["takes", "variations", "variationId", "automation", "events"]) delete old[k];
  for (const a of old.performers as Record<string, unknown>[]) { delete a.bible; delete a.locks; }
  assert.equal(migrateProject({ ...old, version: 1 }).takes.length, 0);
});

test("a project can never be edited into something that will not open again", () => {
  let p = scene();
  const id = linesOf(p, "Pintu")[0].id;
  for (let i = 0; i < 200 - scene().clips.length; i += 1) p = duplicateClip(p, id);
  assert.equal(p.clips.length, 200);
  migrateProject(structuredClone(tidy(p)));
  assert.throws(() => tidy(duplicateClip(p, id)), /200 clips/);
  const long = tidy(attachVoice(scene(), scene().clips[0].id, asset("z", 1), { start: 0, end: 1 }));
  migrateProject(structuredClone(long));
  migrateProject(structuredClone(tidy(patchClip(scene(), scene().clips[0].id, {}))));
  const wild = scene();
  migrateProject(structuredClone(tidy(patchClip(wild, wild.clips[1].id, { duration: 900, text: "x".repeat(900) }))));
});

test("scripts in four formats become the same kind of scene", () => {
  const s = parseScript(EXAMPLE_SCRIPT);
  assert.deepEqual(s.roles.map((r) => [r.name, r.body]), [["Rain", "rain"], ["Announcer", "announcer"], ["Passenger", null], ["Train", "train"], ["Pigeon", "pigeon"]]);
  assert.deepEqual([s.title, s.environment, s.dark], ["Railway Station, Midnight", "station", true]);
  assert.deepEqual(s.lines.map((l) => [l.kind, l.loop]), [["foley", true], ["dialogue", false], ["dialogue", false], ["foley", false], ["dialogue", false]]);
  assert.deepEqual([s.lines[2].emotion, s.lines[4].emotion], ["nervous", "whispering"]);
  assert.equal(estimate(s).requests, 5);
  const p = scriptToProject(s);
  migrateProject(structuredClone(p));
  assert.equal(p.clips.length, 5);
  assert.equal(parseScript("Asha: Hello there.\nRavi (angry): Go away!").lines[1].emotion, "angry");
  const md = parseScript("# The Tea Stall\n\n- **Chai:** गरम चाय!\n- **Pigeon:** मुझे भी।");
  assert.deepEqual([md.title, md.lines.length, md.roles[0].body], ["The Tea Stall", 2, "chai"]);
  assert.equal(parseScript('{"title":"T","lines":[{"speaker":"MEERA","text":"Hi","emotion":"sad"}]}').lines[0].emotion, "sad");
  assert.equal(parseScript(`A: ${"This is a sentence. ".repeat(60)}`).lines.length, 3, "long speeches are split, not cut");
  assert.throws(() => parseScript("{broken"), /does not parse/);
  assert.throws(() => parseScript("   "), /Paste/);
});

test("model-made edits outside the rules are still refused", async () => {
  const { ActionSchema } = await import("../web/src/lib/project/actions.ts");
  const bad: unknown[] = [
    { type: "shift_clip", clip: { pick: "last" }, seconds: 9e9 }, { type: "add_event", name: "x", when: "time", at: 1, then: [{ do: "eval", target: "all" }] },
    { type: "repeat_clip", clip: { pick: "last" }, times: 4000 }, { type: "fit_length", seconds: -4 },
  ];
  for (const a of bad) assert.equal(ActionSchema.safeParse(a).success, false);
  const p = scene();
  const ok: Action = ActionSchema.parse({ type: "shift_clip", clip: { who: "Pintu", pick: "first" }, seconds: 1 });
  assert.equal(applyActions(p, { baseRevision: p.revision, actions: [ok] }).clips.length, p.clips.length);
});

test("the guided demo is a valid project with two versions, ready to compare", async () => {
  const { nightShift } = await import("../web/src/lib/project/nightShift.ts");
  const p = migrateProject(structuredClone(tidy(nightShift())));
  assert.equal(p.variations.length, 2);
  const scared = viewOf(p, p.variations[1].id);
  assert.deepEqual(scared.performers.map((a) => a.emotion), ["scared", "scared", "scared", "proud", "scared"]);
  assert.equal(p.performers.some((a) => a.emotion === "scared"), false);
  assert.ok(p.clips.every((c) => c.assetId === null), "it never pretends to have recordings");
  assert.ok(resolveEvents(p)[0].at! > 0);
});

test("a reel names its format honestly and its subtitles start at zero", async () => {
  const { extensionOf, pickFormat, reelRange, reelScene, subtitleAt } = await import("../web/src/lib/project/reel.ts");
  assert.equal(pickFormat((m) => m.includes("vp8"))?.ext, "webm");
  assert.equal(pickFormat(() => false), null);
  assert.equal(extensionOf("video/webm;codecs=h264"), "webm");
  const { nightShift } = await import("../web/src/lib/project/nightShift.ts");
  const p = nightShift();
  const line = p.clips.filter((c) => c.kind === "dialogue")[1];
  const r = reelRange(p, line.start - 0.5, 15);
  assert.ok(Math.abs(r.to - r.from - 15) < 1e-9);
  const cut = reelScene(p, r.from, r.to);
  assert.ok(Math.abs(cut.clips.find((c) => c.id === line.id)!.start - 0.5) < 1e-9);
  assert.ok(cut.clips.every((c) => c.start >= 0 && c.start + c.duration <= 15 + 1e-9));
  assert.equal(subtitleAt(p, line.start + 0.1)?.id, line.id);
  assert.ok(reelRange(p, 9999, 30).to > reelRange(p, 9999, 30).from);
});

test("a translated version can be fitted to the original's timing without cutting anything", async () => {
  const { matchTiming } = await import("../web/src/lib/project/localize.ts");
  const { nightShift } = await import("../web/src/lib/project/nightShift.ts");
  const model = nightShift();
  const lines = model.clips.filter((c) => c.kind === "dialogue");
  const voiced = { ...model, clips: model.clips.map((c) => ({ ...c, assetId: "a", ...(c.id === lines[0].id ? { duration: c.duration * 1.2 } : c.id === lines[1].id ? { duration: c.duration * 3 } : c.loop ? { duration: 3 } : {}) })) };
  const out = matchTiming(voiced, model);
  const at = (id: string) => out.clips.find((c) => c.id === id)!;
  assert.ok(Math.abs(at(lines[0].id).duration - lines[0].duration) < 1e-6 && Math.abs(at(lines[0].id).rate - 1.2) < 1e-6);
  assert.equal(at(lines[1].id).rate, 1, "three times too long is not squeezed");
  assert.ok(at(lines[2].id).start >= at(lines[1].id).start + at(lines[1].id).duration, "the next line waits instead");
  assert.equal(out.clips.find((c) => c.loop)!.duration, model.clips.find((c) => c.loop)!.duration);
});

test("a direction is only kept from the model when every part of it was understood", () => {
  const p = scene();
  const id = (n: string) => who(p, n).id;
  const [rain, pigeon, train, meera] = ["Tip-Tip Department", "Pintu", "Raghu", "Meera"].map(id);
  const read = (cmd: string) => {
    const r = readCommand(cmd, p);
    return { missed: r.missed, did: (r.direction?.actions ?? []).map((a) => [a.type, "target" in a ? a.target : null, "emotion" in a ? a.emotion : null].filter(Boolean).join(" ")) };
  };
  const whole = (cmd: string, did: string[]) => assert.deepEqual(read(cmd), { missed: [], did }, cmd);
  const spared = [rain, train, meera].map((t) => `set_emotion ${t} scared`).sort();
  for (const cmd of ["Make everyone terrified except the pigeon", "Make everyone but the pigeon scared", "Except the pigeon, make everyone scared"]) {
    const r = read(cmd);
    assert.deepEqual([r.missed, r.did.sort()], [[], spared], cmd);
  }
  whole("Make the train slower and sadder", [`set_playback_rate ${train}`, `set_emotion ${train} sad`]);
  whole("Make the pigeon angry and move him closer", [`set_emotion ${pigeon} angry`, `set_position ${pigeon}`]);
  whole("Make the pigeon and the train angry", [`set_emotion ${pigeon} angry`, `set_emotion ${train} angry`].sort((a) => (a.includes(p.performers.find((c) => [pigeon, train].includes(c.id))!.id) ? -1 : 1)));
  whole("make the announcer sound like a radio", [`set_effect ${meera}`]);
  whole("remove the echo from the pigeon", [`set_effect ${pigeon}`]);
  whole("make the train just a little louder", [`set_volume ${train}`]);
  whole("बारिश को पाँच सेकंड बाद रोक दो", [`schedule_action ${rain}`]);
  whole("Make everyone nervous, then move the train 1.5 seconds later", ["set_emotion all nervous", "shift_clip"]);

  const part = (cmd: string, missed: RegExp, did: string[]) => {
    const r = read(cmd);
    assert.match(r.missed.join(" | "), missed, cmd);
    assert.deepEqual(r.did, did, cmd);
  };
  part("When the train arrives, stop the rain and make the announcer whisper", /announcer whisper/, ["add_event"]);
  part("Make the pigeon confident but secretly afraid", /secretly/, [`set_emotion ${pigeon} proud`]);
  part("Don't make the pigeon sad", /pigeon sad/, []);
  part("Remove the sadness from the train", /sadness/, []);
  part("Stop the rain and play angry music", /music/, [`mute_character ${rain}`]);
  part("reset the pigeon's position", /position/, []);
});

test("a rewrite lands on the line the model was shown, counting sounds", () => {
  const p = nightShift();
  const raghu = who(p, "Raghu");
  const own = p.clips.filter((c) => c.performerId === raghu.id).sort((a, b) => a.start - b.start);
  assert.equal(own[0].kind, "foley");
  const q = applyActions(p, { baseRevision: p.revision, actions: own.map((_, index) => ({ type: "replace_dialogue" as const, target: raghu.id, text: `new ${index}`, index })) });
  assert.deepEqual(own.map((c) => q.clips.find((k) => k.id === c.id)!.text), own.map((_, i) => `new ${i}`));
});

test("an event can wait for one particular line", () => {
  const p = nightShift();
  const meera = who(p, "Meera");
  const own = p.clips.filter((c) => c.performerId === meera.id && !c.loop).sort((a, b) => a.start - b.start);
  const on = (when: "starts" | "ends", at: number | null) => {
    const q = applyActions(p, { baseRevision: p.revision, actions: [{ type: "add_event", name: "e", when, who: meera.id, at, event: null, then: [{ do: "volume", target: "all", value: 0.2, over: 1 }] }] });
    const t = q.events[q.events.length - 1].trigger;
    return own.findIndex((c) => "clipId" in t && c.id === t.clipId);
  };
  assert.deepEqual([on("starts", own[1].start), on("ends", own[1].start + own[1].duration + 0.4), on("starts", null), on("ends", null)], [1, 1, 0, own.length - 1]);
});

test("a sound makes room for every line somebody speaks", () => {
  const p = nightShift();
  const lines = p.clips.filter((c) => c.performerId === who(p, "Meera").id && c.kind === "dialogue" && !c.loop);
  for (const cmd of ["Lower the rain whenever Meera speaks", "While Meera is talking, make the rain quieter"]) {
    const { direction, missed } = readCommand(cmd, p);
    assert.deepEqual(missed, [], cmd);
    const made = applyActions(p, direction!).events.slice(p.events.length);
    assert.equal(made.length, lines.length * 2);
    assert.deepEqual(new Set(made.map((e) => JSON.stringify([e.trigger.on, "clipId" in e.trigger && e.trigger.clipId]))), new Set(lines.flatMap((c) => [JSON.stringify(["clip_start", c.id]), JSON.stringify(["clip_end", c.id])])));
    assert.deepEqual(made.map((e) => (e.actions[0] as { value: number }).value), lines.flatMap(() => [0.3, 1]));
  }
  const twice = applyActions(p, { baseRevision: p.revision, actions: [
    { type: "add_event", name: "talk", when: "speaks", who: "Meera", at: null, event: null, then: [{ do: "volume", target: "rain", value: 0, over: 1 }] },
    { type: "add_event", name: "after", when: "after_event", who: null, at: null, event: "talk", then: [{ do: "volume", target: "rain", value: 1, over: 1 }] },
  ] });
  assert.deepEqual(twice.events[twice.events.length - 1].trigger, { on: "event", eventId: twice.events[twice.events.length - 2].id });
  const duck = readCommand("Lower the rain whenever Meera speaks", p).direction!.actions;
  assert.throws(() => applyActions(p, { baseRevision: p.revision, actions: [...duck, ...duck, ...duck, ...duck, ...duck] }), /can hold 24 events/, "never a project that cannot be opened again");
  const rain = applyActions(p, { baseRevision: p.revision, actions: [{ type: "set_delivery", clip: { who: "rain", kind: "dialogue", pick: "all" }, emotion: "scared" }] });
  assert.ok(rain.clips.filter((c) => c.performerId === who(p, "The Tip-Tip Department").id).every((c) => c.emotion === "scared"));
});
