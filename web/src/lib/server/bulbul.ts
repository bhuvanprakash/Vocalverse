import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import voices from "@content/voices.json";
import library from "@content/voice-library.json";
import type { ActorId, VoiceSettings } from "@/lib/types";
import { cacheGet, cacheSet, hashRequest } from "./cache";
import { sarvam, SarvamError } from "./sarvam";

export interface BulbulResult {
  audioBase64: string;
  requestId: string | null;
  model: string;
  speaker: string;
  language: string;
  cached: boolean;
  latencyMs: number;
  retries: number;
}

export const defaultModel = () => process.env.BULBUL_MODEL?.trim() || "bulbul:v4-flash";
export const allowedModels = () => [...new Set([defaultModel(), "bulbul:v4-flash", "bulbul:v3"])];
const family = (model: string) => (model.startsWith("bulbul:v3") ? "bulbul:v3" : "bulbul:v4");

// Disk cache so a restart never pays for the same line twice. Read-only hosts just skip it.
const disk = () => process.env.BULBUL_CACHE_DIR || path.join(process.cwd(), ".cache", "bulbul");
const inFlight = new Map<string, Promise<BulbulResult>>();

export async function synthesizeWithBulbul(params: {
  text: string;
  language: string;
  actor?: ActorId;
  voice?: VoiceSettings;
  pace?: number;
  model?: string;
  /** Lab trials pass 1, 2, 3… so repeats are really regenerated, not served from cache. */
  trial?: number;
}): Promise<BulbulResult> {
  const model = params.model ?? defaultModel();
  if (!allowedModels().includes(model)) throw new SarvamError(`Model ${model} is not enabled here.`, 400);
  const voice: VoiceSettings | undefined = params.voice ?? (params.actor && voices[family(model)][params.actor]);
  if (!voice) throw new SarvamError("No voice given.", 400);
  // An unlisted speaker is only allowed for a custom beta model, whose catalogue we cannot know.
  if (family(model) === "bulbul:v3" || model === "bulbul:v4-flash") {
    const listed = library.some((v) => v.speaker === voice.speaker && v.family === family(model));
    if (!listed) throw new SarvamError(`Speaker ${voice.speaker} is not available on ${model}.`, 400);
  }

  const payload = { text: params.text, language_code: params.language, model, ...voice, ...(params.pace && { pace: params.pace }) };
  const hash = hashRequest({ ...payload, trial: params.trial ?? 0 });
  const key = `bulbul:${hash}`;
  const hit = cacheGet<BulbulResult>(key);
  if (hit) return { ...hit, cached: true };
  const file = path.join(disk(), `${hash}.json`);
  try {
    const saved = JSON.parse(await readFile(file, "utf8")) as BulbulResult;
    cacheSet(key, saved);
    return { ...saved, cached: true };
  } catch {
    // Not generated yet.
  }

  const running = inFlight.get(hash);
  if (running) return running;
  const job = (async () => {
    const start = Date.now();
    let retries = 0;
    const json = await sarvam<{ audios?: string[]; request_id?: string }>("Bulbul", "/text-to-speech", payload, { onRetry: () => { retries += 1; } });
    const audioBase64 = json.audios?.[0];
    if (!audioBase64) throw new SarvamError("Bulbul response had no audio.", 502);
    const data: BulbulResult = {
      audioBase64,
      requestId: json.request_id ?? null,
      model,
      speaker: voice.speaker,
      language: params.language,
      cached: false,
      latencyMs: Date.now() - start,
      retries,
    };
    cacheSet(key, data);
    await mkdir(disk(), { recursive: true })
      .then(() => writeFile(file, JSON.stringify(data)))
      .catch(() => {});
    return data;
  })().finally(() => inFlight.delete(hash));
  inFlight.set(hash, job);
  return job;
}
