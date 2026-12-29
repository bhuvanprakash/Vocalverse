import { z } from "zod";
import { DOCUMENT_LANGUAGES, type DocumentPage, type DocumentState } from "../project/source";
import { UPLOAD_LIMIT } from "../api";
import { sarvam, SarvamError } from "./sarvam";

export const MAX_DOCUMENT = UPLOAD_LIMIT;
const PRODUCT = "Document AI";

/** What a file really is, from its first bytes. The name and the declared type prove nothing. */
export function kindOf(bytes: Uint8Array): { type: string; ext: string } | null {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return { type: "application/pdf", ext: "pdf" };
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { type: "image/png", ext: "png" };
  if (starts(0xff, 0xd8, 0xff)) return { type: "image/jpeg", ext: "jpg" };
  return null;
}

/** Hands one file to Sarvam Document AI. Nothing is written to our disk, and the file's own name is not sent on. */
export async function startDocument(form: FormData, signal: AbortSignal): Promise<{ job: string }> {
  const file = form.get("file");
  if (!(file instanceof Blob) || !file.size) throw new SarvamError("Choose a PDF, PNG or JPEG first.", 400);
  if (file.size > MAX_DOCUMENT) throw new SarvamError("That file is over 4.3 MB.", 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = kindOf(bytes);
  if (!kind) throw new SarvamError("That file is not a PDF, PNG or JPEG inside, whatever its name says.", 415);
  const language = String(form.get("language") ?? "indic");
  if (!DOCUMENT_LANGUAGES.some((l) => l.value === language)) throw new SarvamError("Document AI does not read that language here.", 400);
  const writing = z.enum(["printed", "handwritten", "mixed"]).catch("mixed").parse(form.get("writing"));
  const attempt = String(form.get("attempt") ?? "");
  const out = new FormData();
  out.append("file", new Blob([bytes], { type: kind.type }), `page.${kind.ext}`);
  out.append("language", language);
  out.append("content_type", writing);
  out.append("output_format", "json");
  const made = await sarvam<{ job_id?: string }>(PRODUCT, "/doc-ai/v1/job/parse", out, {
    timeoutMs: 60_000, signal,
    // A retry after a dropped connection finds the same job instead of paying for the pages twice.
    headers: /^[A-Za-z0-9-]{8,64}$/.test(attempt) ? { "Idempotency-Key": attempt } : undefined,
  });
  if (!made.job_id) throw new SarvamError("Document AI did not return a job.", 502);
  return { job: made.job_id };
}

const Status = z.object({
  status: z.string(),
  usage: z.object({ pages_total: z.number().catch(0), pages_processed: z.number().catch(0), pages_failed: z.number().catch(0) }).partial().nullish(),
  documents: z.array(z.object({ error: z.object({ code: z.string().optional(), message: z.string().optional() }).nullish() })).nullish(),
});
const Results = z.object({
  documents: z.array(z.object({
    pages: z.array(z.object({
      page_num: z.number(),
      status: z.string().nullish(),
      blocks: z.array(z.object({
        text: z.string().nullish(), layout_tag: z.string().nullish(), reading_order: z.number().nullish(),
        bbox_norm: z.array(z.number()).nullish().catch(null),
      })).nullish(),
    })).nullish(),
    warnings: z.array(z.unknown()).nullish(),
  })),
});

/** Tables arrive as HTML. The words are wanted, never the markup. */
export const plainText = (s: string) =>
  s.replace(/<\/(?:tr|p|div|h\d|li)>|<br\s*\/?>/gi, "\n").replace(/<\/t[dh]>/gi, " ").replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " })[e]!)
    .replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").trim();

export async function readDocument(job: string, signal: AbortSignal): Promise<DocumentState> {
  const now = Status.parse(await sarvam<unknown>(PRODUCT, `/doc-ai/v1/job/${job}/status`, null, { method: "GET", signal }));
  const done = now.usage?.pages_processed ?? 0, total = now.usage?.pages_total ?? 0;
  if (now.status === "failed" || now.status === "rejected") {
    const why = now.documents?.[0]?.error?.message;
    throw new SarvamError(`Document AI could not read this file${why ? `: ${why.slice(0, 200)}` : "."}`, 422);
  }
  if (now.status !== "completed" && now.status !== "partially_completed") return { state: "reading", done, total };
  const got = Results.parse(await sarvam<unknown>(PRODUCT, `/doc-ai/v1/job/${job}/results`, null, { method: "GET", signal, timeoutMs: 40_000 }));
  const pages: DocumentPage[] = got.documents.flatMap((d) => d.pages ?? []).map((p) => ({
    page: p.page_num,
    failed: Boolean(p.status && !/success|complete|ok/i.test(p.status)),
    blocks: (p.blocks ?? [])
      .map((b, i) => ({ text: plainText(b.text ?? "").slice(0, 6000), tag: b.layout_tag ?? "paragraph", box: b.bbox_norm?.length === 4 ? (b.bbox_norm as [number, number, number, number]) : null, order: b.reading_order ?? i }))
      .filter((b) => b.text).sort((a, b) => a.order - b.order).map(({ order: _, ...b }) => b),
  }));
  return { state: "done", pages, failed: now.usage?.pages_failed ?? 0 };
}
