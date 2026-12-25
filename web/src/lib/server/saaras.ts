export async function transcribeWithSaaras(audioBlob: Blob): Promise<{ ok: true; transcript: string } | { ok: false; status: number; error: string }> {
  const enableLive = process.env.ENABLE_LIVE === "true";
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  const model = process.env.SAARAS_MODEL?.trim();
  const baseUrl = (process.env.SARVAM_BASE_URL || "https://api.sarvam.ai").replace(/\/$/, "");

  if (!enableLive || !apiKey || !model) {
    return { ok: false, status: 503, error: "Saaras STT disabled or credentials missing. Use text direction instead." };
  }

  const form = new FormData();
  form.append("file", audioBlob, "command.webm");
  form.append("model", model);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(`${baseUrl}/speech-to-text`, {
      method: "POST",
      headers: { "api-subscription-key": apiKey },
      body: form,
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) {
      return { ok: false, status: res.status, error: `Saaras returned HTTP ${res.status}.` };
    }
    const data = (await res.json()) as { transcript?: string };
    return { ok: true, transcript: (data.transcript ?? "").trim() };
  } catch {
    clearTimeout(timer);
    return { ok: false, status: 504, error: "Saaras request timed out or failed." };
  }
}
