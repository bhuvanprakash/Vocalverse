import { NextResponse } from "next/server";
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
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const audio = form.get("audio");
    if (!(audio instanceof Blob)) {
      return NextResponse.json({ error: "Missing audio blob." }, { status: 400 });
    }
    const res = await transcribeWithSaaras(audio);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ transcript: res.transcript }, { status: 200 });
  }
  return NextResponse.json({ error: "Unsupported request." }, { status: 400 });
}
