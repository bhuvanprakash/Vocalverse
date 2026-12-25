import { computeLabSummary } from "./results.ts";
import { CATEGORIES, FAILURES, summarise, type Experiment } from "./experiments.ts";
import type { LabTrial, VoiceEvaluation } from "../types.ts";

const pct = (hit: number, of: number) => (of ? `${Math.round((100 * hit) / of)}% (${hit} of ${of})` : "not measured");
const bar = (s: string) => s.replaceAll("|", "\\|").replaceAll("\n", " ");

/** Written only from logged calls and recorded listening answers. A section with no data says so. */
export function reportMarkdown(list: readonly Experiment[], votes: readonly LabTrial[], auditions: readonly VoiceEvaluation[] = [], now = new Date()): string {
  const rows = summarise(list);
  const blind = computeLabSummary(votes);
  const issues = (kind: keyof typeof FAILURES) => {
    const seen = list.filter((e) => e.failure && (FAILURES[kind] as readonly string[]).includes(e.failure));
    return seen.length
      ? seen.map((e) => `- **${e.failure}** (${e.category}, ${e.speaker}, trial ${e.trial}): “${e.text}”${e.notes ? `. ${e.notes}` : ""}${e.requestId ? ` [request ${e.requestId}]` : ""}`).join("\n")
      : "None recorded.";
  };
  const notes = list.filter((e) => e.notes && !e.failure);
  const configs = [...new Set(list.map((e) => `${e.model}, ${e.speaker}, ${e.language}, pitch ${e.settings.pitch}, pace ${e.settings.pace}, loudness ${e.settings.loudness}, temperature ${e.settings.temperature}`))];
  return `# VOCALVERSE beta report

Generated ${now.toLocaleDateString("en-CA")}. Every number comes from calls logged and answers given in this browser. Ratings are one listener's opinion.

## Model configurations used
${configs.map((c) => `- ${c}`).join("\n") || "None yet."}

## Results by experiment
${rows.length ? `| Experiment | Question | Runs | Failed calls | Rating (1 to 5) | Median latency |\n|---|---|---|---|---|---|\n${rows.map((r) => `| ${r.category} | ${CATEGORIES.find((c) => c.id === r.category)!.ask} | ${r.runs} | ${r.failed} | ${r.rating === null ? "not rated" : `${r.rating.toFixed(1)} (n=${r.rated})`} | ${r.latencyMs === null ? "not measured" : `${Math.round(r.latencyMs)} ms`} |`).join("\n")}` : "No experiments have been run."}

## Model issues we heard
${issues("model")}

## Issues in our own pipeline
${issues("pipeline")}

## Listening notes
${notes.length ? notes.map((e) => `- ${e.category}, ${e.speaker}: ${e.notes}`).join("\n") : "None recorded."}

## Blind listening
Answers: ${blind.totalAnswered}. Correct: ${pct(blind.correctCount, blind.totalAnswered)}. Chance is 25%.
Raw voices: ${pct(blind.byProcessing.raw.correct, blind.byProcessing.raw.answered)}. Processed voices: ${pct(blind.byProcessing.processed.correct, blind.byProcessing.processed.answered)}.
${blind.totalAnswered < 30 ? "The sample is too small to draw a conclusion from.\n" : ""}
${blind.perClass.filter((c) => c.total).map((c) => `- ${c.actor}: ${pct(c.correct, c.total)}`).join("\n")}

## Command-line auditions
${auditions.length ? `${auditions.length} logged, ${auditions.filter((a) => a.reviewStatus === "approved").length} approved.` : "None logged."}

## Every run
${list.length ? `| When | Experiment | Text | Voice | Trial | Latency | Length | Rating | Failure |\n|---|---|---|---|---|---|---|---|---|\n${list.map((e) => `| ${e.at.slice(0, 16).replace("T", " ")} | ${e.category} | ${bar(e.text)} | ${e.speaker} | ${e.trial} | ${e.cached ? "cached" : e.latencyMs === null ? "" : `${e.latencyMs} ms`} | ${e.seconds === null ? "" : `${e.seconds.toFixed(1)} s`} | ${e.rating ?? ""} | ${bar(e.error ?? e.failure ?? "")} |`).join("\n")}` : "None."}
`;
}
