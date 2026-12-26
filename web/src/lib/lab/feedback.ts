import { attemptsOf } from "./plan.ts";
import type { Experiment } from "./experiments.ts";
import type { Reading } from "./analyse.ts";

export interface Redaction { text: boolean; notes: boolean; requestId: boolean }

/** One problem, written so somebody else can hear it too. Nothing is sent anywhere. */
export function feedbackMarkdown(e: Experiment, list: readonly Experiment[], hide: Redaction, reading?: Reading | null): string {
  const others = attemptsOf(e, list);
  const again = others.filter((k) => k.failure === e.failure).length;
  const s = e.settings;
  const p = e.problem;
  const text = hide.text ? "[removed by the reporter]" : e.text;
  const known = s && s.pace !== undefined;
  return `# ${e.failure ? e.failure[0].toUpperCase() + e.failure.slice(1) : "Observation"}: ${e.model}, ${e.speaker}

## What happened
${hide.notes ? "[removed by the reporter]" : e.notes || "No description written."}
${p ? `\nHeard between ${p.from.toFixed(2)} s and ${p.to.toFixed(2)} s${e.seconds ? ` of ${e.seconds.toFixed(2)} s` : ""}.` : ""}${p?.expected ? `\nExpected: ${hide.notes ? "[removed by the reporter]" : p.expected}` : ""}
${e.error ? `\nError shown: ${e.error}\n` : ""}
## Request
- Model: ${e.model}
- Speaker: ${e.speaker}
- Language: ${e.language}
- Settings: ${known ? `pitch ${s.pitch}, pace ${s.pace}, loudness ${s.loudness}, temperature ${s.temperature}` : "not recorded"}
- Sent: ${e.at}
- Request ID: ${hide.requestId ? "[removed by the reporter]" : e.requestId ?? "not returned"}
- Input text:

\`\`\`
${text}
\`\`\`

## Reproduction
${others.length ? `The same request was made ${others.length} more ${others.length === 1 ? "time" : "times"}. ${e.failure ? `${again} of ${others.length} got the same label from the listener.` : ""}` : "Not repeated yet, so it is not known whether this happens every time."}

## Measured from the recording
${reading ? `- Length ${reading.seconds.toFixed(2)} s, with ${Math.round(reading.silenceRatio * 100)}% silence and ${reading.pauses.length} ${reading.pauses.length === 1 ? "pause" : "pauses"}\n- Peak ${reading.peakDb.toFixed(1)} dBFS, ${reading.clipped} clipped samples${reading.f0 ? `\n- Median pitch ${Math.round(reading.f0.median)} Hz` : ""}` : "Not available."}
${p?.suggestion ? `\n## Suggestion\n${hide.notes ? "[removed by the reporter]" : p.suggestion}\n` : ""}`;
}
