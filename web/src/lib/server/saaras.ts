import { sarvam } from "./sarvam";

export async function transcribeWithSaaras(audio: Blob): Promise<string> {
  const form = new FormData();
  form.append("file", audio, "command.webm");
  form.append("model", process.env.SAARAS_MODEL?.trim() || "saaras:v4");
  form.append("language_code", "unknown");
  const data = await sarvam<{ transcript?: string }>("Saaras", "/speech-to-text", form);
  return (data.transcript ?? "").trim();
}
