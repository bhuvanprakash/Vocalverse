import { NextResponse } from "next/server";
import { allowedModels, defaultModel, synthesizeWithBulbul } from "@/lib/server/bulbul";
import { jsonRoute } from "@/lib/server/http";
import { liveBlocked, usageReport } from "@/lib/server/sarvam";
import { SpeechRequestSchema } from "@/lib/server/schemas";

export const dynamic = "force-dynamic";

/** What this deployment can really do, so the UI never promises voices it cannot make. */
export function GET() {
  return NextResponse.json({ live: !liveBlocked(), model: defaultModel(), models: allowedModels(), usage: usageReport() });
}

export const POST = jsonRoute("speech", 60, SpeechRequestSchema, synthesizeWithBulbul);
