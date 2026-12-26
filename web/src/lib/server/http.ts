import { NextResponse } from "next/server";
import type { z } from "zod";
import { allowRequest } from "./cache";
import { SarvamError } from "./sarvam";

/** Shared Route Handler shell: rate limit, body validation and honest error codes. */
export function jsonRoute<S extends z.ZodTypeAny>(
  name: string,
  limitPerMinute: number,
  schema: S,
  run: (input: z.output<S>, signal: AbortSignal) => Promise<unknown>
) {
  return async (request: Request): Promise<Response> => {
    const busy = tooMany(request, name, limitPerMinute);
    if (busy) return busy;
    const parsed = schema.safeParse(await request.json().catch(() => null));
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

const tooMany = (request: Request, name: string, limitPerMinute: number) =>
  allowRequest(`${name}:${request.headers.get("x-forwarded-for") ?? "local"}`, limitPerMinute, 60_000)
    ? null
    : NextResponse.json({ error: "Rate limit exceeded. Wait a minute and retry." }, { status: 429 });

function refuse(name: string, err: unknown): Response {
  if (err instanceof SarvamError) return NextResponse.json({ error: err.message }, { status: err.status });
  console.error(`[${name}]`, err instanceof Error ? err.message : "unknown error");
  return NextResponse.json({ error: "Unexpected server error." }, { status: 500 });
}

/** The same shell for uploads. Oversized bodies are turned away before they are read into memory. */
export function uploadRoute(name: string, limitPerMinute: number, maxBytes: number, run: (form: FormData, signal: AbortSignal) => Promise<unknown>) {
  return async (request: Request): Promise<Response> => {
    const busy = tooMany(request, name, limitPerMinute);
    if (busy) return busy;
    const size = Number(request.headers.get("content-length"));
    if (!size) return NextResponse.json({ error: "The upload has no length, so it was not accepted." }, { status: 411 });
    if (size > maxBytes + 10_000) return NextResponse.json({ error: `That file is over ${Math.round(maxBytes / 1e6)} MB.` }, { status: 413 });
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
    const busy = tooMany(request, name, limitPerMinute);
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
