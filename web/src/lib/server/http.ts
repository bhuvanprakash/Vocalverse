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
    const ip = request.headers.get("x-forwarded-for") ?? "local";
    if (!allowRequest(`${name}:${ip}`, limitPerMinute, 60_000)) {
      return NextResponse.json({ error: "Rate limit exceeded. Wait a minute and retry." }, { status: 429 });
    }
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: `Invalid request: ${parsed.error.issues[0]?.message ?? "bad body"}` }, { status: 400 });
    }
    try {
      return NextResponse.json(await run(parsed.data, request.signal));
    } catch (err) {
      if (err instanceof SarvamError) return NextResponse.json({ error: err.message }, { status: err.status });
      console.error(`[${name}]`, err instanceof Error ? err.message : "unknown error");
      return NextResponse.json({ error: "Unexpected server error." }, { status: 500 });
    }
  };
}
