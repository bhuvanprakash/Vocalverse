import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { barSeconds, beatProject, pattern, PATTERN_NAMES, shuffled, stepAt, STEPS, WORDS, type Beat } from "../web/src/lib/audio/beatbox";
import { findings, type Heard } from "../web/src/lib/lab/findings";
import { stationPerformer } from "../web/src/lib/project/cast";
import { migrateProject, type Asset } from "../web/src/lib/project/schema";

const read = (f: string) => JSON.parse(readFileSync(new URL(`../content/${f}.json`, import.meta.url), "utf8"));
const approved = read("takes").approved as { id: string; url: string; actor: string; text: string }[];

test("every word is cut from inside an approved recording by the actor who plays it", () => {
  for (const w of WORDS) {
    const take = approved.find((t) => t.id === w.take)!;
    expect(take.actor, w.id).toBe(w.actor);
    const wav = readFileSync(new URL(`../web/public${take.url}`, import.meta.url));
    const seconds = (wav.length - 44) / wav.readUInt32LE(28);
    expect(w.to).toBeGreaterThan(w.from);
    expect(w.to, w.id).toBeLessThanOrEqual(seconds);
    expect(take.text).toContain(w.word.replace(/[!।]/g, ""));
  }
});

test("patterns fit the grid, and swing only holds back the off-beats", () => {
  for (const n of PATTERN_NAMES) {
    const { on } = pattern(n);
    expect(on).toHaveLength(WORDS.length);
    expect(on.every((r) => r.length === STEPS)).toBe(true);
  }
  expect(barSeconds(120)).toBe(2);
  expect(stepAt(4, 120, 1)).toBeCloseTo(0.5);
  expect(stepAt(1, 120, 1)).toBeCloseTo(0.1875);
  expect(shuffled(8, () => 0.99).flat().filter(Boolean)).toHaveLength(1);
});

test("a beat becomes a project the Studio can open, and a row never talks over itself", () => {
  const beat: Beat = { tempo: 160, swing: 0, rows: WORDS.map((w, i) => ({ id: w.id, actor: w.actor, on: Array(STEPS).fill(i === 1), rate: 1, mute: i === 0, sound: { word: w.word, assetId: `take-${w.take}`, from: w.from, to: w.to, gain: 1 } })) };
  const asset: Asset = { id: "take-night-8", text: "", speaker: "s", model: "m", language: "hi-IN", duration: 3.5, latencyMs: null, source: "bulbul", createdAt: "", settings: null, requestId: null };
  const p = beatProject(beat, 2, WORDS.map((w) => stationPerformer(w.actor)).filter((a, i, l) => l.findIndex((b) => b.id === a.id) === i), { [asset.id]: asset });
  expect(p.clips).toHaveLength(32);
  expect(p.performers.map((a) => a.id)).toEqual(["chai"]);
  expect(Object.keys(p.assets)).toEqual(["take-night-8"]);
  const c = [...p.clips].sort((a, b) => a.start - b.start);
  for (let i = 1; i < c.length; i += 1) expect(c[i - 1].start + c[i - 1].duration).toBeLessThanOrEqual(c[i].start + 1e-9);
  expect(() => migrateProject(JSON.parse(JSON.stringify(p)))).not.toThrow();
});

test("the findings count every review once and only offer recordings that still exist", () => {
  const all = read("evaluations") as Heard[];
  const f = findings(all, approved);
  expect(f.talk.list.length + f.noise.list.length).toBe(all.length);
  expect(f.talk.kept + f.noise.kept).toBe(all.filter((e) => e.reviewStatus === "approved").length);
  // The page's headline has to stay true of the data under it.
  expect(f.talk.kept / f.talk.list.length).toBeGreaterThan(2 * (f.noise.kept / f.noise.list.length));
  expect(f.long).toBeGreaterThan(f.short);
  expect(f.recording(all.find((e) => e.id === "strike-0-train")!)).toBe(false);
  console.log(f.talk.kept, f.talk.list.length, f.noise.kept, f.noise.list.length, f.short, f.long);
});
