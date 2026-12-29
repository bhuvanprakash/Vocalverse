import { NextResponse } from "next/server";
import type { z } from "zod";
import { allowRequest } from "./cache";
import { SarvamError } from "./sarvam";

/** The longest honest request is a 40,000 letter script; three bytes a letter in most Indian scripts. */
const MAX_JSON = 300_000;

/** Shared Route Handler shell: rate limit, body validation and honest error codes. */
export function jsonRoute<S extends z.ZodTypeAny>(
  name: string,
  limitPerMinute: number,
  schema: S,
  run: (input: z.output<S>, signal: AbortSignal) => Promise<unknown>
) {
  return async (request: Request): Promise<Response> => {
    const busy = turnedAway(request, name, limitPerMinute);
    if (busy) return busy;
    const raw = await request.text().catch(() => "");
    if (raw.length > MAX_JSON) return NextResponse.json({ error: "That is too much text for one request." }, { status: 413 });
    let body: unknown = null;
    try { body = JSON.parse(raw); } catch { /* The schema says what is wrong. */ }
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: `Invalid request: ${parsed.error.issues[0]?.message ?? "bad body"}` }, { status: 400 });
    }
    try {
      return NextResponse.json(await run(parsed.data, request.signal));
    } catch (err) {
      return refuse(name, err);
    }
  };
}

/** Another website must not spend this one's Sarvam credits through a visitor's browser, and nobody may spend them too fast. */
function turnedAway(request: Request, name: string, limitPerMinute: number): Response | null {
  if (request.headers.get("sec-fetch-site") === "cross-site") return NextResponse.json({ error: "This can only be used from VOCALVERSE itself." }, { status: 403 });
  const who = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  return allowRequest(`${name}:${who}`, limitPerMinute, 60_000) ? null : NextResponse.json({ error: "Too many requests. Wait a minute and try again." }, { status: 429 });
}

function refuse(name: string, err: unknown): Response {
  if (err instanceof SarvamError) return NextResponse.json({ error: err.message }, { status: err.status });
  console.error(`[${name}]`, err instanceof Error ? err.message : "unknown error");
  return NextResponse.json({ error: "Unexpected server error." }, { status: 500 });
}

/** The same shell for uploads. Oversized bodies are turned away before they are read into memory. */
export function uploadRoute(name: string, limitPerMinute: number, maxBytes: number, run: (form: FormData, signal: AbortSignal) => Promise<unknown>) {
  return async (request: Request): Promise<Response> => {
    const busy = turnedAway(request, name, limitPerMinute);
    if (busy) return busy;
    const size = Number(request.headers.get("content-length"));
    if (!size) return NextResponse.json({ error: "The upload has no length, so it was not accepted." }, { status: 411 });
    if (size > maxBytes + 10_000) return NextResponse.json({ error: `That file is over ${maxBytes / 1e6} MB.` }, { status: 413 });
    const form = await request.formData().catch(() => null);
    if (!form) return NextResponse.json({ error: "The upload did not arrive whole. Try again." }, { status: 400 });
    try {
      return NextResponse.json(await run(form, request.signal));
    } catch (err) {
      return refuse(name, err);
    }
  };
}

const JobId = /^[A-Za-z0-9_-]{8,80}$/;
/** Asks after a job started by an upload route. */
export function jobRoute(name: string, limitPerMinute: number, run: (jobId: string, signal: AbortSignal) => Promise<unknown>) {
  return async (request: Request): Promise<Response> => {
    const busy = turnedAway(request, name, limitPerMinute);
    if (busy) return busy;
    const job = new URL(request.url).searchParams.get("job") ?? "";
    if (!JobId.test(job)) return NextResponse.json({ error: "Which job?" }, { status: 400 });
    try {
      return NextResponse.json(await run(job, request.signal));
    } catch (err) {
      return refuse(name, err);
    }
  };
}
