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
  const one = async (input: string): Promise<string> => {
    const key = `tr:${hashRequest({ input, target })}`;
    const known = cacheGet<string>(key);
    if (known) return known;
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
    const text = res.translated_text.trim() || input;
    cacheSet(key, text, 60 * 60 * 1000);
    return text;
  };
  // Five at a time, and a repeated line is asked for once.
  const wanted = [...new Set(texts)];
  const done = new Map<string, string>();
  for (let i = 0; i < wanted.length; i += 5) {
    await Promise.all(wanted.slice(i, i + 5).map(async (t) => done.set(t, await one(t))));
  }
  return { texts: texts.map((t) => done.get(t)!), model: "mayura:v1" };
});
