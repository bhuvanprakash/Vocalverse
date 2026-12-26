import { computeLabSummary } from "./results.ts";
import { CATEGORIES, FAILURES, summarise, type Experiment } from "./experiments.ts";
import type { LabTrial, VoiceEvaluation } from "../types.ts";

const pct = (hit: number, of: number) => (of ? `${Math.round((100 * hit) / of)}% (${hit} of ${of})` : "not measured");
const bar = (s: string) => s.replaceAll("|", "\\|").replaceAll("\n", " ");

/** Written only from logged calls and recorded listening answers. A section with no data says so. */
/** Same voice, same settings, different spelling: which one a listener preferred. */
function soundTable(auditions: readonly VoiceEvaluation[]): string {
  const rated = auditions.filter((a) => a.kind === "sound" && a.rating).sort((l, r) => l.actor.localeCompare(r.actor) || r.rating! - l.rating!);
  if (!rated.length) return "";
  const cell = (s = "") => s.replaceAll("|", "\\|").replaceAll("\n", " ");
  return `\n\n| Sound | Spelling | Language | Rating | Notes |\n| --- | --- | --- | --- | --- |\n${rated.map((a) => `| ${cell(a.actor)} | ${cell(a.text)} | ${a.language} | ${a.rating} of 5 | ${cell(a.notes)} |`).join("\n")}\n\nOne listener, ${rated.length} recordings. Too few to generalise from.`;
}

export function reportMarkdown(list: readonly Experiment[], votes: readonly LabTrial[], auditions: readonly VoiceEvaluation[] = [], now = new Date()): string {
  const rows = summarise(list);
  const blind = computeLabSummary(votes);
  const issues = (kind: keyof typeof FAILURES) => {
    const seen = list.filter((e) => e.failure && (FAILURES[kind] as readonly string[]).includes(e.failure));
    return seen.length
      ? seen.map((e) => `- **${e.failure}** (${e.category}, ${e.speaker}, trial ${e.trial}${e.problem ? `, ${e.problem.from.toFixed(2)} to ${e.problem.to.toFixed(2)} s` : ""}): “${e.text}”${e.notes ? `. ${e.notes}` : ""}${e.requestId ? ` [request ${e.requestId}]` : ""}`).join("\n")
      : "None recorded.";
  };
  const notes = list.filter((e) => e.notes && !e.failure);
  const foley = list.filter((e) => e.item && e.rating !== null).sort((a, b) => b.rating! - a.rating!);
  const configs = [...new Set(list.map((e) => `${e.model}, ${e.speaker}, ${e.language}, pitch ${e.settings.pitch}, pace ${e.settings.pace}, loudness ${e.settings.loudness}, temperature ${e.settings.temperature}`))];
  return `# VOCALVERSE beta report

Generated ${now.toLocaleDateString("en-CA")}. Every number comes from calls logged and answers given in this browser. Ratings are one listener's opinion.

## Model configurations used
${configs.map((c) => `- ${c}`).join("\n") || "None yet."}

## Results by experiment
${rows.length ? `| Experiment | Question | Runs | Failed calls | Rating (1 to 5) | Median latency |\n|---|---|---|---|---|---|\n${rows.map((r) => `| ${r.category} | ${CATEGORIES.find((c) => c.id === r.category)!.ask} | ${r.runs} | ${r.failed} | ${r.rating === null ? "not rated" : `${r.rating.toFixed(1)} (n=${r.rated})`} | ${r.latencyMs === null ? "not measured" : `${Math.round(r.latencyMs)} ms`} |`).join("\n")}` : "No experiments have been run."}

## Model issues we heard
${issues("model")}

## Service issues
${issues("service")}

## Issues in our own pipeline
${issues("pipeline")}

## Voices we heard making sounds
${foley.length ? foley.map((e) => `- ${e.item}: “${e.text}”, ${e.speaker}, rated ${e.rating} of 5`).join("\n") : "No Foley attempts have been rated."}

## Listening notes
${notes.length ? notes.map((e) => `- ${e.category}, ${e.speaker}: ${e.notes}`).join("\n") : "None recorded."}

## Blind listening
Answers: ${blind.totalAnswered}. Correct: ${pct(blind.correctCount, blind.totalAnswered)}. Chance is 25%.
Raw voices: ${pct(blind.byProcessing.raw.correct, blind.byProcessing.raw.answered)}. Processed voices: ${pct(blind.byProcessing.processed.correct, blind.byProcessing.processed.answered)}.
${blind.totalAnswered < 30 ? "The sample is too small to draw a conclusion from.\n" : ""}
${blind.perClass.filter((c) => c.total).map((c) => `- ${c.actor}: ${pct(c.correct, c.total)}`).join("\n")}

## Command-line auditions
${auditions.length ? `${auditions.length} logged, ${auditions.filter((a) => a.reviewStatus === "approved").length} approved.` : "None logged."}${soundTable(auditions)}

## Every run
${list.length ? `| When | Experiment | Text | Voice | Trial | Latency | Length | Rating | Failure |\n|---|---|---|---|---|---|---|---|---|\n${list.map((e) => `| ${e.at.slice(0, 16).replace("T", " ")} | ${e.category} | ${bar(e.text)} | ${e.speaker} | ${e.trial} | ${e.cached ? "cached" : e.latencyMs === null ? "" : `${e.latencyMs} ms`} | ${e.seconds === null ? "" : `${e.seconds.toFixed(1)} s`} | ${e.rating ?? ""} | ${bar(e.error ?? e.failure ?? "")} |`).join("\n")}` : "None."}
`;
}
