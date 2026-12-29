const DAY_MS = 24 * 60 * 60 * 1000;
const usage = { since: Date.now(), calls: 0, byProduct: {} as Record<string, number> };
/** What each product last did for this server. Our own words only: provider replies can hold user text. */
const health: Record<string, { ok?: string; failed?: { at: string; why: string } }> = {};
export const healthReport = () => health;
const failed = (product: string, why: string) => { health[product] = { ...health[product], failed: { at: new Date().toISOString(), why } }; };

export class SarvamError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const budget = () => Number(process.env.SARVAM_MAX_CALLS_PER_DAY) || 400;

/** Why live calls are off, or null when they are allowed. */
export function liveBlocked(): string | null {
  if (process.env.ENABLE_LIVE !== "true") return "Live generation disabled (ENABLE_LIVE=false).";
  if (!process.env.SARVAM_API_KEY?.trim()) return "SARVAM_API_KEY missing on server. Put it in web/.env.local.";
  return null;
}

export function usageReport() {
  if (Date.now() - usage.since > DAY_MS) Object.assign(usage, { since: Date.now(), calls: 0, byProduct: {} });
  return { ...usage, budget: budget() };
}

/**
 * The only place that talks to Sarvam: key stays here, every call has a timeout,
 * a per-process daily budget and one retry for rate limits and server faults.
 */
export async function sarvam<T>(
  product: string,
  path: string,
  body: object | FormData | null,
  { timeoutMs = 20_000, retries = 1, signal, onRetry, method = "POST", headers }: { timeoutMs?: number; retries?: number; signal?: AbortSignal; onRetry?: () => void; method?: "POST" | "GET" | "DELETE"; headers?: Record<string, string> } = {}
): Promise<T> {
  const blocked = liveBlocked();
  if (blocked) throw new SarvamError(blocked, 503);
  const base = (process.env.SARVAM_BASE_URL || "https://api.sarvam.ai").replace(/\/$/, "");
  const isForm = body instanceof FormData;
  for (let attempt = 0; ; attempt += 1) {
    // Asking how a job is going is free, so it never eats the budget of the job itself.
    if (method === "POST") {
      if (usageReport().calls >= budget()) throw new SarvamError("Daily Sarvam call budget reached (SARVAM_MAX_CALLS_PER_DAY).", 429);
      usage.calls += 1;
      usage.byProduct[product] = (usage.byProduct[product] ?? 0) + 1;
    }
    let res: Response;
    try {
      const timeout = AbortSignal.timeout(timeoutMs);
      res = await fetch(base + path, {
        method,
        headers: {
          ...headers,
          "api-subscription-key": process.env.SARVAM_API_KEY!.trim(),
          ...(isForm || !body ? {} : { "Content-Type": "application/json" }),
        },
        body: isForm ? body : body ? JSON.stringify(body) : undefined,
        signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
      });
    } catch (err) {
      if (signal?.aborted) throw new SarvamError("Cancelled.", 499);
      const timedOut = err instanceof Error && err.name === "TimeoutError";
      failed(product, timedOut ? "Timed out" : "Could not be reached");
      throw new SarvamError(timedOut ? `${product} timed out.` : `${product} could not be reached.`, 504);
    }
    if (res.ok) {
      health[product] = { ok: new Date().toISOString() };
      if (res.status === 204) return null as T;
      return (await res.json().catch(() => { throw new SarvamError(`${product} sent an answer that was cut off. Try again.`, 502); })) as T;
    }
    if (attempt < retries && (res.status === 429 || res.status >= 500)) {
      onRetry?.();
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      continue;
    }
    // A refused file says something about the file, not about the product.
    if (![400, 409, 413, 415, 422].includes(res.status)) failed(product, `HTTP ${res.status}`);
    const reply = (await res.json().catch(() => null)) as { error?: { message?: string }; detail?: unknown } | null;
    const said = reply?.error?.message ?? (typeof reply?.detail === "string" ? reply.detail : "");
    throw new SarvamError(`${product} returned HTTP ${res.status}${said ? `: ${said.slice(0, 160)}` : "."}`, res.status);
  }
}

/** Sarvam 105B in JSON mode. The caller must validate the result. */
export async function chatJson(system: string, user: string, signal?: AbortSignal, temperature = 0.3, maxTokens = 4000): Promise<unknown> {
  const body = await sarvam<{ choices?: { message?: { content?: string } }[] }>(
    "Sarvam 105B",
    "/v1/chat/completions",
    {
      model: process.env.SARVAM_DIRECTOR_MODEL?.trim() || "sarvam-105b-conversations",
      temperature,
      max_tokens: maxTokens,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    },
    { timeoutMs: maxTokens > 4000 ? 110_000 : 45_000, signal }
  );
  const text = (body.choices?.[0]?.message?.content ?? "").trim().replace(/^```(?:json)?|```$/g, "");
  try {
    // Every "text" is performed as written, so a note like "(whispering)" would be read aloud.
    return JSON.parse(text, (key, v: unknown) => (key === "text" && typeof v === "string" ? v.replace(/\([^)]*\)|\[[^\]]*\]|\*[^*]*\*/g, " ").replace(/\s+/g, " ").trim() : v));
  } catch {
    throw new SarvamError("Sarvam 105B did not return valid JSON.", 502);
  }
}

/** 105B again, once, told exactly what was wrong with its first answer. The caller decides what to do if it is still wrong. */
export async function chatChecked<T>(system: string, user: string, check: (raw: unknown, last: boolean) => { value: T } | { problem: string }, signal?: AbortSignal, maxTokens?: number) {
  const raw = await chatJson(system, user, signal, 0.3, maxTokens);
  const first = check(raw, false);
  if ("value" in first) return first;
  return check(await chatJson(system, `${user}\n\nYour last answer was rejected: ${JSON.stringify(raw).slice(0, 4000)}\nReason: ${first.problem}\nAnswer again, complete and in the same format, with that corrected.`, signal, 0.7, maxTokens), true);
}

export interface PrismChoice {
  choice: string;
  confidence: number;
}

/** Sarvam Prism: pick one option per question, with calibrated confidence. */
export async function prismChoose(
  state: string,
  questions: Record<string, { instructions: string; criteria: Record<string, string> }>
): Promise<Record<string, PrismChoice>> {
  const body = await sarvam<{ answers: Record<string, PrismChoice> }>(
    "Sarvam Prism",
    "/v2/systemone",
    {
      model: "sarvam-prism",
      state,
      questions: Object.fromEntries(Object.entries(questions).map(([id, q]) => [id, { type: "choice", ...q }])),
    },
    { timeoutMs: 8_000, retries: 0 }
  );
  return body.answers;
}
