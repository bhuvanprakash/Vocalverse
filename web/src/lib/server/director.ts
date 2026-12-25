import { matchLocalCommand, validateDirectorPatch } from "@/lib/director/plan";
import type { DirectorPatch } from "@/lib/types";
import { cacheGet, cacheSet, hashRequest } from "./cache";

const SYSTEM_PROMPT = `You are the stage director for VOCALVERSE Platform Zero.
Return ONLY strict JSON matching:
{"revision": number, "genre": "default"|"comedy"|"horror"|"drama"|"scifi"|"detective"|"chaos", "summary": string, "changes": [{"id": "train"|"rain"|"bell"|"pigeon"|"steps"|"thunder"|"clock"|"wind"|"chai"|"announcer", "role"?: string, "gain"?: 0..1, "pan"?: -1..1, "rate"?: 0.5..2, "density"?: 0.2..2, "mute"?: boolean, "solo"?: boolean, "processed"?: boolean}]}
No markdown, no extra keys, no URLs, no code.`;

export async function planDirection(command: string, nextRevision: number): Promise<DirectorPatch> {
  const enableLive = process.env.ENABLE_LIVE === "true";
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  const model = process.env.SARVAM_DIRECTOR_MODEL?.trim();
  const baseUrl = (process.env.SARVAM_BASE_URL || "https://api.sarvam.ai").replace(/\/$/, "");

  if (!enableLive || !apiKey || !model) {
    return matchLocalCommand(command, nextRevision);
  }

  const key = `director:${hashRequest({ command, model })}`;
  const cached = cacheGet<DirectorPatch>(key);
  if (cached) {
    return { ...cached, revision: nextRevision };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: `Revision ${nextRevision}. Direction: ${command}` },
        ],
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) {
      return {
        ...matchLocalCommand(command, nextRevision),
        unsupportedNote: `Sarvam director returned HTTP ${res.status}; fell back to local matcher.`,
      };
    }
    const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const text = body.choices?.[0]?.message?.content?.trim() ?? "";
    const parsed = JSON.parse(text);
    const validated = validateDirectorPatch({ ...parsed, revision: nextRevision }, nextRevision);
    if (!validated.ok) {
      return {
        ...matchLocalCommand(command, nextRevision),
        unsupportedNote: `Rejected malformed model patch (${validated.error}); fell back to local matcher.`,
      };
    }
    const patch: DirectorPatch = { ...validated.patch, origin: "server-sarvam" };
    cacheSet(key, patch);
    return patch;
  } catch {
    clearTimeout(timer);
    return {
      ...matchLocalCommand(command, nextRevision),
      unsupportedNote: "Director API unavailable; fell back to local matcher.",
    };
  }
}
