import { NextResponse } from "next/server";
import { UPLOAD_LIMIT } from "@/lib/api";
import { isSound } from "@/lib/server/dictate";
import { uploadRoute } from "@/lib/server/http";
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

/** A spoken direction, 25 seconds at most. */
export const POST = uploadRoute("stt", 10, UPLOAD_LIMIT, async (form) => {
  const audio = form.get("audio");
  if (!(audio instanceof Blob) || !audio.size) throw new SarvamError("There is no recording to send.", 400);
  if (!isSound(new Uint8Array(await audio.slice(0, 16).arrayBuffer()))) throw new SarvamError("That is not a sound recording this app knows.", 415);
  return { transcript: await transcribeWithSaaras(audio) };
});
