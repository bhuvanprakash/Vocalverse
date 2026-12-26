import assert from "node:assert/strict";
import { test } from "node:test";
import { reportMarkdown } from "../web/src/lib/lab/report.ts";
import type { VoiceEvaluation } from "../web/src/lib/types.ts";

const run = (id: string, rating: number | null, text = "a|b"): VoiceEvaluation => ({ id, actor: "Dog", kind: "sound", text, rating, model: "m", speaker: "s", language: "hi-IN", trial: 1, latencyMs: 1, durationSec: 1, reviewStatus: rating ? "approved" : "pending", error: null, notes: "" });

test("only sounds somebody rated reach the report, best first", () => {
  assert.ok(!reportMarkdown([], [], [run("x", null)]).includes("| Sound |"));
  const md = reportMarkdown([], [], [run("x", 2), run("y", 5, "भौं"), run("z", null, "unheard")]);
  assert.ok(md.indexOf("5 of 5") < md.indexOf("2 of 5"));
  assert.ok(md.includes("a\\|b") && !md.includes("unheard") && md.includes("2 recordings"));
});
