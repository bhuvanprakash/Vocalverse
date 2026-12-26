import { z } from "zod";
import { ACTOR_IDS } from "../types.ts";
import { estimate, languageOf, NARRATOR, parseScript, place, scriptToProject, type Script, type ScriptLine } from "./script.ts";
import { clamp, EMOTIONS, LIMIT, MAX_SECONDS, newId, type Emotion, type Project } from "./schema.ts";
import { toText, wordsOf, type Paragraph, type Source } from "./source.ts";
import type { SetChoice } from "./world.ts";
import type { ActorId } from "../types.ts";

/**
 * The shared story format. Every way in (paste, document, voice) becomes this, the storyboard edits this, and only
 * this becomes a project. Models may suggest one; `checkReading` decides what is kept.
 */
export const STORY_VERSION = 1;
export const EVENT_TYPES = ["dialogue", "narration", "vocal_foley", "movement", "silence", "transition"] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export type Mode = "written" | "faithful" | "creative";
export interface StoryCharacter { name: string; object: string; personality: string; body: ActorId | null; speaker: string | null; language: string | null }
export interface StoryEvent {
  id: string;
  type: EventType;
  /** Empty for a silence or a transition. */
  who: string;
  text: string;
  emotion: Emotion | null;
  loop: boolean;
  /** How long a silence lasts, or the pause before anything else. */
  seconds: number;
  /** The paragraph it came from. */
  source: string | null;
  origin: "source" | "adapted" | "added";
  /** The text does not say who this is. A person has to look. */
  unsure: boolean;
}
export interface StoryScene { id: string; title: string; set: SetChoice & { dark: boolean }; events: StoryEvent[] }
export interface Story { version: typeof STORY_VERSION; title: string; mode: Mode; characters: StoryCharacter[]; scenes: StoryScene[]; notes: string[] }

export const SPOKEN: ReadonlySet<EventType> = new Set(["dialogue", "narration", "vocal_foley"]);
export const newEvent = (over: Partial<StoryEvent>): StoryEvent => ({ id: newId("event"), type: "dialogue", who: "", text: "", emotion: null, loop: false, seconds: 0.5, source: null, origin: "added", unsure: false, ...over });
export const character = (name: string, over: Partial<StoryCharacter> = {}): StoryCharacter => ({ name, object: "", personality: "", body: null, speaker: null, language: null, ...over });
export const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Reads the source by rules alone: free, offline, and every word stays as written. */
export function readAsWritten(source: Source): Story {
  const { text, idAt } = toText(source.paragraphs);
  const s = parseScript(text);
  const scenes: StoryScene[] = [];
  s.lines.forEach((l, i) => {
    if (!i || l.set) {
      const set = l.set && i ? l.set : { environment: s.environment, world: s.world, dark: s.dark } as StoryScene["set"];
      scenes.push({ id: newId("scene"), title: i && l.set ? l.set.world?.name || `Scene ${scenes.length + 1}` : s.title, set, events: [] });
    }
    const type: EventType = l.kind === "foley" ? "vocal_foley" : l.role === NARRATOR ? "narration" : "dialogue";
    const from = l.row === undefined ? null : idAt(l.row), own = source.paragraphs.find((p) => p.id === from);
    scenes[scenes.length - 1].events.push(newEvent({ type, who: l.role, text: l.text, emotion: l.emotion, loop: l.loop, seconds: l.pause, source: from, origin: !own || wordsOf(own.text).includes(wordsOf(l.text)) ? "source" : "adapted" }));
  });
  return { version: STORY_VERSION, title: s.title, mode: "written", characters: s.roles.map((r) => character(r.name, { body: r.body, speaker: r.speaker })), scenes, notes: s.notes };
}

