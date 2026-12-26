import { test } from "node:test";
import assert from "node:assert/strict";
import { buildBlindTrials, buildResearchReport, computeLabSummary, recordTrialVote, trialsToCsv } from "../web/src/lib/lab/results.ts";
import type { TakeEntry } from "../web/src/lib/types.ts";
import { experimentsCsv, summarise, type Experiment } from "../web/src/lib/lab/experiments.ts";
import { reportMarkdown } from "../web/src/lib/lab/report.ts";

const sampleTakes: TakeEntry[] = [
  { id: "train-1", actor: "train", kind: "foley", role: "default", url: "/takes/t.wav", clipHash: "a1", source: "sarvam-bulbul", processing: "raw" },
  { id: "rain-1", actor: "rain", kind: "foley", role: "default", url: "/takes/r.wav", clipHash: "b2", source: "sarvam-bulbul", processing: "processed" },
  { id: "chai-1", actor: "chai", kind: "speech", role: "default", url: "/takes/c.wav", clipHash: "c3", source: "sarvam-bulbul", processing: "raw" },
];

test("blind trials include only foley, 4 choices including target, and one vote per trial", () => {
  const trials = buildBlindTrials(sampleTakes, 99);
  assert.equal(trials.length, 2);
  for (const t of trials) {
    assert.equal(t.choices.length, 4);
    assert.ok(t.choices.includes(t.target));
  }
  const voted = recordTrialVote(trials[0], trials[0].target);
  const revoted = recordTrialVote(voted, "bell");
  assert.equal(revoted.guess, trials[0].target);
  assert.equal(revoted.correct, true);
  const summary = computeLabSummary([revoted]);
  assert.equal(summary.totalAnswered, 1);
  assert.equal(summary.accuracy, 1);
  assert.match(trialsToCsv([revoted]), /true/);
});

test("research report never fabricates votes when the lab is empty", () => {
  const report = buildResearchReport([]);
  assert.equal(report.fabricatedVotes, 0);
  assert.equal(report.blindListening.totalAnswered, 0);
  assert.equal(report.calls, 0);
  assert.equal(report.medianLatencyMs, null);
});

test("experiments are summarised without inventing anything", () => {
  const base = { category: "latency", text: "=cmd, \"quoted\"", model: "m", speaker: "s", language: "hi-IN", settings: { pitch: 0, pace: 1, loudness: 1, temperature: 0.6 }, trial: 1, at: "2026-12-26T10:00:00Z", requestId: "r", ok: true, error: null, cached: false, retries: 0, latencyMs: 400, seconds: 1, rating: null, failure: null, notes: "" } as const;
  const list: Experiment[] = [{ ...base, id: "1" }, { ...base, id: "2", latencyMs: 600, rating: 4 }, { ...base, id: "3", latencyMs: 1, cached: true, failure: "missing syllables" }, { ...base, id: "4", failure: "bad trim or loop" }];
  const [row] = summarise(list);
  assert.deepEqual([row.runs, row.rated, row.rating, row.latencyMs], [4, 1, 4, 400]);
  assert.match(experimentsCsv(list), /"'=cmd, ""quoted"""/);
  const md = reportMarkdown(list, []);
  assert.ok(md.indexOf("missing syllables") < md.indexOf("## Issues in our own pipeline") && md.indexOf("bad trim or loop") > md.indexOf("## Issues in our own pipeline"));
  assert.match(md, /not measured/);
  assert.match(reportMarkdown([], []), /No experiments have been run/);
});
