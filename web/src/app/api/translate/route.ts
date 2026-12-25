import { z } from "zod";
import { cacheGet, cacheSet, hashRequest } from "@/lib/server/cache";
import { jsonRoute } from "@/lib/server/http";
import { sarvam } from "@/lib/server/sarvam";
import { LANGUAGES } from "@/lib/server/schemas";

const Body = z
  .object({ texts: z.array(z.string().trim().min(1).max(900)).min(1).max(30), target: z.enum(LANGUAGES) })
  .strict();

/** Mayura, colloquial mode: these are spoken lines, not documents. */
export const POST = jsonRoute("translate", 10, Body, async ({ texts, target }, signal) => {
  const out: string[] = [];
  for (const input of texts) {
    const key = `tr:${hashRequest({ input, target })}`;
    let text = cacheGet<string>(key);
    if (!text) {
      const res = await sarvam<{ translated_text: string }>(
        "Mayura",
        "/translate",
        { input, source_language_code: "auto", target_language_code: target, model: "mayura:v1", mode: "modern-colloquial" },
        { signal }
      ).catch((err: Error & { status?: number }) => {
        // Text already in the target language is not an error for a scene.
        if (err.status === 400 && /same|source and target/i.test(err.message)) return { translated_text: input };
        throw err;
      });
      text = res.translated_text.trim() || input;
      cacheSet(key, text, 60 * 60 * 1000);
    }
    out.push(text);
  }
  return { texts: out, model: "mayura:v1" };
});