/** What Sarvam 105B may answer. `say` and not `text`, because words are checked letter by letter against the source. */
const ReadingSchema = z.object({
  title: z.string().trim().max(200).catch(""),
  characters: z.array(z.object({
    name: z.string().trim().min(1).max(60), object: z.string().trim().max(60).catch(""), personality: z.string().trim().max(200).catch(""), body: z.enum(ACTOR_IDS).nullable().catch(null),
  })).max(40),
  scenes: z.array(z.object({
    title: z.string().trim().max(120).catch(""),
    events: z.array(z.object({
      type: z.enum(EVENT_TYPES), who: z.string().trim().max(60).catch(""), say: z.string().trim().max(2000).catch(""), from: z.string().max(64).nullable().catch(null),
      emotion: z.enum(EMOTIONS).nullable().catch(null), loop: z.boolean().catch(false), seconds: z.number().catch(0.5).transform((n) => clamp(n, 0, 10)),
    })).max(120),
  })).min(1).max(20),
});

/** Speeches past Bulbul's limit become several events. */
const split = (text: string): string[] => (text.length <= 400 ? [text] : (text.match(/[^.!?।]+[.!?।"”']*\s*/g) ?? [text]).flatMap((s) => s.match(/[\s\S]{1,400}/g) ?? []).reduce<string[]>((out, s) => {
  if (out.length && (out[out.length - 1] + s).length <= 400) out[out.length - 1] += s;
  else out.push(s);
  return out;
}, []).map((s) => s.trim()).filter(Boolean));

/**
 * Turns the model's answer into a Story, or says what is wrong with it. In faithful mode every spoken word must be in the
 * paragraph it claims to come from, and a paragraph nobody used is read out as narration, so nothing is invented or lost.
 */
/** What the page itself puts in speech marks. A quoted name or a single odd word is not somebody speaking. */
const spokenIn = (text: string) =>
  [...text.matchAll(/[“"]([^”"]+)[”"]/g)].map((m) => m[1].trim()).filter((q) => /[,.!?।…-]$/.test(q) || q.split(/\s+/).length > 2).map((q) => q.replace(/,$/, ""));
/** Narration that swallowed a quotation, cut back into teller and speaker. A bare "she said" left at the end is dropped. */
function unquote(say: string, quotes: readonly string[]): { text: string; spoken: boolean }[] {
  const q = quotes.find((t) => say.includes(t));
  if (!q) return [{ text: say, spoken: false }];
  const at = say.indexOf(q), tidy = (t: string) => t.replace(/^[\s”",]+|[\s“"]+$/g, "");
  const before = tidy(say.slice(0, at)), after = tidy(say.slice(at + q.length));
  return [...(before ? unquote(before, quotes) : []), { text: q, spoken: true }, ...(after.split(/\s+/).length > 3 ? unquote(after, quotes) : [])];
}

export function checkReading(raw: unknown, paragraphs: readonly Paragraph[], mode: "faithful" | "creative", last: boolean): { value: Story } | { problem: string } {
  const parsed = ReadingSchema.safeParse(raw);
  if (!parsed.success) return { problem: `${parsed.error.issues[0].path.join(".")}: ${parsed.error.issues[0].message}` };
  const r = parsed.data;
  const at = new Map(paragraphs.map((p, i) => [p.id, i]));
  const words = paragraphs.map((p) => wordsOf(p.text));
  const characters = r.characters.filter((c, i, all) => all.findIndex((k) => same(k.name, c.name)) === i).map((c) => character(c.name, c));
  const cast = (name: string, type: EventType) => {
    const wanted = type === "narration" ? NARRATOR : name;
    const known = characters.find((c) => same(c.name, wanted));
    if (known) return known.name;
    characters.push(character(wanted));
    return wanted;
  };
  let stray = "";
  const scenes = r.scenes.map((s) => ({
    title: s.title,
    events: s.events.flatMap((e): StoryEvent[] => {
      let source = e.from !== null && at.has(e.from) ? e.from : null;
      if (e.type === "silence" || e.type === "transition") return [newEvent({ type: e.type, text: e.say, seconds: Math.max(0.3, e.seconds), source, origin: source ? "adapted" : "added" })];
      // Words inside speech marks are what is said; "he said" around them is not, whatever kind of event it was called.
      const quoted = e.type === "narration" ? undefined : e.say.match(/^[^“"]{0,60}[“"]([^”"]{3,})[”"][^“"]{0,40}$/)?.[1];
      if (quoted) e = { ...e, say: quoted, type: e.type === "vocal_foley" ? "dialogue" : e.type, loop: false };
      if (e.type === "dialogue") e = { ...e, say: e.say.replace(/,\s*$/, "") };
      if (!e.say) return [];
      const mine = wordsOf(e.say);
      if (!mine) return [];
      const exact = source !== null && words[at.get(source)!].includes(mine);
      // Right words, wrong paragraph number: the number is what gets corrected.
      if (!exact) { const real = words.findIndex((w) => w.includes(mine)); if (real >= 0 && mine.length > 8) source = paragraphs[real].id; }
      const origin = source === null ? "added" : words[at.get(source)!].includes(mine) ? "source" : "adapted";
      if (mode === "faithful" && ((origin !== "source" && (e.type === "dialogue" || e.type === "narration")) || (origin === "added"))) { stray ||= `“${e.say.slice(0, 80)}” (${e.type}) is not word for word in ${e.from ?? "any paragraph"}`; return []; }
      const quotes = mode === "faithful" && source !== null ? spokenIn(paragraphs[at.get(source)!].text) : [];
      if (e.type === "vocal_foley" && quotes.some((q) => wordsOf(q).includes(mine))) e = { ...e, type: "dialogue", loop: false };
      // The other way round: in a paragraph with speech marks, words outside them are told, not said.
      if (e.type === "dialogue" && quotes.length && exact && ![...paragraphs[at.get(source!)!].text.matchAll(/[“"]([^”"]+)[”"]/g)].some((m) => wordsOf(m[1]).includes(mine))) e = { ...e, type: "narration", who: NARRATOR };
      if (e.type === "narration" && quotes.some((q) => e.say.includes(q))) {
        stray ||= `${source} has words in speech marks, and those must be their own dialogue events, not narration`;
        return unquote(e.say, quotes).flatMap(({ text, spoken }) => split(text).map((t) => newEvent({ type: spoken ? "dialogue" : "narration", who: spoken ? "" : cast(NARRATOR, "narration"), text: t, source, origin: "source", unsure: spoken })));
      }
      const unsure = e.type !== "narration" && (!e.who || e.who === "?");
      const who = unsure ? "" : cast(e.who, e.type);
      return split(e.say).map((text, i) => newEvent({ type: e.type, who, text, emotion: e.emotion, loop: e.type === "vocal_foley" && e.loop, seconds: i ? 0.15 : Math.min(4, e.seconds), source, origin, unsure }));
    }),
  }));
  if (stray && !last) return { problem: `faithful mode must keep the author's own words, but ${stray}` };
  const used = new Set(scenes.flatMap((s) => s.events.flatMap((e) => e.source ?? [])));
  const notes: string[] = [];
  paragraphs.forEach((p, i) => {
    if (used.has(p.id) || p.kind === "heading" || !words[i]) return;
    if (mode === "creative") { notes.push(p.text); return; }
    const who = p.kind === "dialogue" && p.speaker.trim() ? cast(p.speaker.trim(), "dialogue") : cast(NARRATOR, "narration");
    const missed = split(p.text).map((text) => newEvent({ type: who === NARRATOR ? "narration" : "dialogue", who, text, source: p.id, origin: "source" }));
    // Right after the last thing that comes before it in the source.
    let place: { s: number; e: number } = { s: 0, e: 0 };
    scenes.forEach((s, si) => s.events.forEach((e, ei) => { if (e.source !== null && at.get(e.source)! < i) place = { s: si, e: ei + 1 }; }));
    scenes[place.s].events.splice(place.e, 0, ...missed);
  });
  const full = scenes.filter((s) => s.events.some((e) => SPOKEN.has(e.type)));
  if (!full.length) return { problem: "there is nothing to say in it" };
  const told = new Set(full.flatMap((s) => s.events.map((e) => e.who.toLowerCase())));
  return { value: {
    version: STORY_VERSION, title: r.title.slice(0, 80), mode, notes, characters: characters.filter((c) => told.has(c.name.toLowerCase())),
    scenes: full.map((s, i) => ({ id: newId("scene"), title: s.title, set: place(s.title || (i ? "" : r.title), [...new Set(s.events.map((e) => e.who))].join(" "), s.events.map((e) => e.text).join("\n")), events: s.events })),
  } };
}

/** The approved paragraphs in requests small enough to come back whole. */
export function parts(list: readonly Paragraph[], most = 3200): Paragraph[][] {
  const out: Paragraph[][] = [];
  let size = 0;
  for (const p of list.filter((q) => !q.off && q.text.trim())) {
    if (!out.length || size + p.text.length > most) { out.push([]); size = 0; }
    out[out.length - 1].push(p);
    size += p.text.length;
  }
  return out;
}
/** A later part of the same story: one cast, and a scene that was cut in half is whole again. */
export function join(a: Story, b: Story): Story {
  const name = (n: string) => a.characters.find((c) => same(c.name, n))?.name ?? n;
  const scenes = b.scenes.map((s) => ({ ...s, events: s.events.map((e) => ({ ...e, who: name(e.who) })) }));
  const [first, ...rest] = scenes, end = a.scenes[a.scenes.length - 1];
  const goesOn = !first.title || same(first.title, end.title);
  return {
    ...a, title: a.title || b.title, notes: [...a.notes, ...b.notes], characters: [...a.characters, ...b.characters.filter((c) => !a.characters.some((k) => same(k.name, c.name)))],
    scenes: goesOn ? [...a.scenes.slice(0, -1), { ...end, events: [...end.events, ...first.events] }, ...rest] : [...a.scenes, ...scenes],
  };
}

const goes = (text: string) => (/\bleft\b|बाएँ|बाईं/i.test(text) ? -6 : /\bright\b|दाएँ|दाईं/i.test(text) ? 6 : /\b(?:leaves?|exits?|away|out)\b/i.test(text) ? 8 : 0);

/** What will be performed, in order: movements and silences fold into the lines beside them. */
export function toScript(s: Story): Script {
  const lines: ScriptLine[] = [];
  s.scenes.forEach((scene, n) => {
    let wait = 0, opened = false;
    const walking = new Map<string, number>();
    for (const e of scene.events) {
      if (e.type === "silence" || e.type === "transition") { wait += e.seconds; continue; }
      if (e.type === "movement") { walking.set(e.who, goes(e.text)); continue; }
      const moveTo = walking.get(e.who);
      if (!e.loop) walking.delete(e.who);
      lines.push({
        role: e.who || NARRATOR, text: e.text.trim(), kind: e.type === "vocal_foley" ? "foley" : "dialogue", loop: e.loop, emotion: e.emotion, pause: e.seconds + (e.loop ? 0 : wait), source: e.source, origin: e.origin,
        ...(moveTo === undefined || e.loop ? {} : { moveTo }), ...(n && !opened ? { set: scene.set } : {}),
      });
      opened = true;
      if (!e.loop) wait = 0;
    }
  });
  const used = new Set(lines.map((l) => l.role));
  const { environment, world, dark } = s.scenes[0].set;
  return {
    title: s.title.trim() || "Untitled story", environment, world, dark, notes: s.notes, lines,
    roles: [...used].map((name) => { const c = s.characters.find((k) => k.name === name) ?? character(name); return { name, body: c.body, speaker: c.speaker, object: c.object, personality: c.personality, ...(c.language ? { language: c.language } : {}) }; }),
  };
}

export function storyToProject(s: Story, source: Source): Project {
  return { ...scriptToProject(toScript(s)), source: { from: source.from, mode: s.mode, paragraphs: source.paragraphs.filter((p) => !p.off).map(({ id, page, text }) => ({ id, page, text })) } };
}

/** What it will take, and everything that stops it from being built. */
export function survey(s: Story) {
  const script = toScript(s), cost = estimate(script);
  const languages = [...new Set(script.lines.filter((l) => l.kind === "dialogue").map((l) => script.roles.find((r) => r.name === l.role)?.language ?? languageOf(l.text)))];
  const events = s.scenes.flatMap((c) => c.events), problems: string[] = [];
  if (!s.title.trim()) problems.push("Give it a title.");
  if (!script.lines.length) problems.push("There is nothing to perform yet.");
  if (script.lines.some((l) => !l.text)) problems.push("One of the lines is empty.");
  if (script.roles.length > LIMIT.performers) problems.push(`A project holds ${LIMIT.performers} performers and this has ${script.roles.length}. Merge some, or remove a scene.`);
  if (script.lines.length > LIMIT.clips) problems.push(`A project holds ${LIMIT.clips} lines and this has ${script.lines.length}. Remove a scene.`);
  if (cost.seconds > MAX_SECONDS) problems.push(`A project can be ${MAX_SECONDS / 60} minutes long and this is about ${Math.ceil(cost.seconds / 60)}. Remove a scene, and make it as its own project.`);
  return { ...cost, languages, performers: script.roles.length, unsure: events.filter((e) => e.unsure).length, added: events.filter((e) => e.origin === "added").length, adapted: events.filter((e) => e.origin === "adapted").length, problems };
}

// Edits. Each returns a new story, and none touches the source.
export const mapEvents = (s: Story, f: (e: StoryEvent) => StoryEvent | null): Story => ({ ...s, scenes: s.scenes.map((c) => ({ ...c, events: c.events.flatMap((e) => f(e) ?? []) })).filter((c) => c.events.length) });
export const patchEvent = (s: Story, id: string, change: Partial<StoryEvent>): Story => mapEvents(s, (e) => (e.id === id ? { ...e, ...change } : e));
export const mergeCharacters = (s: Story, from: string, into: string): Story =>
  ({ ...mapEvents(s, (e) => (e.who === from ? { ...e, who: into } : e)), characters: s.characters.filter((c) => c.name !== from) });
export const renameCharacter = (s: Story, from: string, to: string): Story =>
  (!to.trim() || s.characters.some((c) => c.name !== from && same(c.name, to)) ? s : { ...mapEvents(s, (e) => (e.who === from ? { ...e, who: to } : e)), characters: s.characters.map((c) => (c.name === from ? { ...c, name: to } : c)) });
export function splitScene(s: Story, eventId: string): Story {
  return { ...s, scenes: s.scenes.flatMap((c) => {
    const at = c.events.findIndex((e) => e.id === eventId);
    return at < 1 ? [c] : [{ ...c, events: c.events.slice(0, at) }, { ...c, id: newId("scene"), title: `${c.title}, later`, events: c.events.slice(at) }];
  }) };
}
export function moveScene(s: Story, id: string, by: -1 | 1): Story {
  const from = s.scenes.findIndex((c) => c.id === id), to = from + by;
  if (from < 0 || to < 0 || to >= s.scenes.length) return s;
  const scenes = [...s.scenes];
  [scenes[from], scenes[to]] = [scenes[to], scenes[from]];
  return { ...s, scenes };
}
export const insertAfter = (s: Story, id: string, e: StoryEvent): Story => ({ ...s, scenes: s.scenes.map((c) => ({ ...c, events: c.events.flatMap((k) => (k.id === id ? [k, e] : [k])) })) });
