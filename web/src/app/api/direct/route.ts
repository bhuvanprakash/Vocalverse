import { NextResponse } from "next/server";
import { allowRequest } from "@/lib/server/cache";
import { planDirection } from "@/lib/server/director";
import { DirectRequestSchema } from "@/lib/server/schemas";

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for") ?? "local";
  if (!allowRequest(`direct:${ip}`, 25, 60_000)) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = DirectRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid direct request payload." }, { status: 400 });
  }

  const patch = await planDirection(parsed.data.command, parsed.data.revision + 1);
  return NextResponse.json(patch, { status: 200 });
}
