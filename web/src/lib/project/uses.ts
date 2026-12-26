import type { Project } from "./schema.ts";

/** Every recording a project can still play: the timeline, other versions and take histories. */
export const assetsInUse = (p: Pick<Project, "clips" | "takes" | "variations">): Set<string> =>
  new Set([...p.clips, ...p.variations.flatMap((v) => v.scene.clips)].flatMap((c) => c.assetId ?? []).concat(p.takes.map((t) => t.assetId)));
