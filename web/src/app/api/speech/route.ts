import { NextResponse } from "next/server";
import { allowRequest } from "@/lib/server/cache";
import { synthesizeWithBulbul } from "@/lib/server/bulbul";
import { SpeechRequestSchema } from "@/lib/server/schemas";

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for") ?? "local";
  if (!allowRequest(`speech:${ip}`, 10, 60_000)) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = SpeechRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid speech request payload." }, { status: 400 });
  }

  const result = await synthesizeWithBulbul(parsed.data);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json(result.data, { status: 200 });
}
