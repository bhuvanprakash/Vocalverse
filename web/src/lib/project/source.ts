import { newId, type Project } from "./schema.ts";

/** Codes Document AI takes. Its default reads Indian scripts; English pages do better when named. */
export const DOCUMENT_LANGUAGES = [
  { value: "indic", label: "Not sure, or mixed" }, { value: "hi-IN", label: "Hindi" }, { value: "en-IN", label: "English" }, { value: "bn-IN", label: "Bengali" }, { value: "gu-IN", label: "Gujarati" },
  { value: "kn-IN", label: "Kannada" }, { value: "ml-IN", label: "Malayalam" }, { value: "mr-IN", label: "Marathi" }, { value: "od-IN", label: "Odia" }, { value: "pa-IN", label: "Punjabi" },
  { value: "ta-IN", label: "Tamil" }, { value: "te-IN", label: "Telugu" },
];
export type Box = [number, number, number, number];
export interface DocumentPage { page: number; failed: boolean; blocks: { text: string; tag: string; box: Box | null }[] }
export type DocumentState = { state: "reading"; done: number; total: number } | { state: "done"; pages: DocumentPage[]; failed: number };
export type DictationState =
  | { state: "reading" }
  | { state: "done"; text: string; transcript: string; language: string | null; corrections: { heard: string; wrote: string }[]; /** Dictate could not tidy it, so this is what was heard. */ raw: boolean };

/** One piece of the story as the user approved it. Everything made later points back to its id. */
export interface Paragraph {
  id: string;
  page: number | null;
  text: string;
  kind: "text" | "dialogue" | "direction" | "heading";
  speaker: string;
  /** Left out of the story, but still there to bring back. */
  off: boolean;
  box: Box | null;
}
export interface Source { from: "paste" | "document" | "voice"; paragraphs: Paragraph[] }

/** Longest piece handed on as one paragraph, so any one fits in a single request. */
const LONGEST = 1500;
const pieces = (text: string) =>
  text.length <= LONGEST ? [text] : (text.match(/[^.!?।]+[.!?।"”']*\s*|[.!?।]+/g) ?? [text]).flatMap((s) => s.match(/[\s\S]{1,1500}/g) ?? []).reduce<string[]>((out, s) => {
    if (out.length && (out[out.length - 1] + s).length <= LONGEST) out[out.length - 1] += s;
    else out.push(s);
    return out;
  }, []).map((s) => s.trim());

export const paragraph = (text: string, more: Partial<Paragraph> = {}): Paragraph => ({ id: newId("p"), page: null, text, kind: "text", speaker: "", off: false, box: null, ...more });
export const toParagraphs = (text: string): Paragraph[] => text.replace(/\r\n?/g, "\n").split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean).flatMap(pieces).map((s) => paragraph(s));

/** Page numbers and running heads are printed on the page but are not the story. They start switched off, not deleted. */
const FURNITURE = /page-?number|header|footer|watermark|stamp/i;
const PAGE_NUMBER = /^[-–—\s]*(?:page\s*)?\d{1,3}[-–—.\s]*$/i;
/** Printed pages come back block by block. A handwritten page comes back as one block, so its blank lines are what divides it. */
export const fromPages = (pages: DocumentPage[], pageOffset = 0): Paragraph[] =>
  pages.flatMap((p) => p.blocks.filter((b) => !/^image$/i.test(b.tag)).flatMap((b) => {
    const list = toParagraphs(b.text);
    return list.map((q) => ({
      ...q, page: p.page + pageOffset, box: list.length === 1 ? b.box : null, kind: /title|heading/i.test(b.tag) ? "heading" as const : "text" as const, off: FURNITURE.test(b.tag) || PAGE_NUMBER.test(q.text),
    }));
  }));

/** The approved paragraphs as one script, and which paragraph each row of it came from. */
export function toText(list: readonly Paragraph[]): { text: string; idAt: (row: number) => string | null } {
  const rows: string[] = [], ids: string[] = [];
  for (const p of list) {
    if (p.off || !p.text.trim()) continue;
    const text = p.text.trim();
    const said = p.kind === "heading" ? `SCENE: ${text.replace(/\n+/g, " ")}` : p.kind === "direction" ? `[${text.replace(/\n+/g, " ")}]` : p.kind === "dialogue" && p.speaker.trim() ? `${p.speaker.trim()}: ${text.replace(/\n+/g, " ")}` : text;
    for (const row of [...said.split("\n"), ""]) { rows.push(row); ids.push(p.id); }
  }
  return { text: rows.join("\n").trimEnd(), idAt: (row) => ids[row] ?? null };
}

/** Text compared by its words alone, so quotes, commas and capitals never decide anything. */
export const wordsOf = (s: string) => s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "");

/** What correcting one paragraph does to the lines made from it, before anything is done. */
export function sourceEdit(p: Project, paragraphId: string, text: string): { changes: { clipId: string; text: string }[]; unclear: string[]; project: Project } {
  const was = p.source?.paragraphs.find((q) => q.id === paragraphId)?.text ?? "";
  let head = 0, tail = 0;
  while (head < was.length && head < text.length && was[head] === text[head]) head += 1;
  while (tail < was.length - head && tail < text.length - head && was[was.length - 1 - tail] === text[text.length - 1 - tail]) tail += 1;
  const from = head, to = was.length - tail, put = text.slice(head, text.length - tail);
  const changes: { clipId: string; text: string }[] = [], unclear: string[] = [];
  if (was !== text) for (const c of p.clips.filter((k) => k.source === paragraphId)) {
    const at = was.indexOf(c.text);
    // Reworded lines and sounds have no exact place in the paragraph, so only a person can say what they should become.
    if (at < 0) { if (!wordsOf(text).includes(wordsOf(c.text))) unclear.push(c.id); continue; }
    const end = at + c.text.length;
    if (to < at || from > end || (from === to && (from === at || from === end) && /^\s|\s$/.test(put))) continue;
    if (from >= at && to <= end) changes.push({ clipId: c.id, text: (c.text.slice(0, from - at) + put + c.text.slice(to - at)).trim() });
    else unclear.push(c.id);
  }
  const said = new Map(changes.filter((c) => c.text).map((c) => [c.clipId, c.text]));
  return {
    changes, unclear: [...unclear, ...changes.filter((c) => !c.text).map((c) => c.clipId)],
    project: {
      ...p, source: p.source && { ...p.source, paragraphs: p.source.paragraphs.map((q) => (q.id === paragraphId ? { ...q, text } : q)) },
      clips: p.clips.map((c) => (said.has(c.id) ? { ...c, text: said.get(c.id)!, original: null, stale: Boolean(c.assetId) } : c)),
    },
  };
}
