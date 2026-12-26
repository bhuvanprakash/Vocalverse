import { voicesFor } from "./cast";

export interface Pick { speaker: string; why: string }
/** Words in a description that a published recording style answers to. Used without live access. */
const HINTS: [RegExp, RegExp, string][] = [
  [/announc|official|serious|professional|formal|bureaucrat|calm/i, /news|documentary|ivr|customer/i, "Recorded in a formal style"],
  [/kid|child|young|small|pigeon|cute|squeak/i, /kids/i, "Recorded for children's content"],
  [/scary|horror|sinister|villain|threat|mysteri|ghost/i, /suspense|latenight/i, "Recorded in a suspense style"],
  [/calm|gentle|soft|sooth|kind|sleep|shy/i, /latenight|romantic|devotional|therapist|recovery|companion/i, "Recorded in a soft style"],
  [/dramatic|proud|hero|loud|over.?confident|villain|star|diva/i, /character|dramatic|sports|ads/i, "Recorded in a big style"],
  [/tired|old|exhaust|grump|worker|driver|uncle|aunt|neighbou?r/i, /conversation|character/i, "Recorded in an everyday speaking style"],
  [/story|narrat|tell/i, /stories|documentary|narration|audiobook/i, "Recorded for narration"],
];

/** Matches a description to each voice's published style. It has not heard anything, and says so. */
export function castOffline(character: string, language: string): Pick[] {
  const pool = voicesFor(language);
  const scored = pool.map((v, i) => {
    const hits = HINTS.filter(([said, style]) => said.test(character) && style.test(v.style));
    // "A breaking news anchor" names a published style outright.
    const named = v.style.split(/\W+/).filter((w) => w.length > 2 && new RegExp(`\\b${w}`, "i").test(character)).length;
    return { speaker: v.speaker, score: hits.length + named * 2, why: named ? `Published as “${v.style}”.` : hits[0] ? `${hits[0][2]} (${v.style}).` : `Speaks the language. Style: ${v.style}.`, i };
  });
  return scored.sort((a, b) => b.score - a.score || a.i - b.i).slice(0, 6).map(({ speaker, why }) => ({ speaker, why }));
}

const KEY = "vocalverse-favourite-voices";
export function favourites(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((s) => typeof s === "string") : [];
  } catch {
    return [];
  }
}
export function toggleFavourite(speaker: string): string[] {
  const now = favourites();
  const next = now.includes(speaker) ? now.filter((s) => s !== speaker) : [...now, speaker];
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  return next;
}
