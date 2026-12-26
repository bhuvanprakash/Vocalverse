import checks from "@content/product-check.json";
import { healthReport, liveBlocked, usageReport } from "./sarvam";

type State = "available" | "configured" | "checked" | "verified" | "unavailable" | "disabled";
const PRODUCTS = [
  { product: "Bulbul", does: "Every voice and every vocal sound", operation: "POST /text-to-speech", module: "lib/server/bulbul.ts" },
  { product: "Sarvam 105B", does: "Reads stories, writes scenes, understands directions, suggests casting", operation: "POST /v1/chat/completions", module: "lib/server/sarvam.ts" },
  { product: "Document AI", does: "Reads printed and handwritten pages", operation: "POST /doc-ai/v1/job/parse", module: "lib/server/documents.ts" },
  { product: "Dictate", does: "Turns a spoken story into clean text", operation: "POST /v2/dictate and /v2/dictate/jobs", module: "lib/server/dictate.ts" },
  { product: "Saaras", does: "Hears short spoken directions", operation: "POST /speech-to-text", module: "lib/server/saaras.ts" },
  { product: "Mayura", does: "Translates the lines for a version in another language", operation: "POST /translate", module: "app/api/translate/route.ts" },
  { product: "Sarvam Prism", does: "Decides between a few options: a delivery, or who a line belongs to", operation: "POST /v2/systemone", module: "lib/server/sarvam.ts" },
  { product: "Dubbing", does: "Not connected. It costs ₹40 a minute for each language and copies voices unless told not to", operation: null, module: null },
] as const;

/** The last time tools/check-products.ts gave each product a real job and got a sensible answer. */
const CHECKS: Record<string, { at: string; did: string } | undefined> = checks;

/** What each Sarvam product is doing for this server, without its key or any of its replies. */
export function integrations() {
  const blocked = liveBlocked();
  const health = healthReport(), { byProduct, since, calls, budget } = usageReport();
  return {
    since: new Date(since).toISOString(), calls, budget,
    products: PRODUCTS.map((p) => {
      const h = health[p.product];
      const state: State = !p.module ? "unavailable" : process.env.ENABLE_LIVE !== "true" ? "disabled" : blocked ? "available" : h?.failed ? "unavailable" : h?.ok ? "verified" : CHECKS[p.product] ? "checked" : "configured";
      return { ...p, state, check: CHECKS[p.product] ?? null, lastOk: h?.ok ?? null, lastFailed: h?.failed ?? null, calls: byProduct[p.product] ?? 0 };
    }),
  };
}
