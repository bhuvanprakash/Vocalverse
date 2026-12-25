import { test } from "node:test";
import assert from "node:assert/strict";
import { buildBlindTrials, computeLabSummary, recordTrialVote, trialsToCsv } from "../web/src/lib/lab/results.ts";
import type { TakeEntry } from "../web/src/lib/types.ts";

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
