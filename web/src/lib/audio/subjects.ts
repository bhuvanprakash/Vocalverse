import { cooker, heart, horse, sea, wind } from "./more.ts";
import type { Subject, SubjectId } from "./perform.ts";
import { rain } from "./rain.ts";
import { storm } from "./storm.ts";
import { thunder } from "./thunder.ts";
import { train } from "./train.ts";

/** Everybody who can turn into something by themselves. */
export const SOLO = [train, rain, thunder, wind, sea, horse, heart, cooker] as unknown as readonly Subject[];
export const SUBJECTS: readonly Subject[] = [SOLO[0], SOLO[1], SOLO[2], storm as unknown as Subject, ...SOLO.slice(3)];
export const subjectOf = (id: SubjectId) => SUBJECTS.find((s) => s.id === id)!;
export type { SubjectId };
