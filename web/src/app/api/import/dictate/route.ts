import { forgetDictation, MAX_RECORDING, readDictation, startDictation } from "@/lib/server/dictate";
import { jobRoute, uploadRoute } from "@/lib/server/http";

export const POST = uploadRoute("dictate", 8, MAX_RECORDING, startDictation);
export const GET = jobRoute("dictate-job", 40, readDictation);
export const DELETE = jobRoute("dictate-forget", 20, forgetDictation);
