import { cacheGet, cacheSet, hashRequest } from "./cache";

export interface BulbulResult {
  audioBase64: string;
  model: string;
  speaker: string;
  language: string;
  cached: boolean;
  latencyMs: number;
}

export async function synthesizeWithBulbul(params: {
  text: string;
  language?: string;
  speaker?: string;
}): Promise<{ ok: true; data: BulbulResult } | { ok: false; status: number; error: string }> {
  const enableLive = process.env.ENABLE_LIVE === "true";
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  const model = process.env.BULBUL_MODEL?.trim();
  const speaker = (params.speaker || process.env.BULBUL_SPEAKER || "").trim();
  const language = (params.language || process.env.BULBUL_LANGUAGE || "en-IN").trim();
  const baseUrl = (process.env.SARVAM_BASE_URL || "https://api.sarvam.ai").replace(/\/$/, "");

  if (!enableLive) {
    return { ok: false, status: 503, error: "Live generation disabled (ENABLE_LIVE=false)." };
  }
  if (!apiKey || !model) {
    return { ok: false, status: 503, error: "Sarvam credentials or BULBUL_MODEL missing on server." };
  }

  const payload = {
    inputs: [params.text],
    target_language_code: language,
    model,
    ...(speaker ? { speaker } : {}),
  };
  const key = `bulbul:${hashRequest(payload)}`;
  const cached = cacheGet<BulbulResult>(key);
  if (cached) return { ok: true, data: { ...cached, cached: true } };

  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(`${baseUrl}/text-to-speech`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": apiKey,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) {
      return { ok: false, status: res.status, error: `Sarvam Bulbul returned HTTP ${res.status}.` };
    }
    const json = (await res.json()) as { audios?: string[] };
    const audioBase64 = json.audios?.[0];
    if (!audioBase64) {
      return { ok: false, status: 502, error: "Sarvam response missing audio payload." };
    }
    const data: BulbulResult = {
      audioBase64,
      model,
      speaker,
      language,
      cached: false,
      latencyMs: Date.now() - start,
    };
    cacheSet(key, data);
    return { ok: true, data };
  } catch (err) {
    clearTimeout(timer);
    const msg = err instanceof Error && err.name === "AbortError" ? "Upstream Bulbul request timed out." : "Upstream Bulbul request failed.";
    return { ok: false, status: 504, error: msg };
  }
}
