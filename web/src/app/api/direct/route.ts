import { jsonRoute } from "@/lib/server/http";
import { planDirection } from "@/lib/server/director";
import { DirectRequestSchema } from "@/lib/server/schemas";

export const POST = jsonRoute("direct", 25, DirectRequestSchema, (d) => planDirection(d.command, d.revision + 1, d.genre, d.mix, d.scene));
