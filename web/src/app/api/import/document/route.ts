import { MAX_DOCUMENT, readDocument, startDocument } from "@/lib/server/documents";
import { jobRoute, uploadRoute } from "@/lib/server/http";

export const POST = uploadRoute("document", 12, MAX_DOCUMENT, startDocument);
export const GET = jobRoute("document-job", 90, readDocument);
