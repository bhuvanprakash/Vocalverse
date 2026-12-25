import { NextResponse } from "next/server";
import { allowRequest } from "@/lib/server/cache";
import { SarvamError } from "@/lib/server/sarvam";
import { transcribeWithSaaras } from "@/lib/server/saaras";

export async function GET() {
  const enabled = process.env.ENABLE_AUDITION_ROUTE === "true" && process.env.NODE_ENV !== "production";
  if (!enabled) {
    return NextResponse.json(
      { error: "Audition route is local-only and disabled. Run python3 tools/audition.py locally." },
      { status: 403 }
    );
  }
  return NextResponse.json({
    ok: true,
    note: "Use python3 tools/audition.py --subset core (dry-run default) to manage local auditions.",
  });
}

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for") ?? "local";
  if (!allowRequest(`stt:${ip}`, 10, 60_000)) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const audio = form.get("audio");
    if (!(audio instanceof Blob)) {
      return NextResponse.json({ error: "Missing audio blob." }, { status: 400 });
    }
    if (audio.size > 5_000_000) return NextResponse.json({ error: "Recording too long." }, { status: 413 });
    try {
      return NextResponse.json({ transcript: await transcribeWithSaaras(audio) });
    } catch (err) {
      const status = err instanceof SarvamError ? err.status : 500;
      return NextResponse.json({ error: err instanceof SarvamError ? err.message : "Transcription failed." }, { status });
    }
  }
  return NextResponse.json({ error: "Unsupported request." }, { status: 400 });
}
