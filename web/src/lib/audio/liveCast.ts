import auditions from "@content/auditions.json";
import type { ActorId } from "@/lib/types";
import { vocalEngine } from "@/lib/audio/engine";
import { PLATFORM_ZERO } from "@/lib/store/show";

interface AuditionRow {
  id: string;
  actor: ActorId;
  text: string;
  kind: "foley" | "speech";
}

const SCRIPTS = auditions as AuditionRow[];

function languageFor(text: string): string {
  return /[\u0900-\u097F]/.test(text) ? "hi-IN" : "en-IN";
}

function introFoleyScripts(): AuditionRow[] {
  const needed = new Set(PLATFORM_ZERO.intro.map((cue) => cue.actor));
  return SCRIPTS.filter((row) => needed.has(row.actor) && row.id.endsWith("-1"));
}

async function fetchSpeech(text: string, actor: ActorId, key: string): Promise<string | null> {
  const res = await fetch("/api/speech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, actor, language: languageFor(text) }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }
  const json = (await res.json()) as { audioBase64?: string };
  if (!json.audioBase64) throw new Error("empty audio");
  const buf = await vocalEngine.loadBufferFromBase64(key, json.audioBase64);
  if (!buf) throw new Error("decode failed");
  return key;
}

/** Load intro Foley + strike lines. Do not play — the conductor cues them. */
export async function primeLiveFoley(): Promise<{ ok: number; fail: number; errors: string[] }> {
  const jobs: Array<{ label: string; run: () => Promise<unknown> }> = introFoleyScripts().map((row) => ({
    label: row.actor,
    run: () => fetchSpeech(row.text, row.actor, row.id),
  }));

  PLATFORM_ZERO.strike.forEach((line, i) => {
    jobs.push({
      label: `strike-${line.actor}`,
      run: () => fetchSpeech(line.text, line.actor, `strike-${i}-${line.actor}`),
    });
  });

  const errors: string[] = [];
  const results = await Promise.all(
    jobs.map(async (job) => {
      try {
        await job.run();
        return true;
      } catch (err) {
        errors.push(`${job.label}: ${err instanceof Error ? err.message : "request failed"}`);
        return false;
      }
    })
  );
  const ok = results.filter(Boolean).length;
  return { ok, fail: results.length - ok, errors };
}
