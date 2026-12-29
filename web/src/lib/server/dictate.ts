import { z } from "zod";
import type { DictationState } from "../project/source";
import { UPLOAD_LIMIT } from "../api";
import { LANGUAGES } from "./schemas";
import { sarvam, SarvamError } from "./sarvam";

export const MAX_RECORDING = UPLOAD_LIMIT;
const PRODUCT = "Dictate";
/** One request takes 30 seconds or 10 MB. Anything longer is a job. */
const CLIP = { seconds: 28, bytes: 9_500_000 };

const Finished = z.object({
  text: z.string(), transcript: z.string(), language_code: z.string().nullish(), degraded: z.string().nullish(),
  corrections: z.array(z.object({ heard: z.string(), wrote: z.string() })).catch([]),
});
const settle = (raw: unknown): DictationState => {
  const r = Finished.parse(raw);
  return { state: "done", text: r.text.trim(), transcript: r.transcript.trim(), language: r.language_code ?? null, corrections: r.corrections, raw: Boolean(r.degraded) };
};

/** Common sound containers, by their first bytes. */
export function isSound(b: Uint8Array): boolean {
  const ascii = (at: number, s: string) => [...s].every((c, i) => b[at + i] === c.charCodeAt(0));
  return ascii(0, "OggS") || ascii(0, "fLaC") || ascii(0, "ID3") || ascii(4, "ftyp") || (ascii(0, "RIFF") && ascii(8, "WAVE")) || (ascii(0, "FORM") && ascii(8, "AIF"))
    || (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0);
}

export async function startDictation(form: FormData, signal: AbortSignal): Promise<{ job: string } | DictationState> {
  const audio = form.get("audio");
  if (!(audio instanceof Blob) || !audio.size) throw new SarvamError("There is no recording to send.", 400);
  if (audio.size > MAX_RECORDING) throw new SarvamError("That recording is over 4.3 MB.", 413);
  if (!isSound(new Uint8Array(await audio.slice(0, 16).arrayBuffer()))) throw new SarvamError("That file is not a sound recording this app knows.", 415);
  const seconds = Number(form.get("seconds")) || Infinity;
  const language = z.enum(["auto", ...LANGUAGES]).catch("auto").parse(form.get("language"));
  const out = new FormData();
  out.append("file", audio, "story");
  // Dictate spells Odia the ISO way, Bulbul does not.
  out.append("language_code", language === "od-IN" ? "or-IN" : language);
  out.append("style", JSON.stringify({ preset: "light", rules: "Keep every sentence the speaker said, in order and in their own language. Start a new paragraph when someone else speaks or the place changes." }));
  if (seconds <= CLIP.seconds && audio.size <= CLIP.bytes) return settle(await sarvam<unknown>(PRODUCT, "/v2/dictate", out, { timeoutMs: 60_000, signal }));
  const made = await sarvam<{ job_id?: string }>(PRODUCT, "/v2/dictate/jobs", out, { timeoutMs: 120_000, retries: 0, signal });
  if (!made.job_id) throw new SarvamError("Dictate did not return a job.", 502);
  return { job: made.job_id };
}

export async function readDictation(job: string, signal: AbortSignal): Promise<DictationState> {
  const now = await sarvam<{ job_state?: string; result?: unknown; error?: { message?: string } | null }>(PRODUCT, `/v2/dictate/jobs/${job}`, null, { method: "GET", signal });
  if (now.job_state !== "Completed" && now.job_state !== "Failed") return { state: "reading" };
  if (now.job_state === "Failed") throw new SarvamError(`Dictate could not finish this recording${now.error?.message ? `: ${now.error.message.slice(0, 200)}` : "."}`, 422);
  return settle(now.result);
}
/** The words are safely in the browser by the time this is asked, so Sarvam need not keep them for its seven days. */
export const forgetDictation = (job: string, signal: AbortSignal) => sarvam<null>(PRODUCT, `/v2/dictate/jobs/${job}`, null, { method: "DELETE", signal, retries: 0 });
