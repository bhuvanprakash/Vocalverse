"use client";

import React, { useMemo, useState } from "react";
import { Button, Field, inputClass, LANGUAGE_NAMES, LANGUAGE_OPTIONS, Select } from "@/lib/components/ui";
import { firstVoice, VOICE_LIBRARY, voicesFor } from "@/lib/project/cast";
import { EMOTIONS } from "@/lib/project/schema";
import { languageOf, NARRATOR } from "@/lib/project/script";
import { wordsOf, type Source } from "@/lib/project/source";
import { character, EVENT_TYPES, insertAfter, mapEvents, mergeCharacters, moveScene, newEvent, patchEvent, renameCharacter, same, splitScene, SPOKEN, survey, toScript, type EventType, type Story, type StoryCharacter } from "@/lib/project/story";
import { GLASS } from "./Room";
import { placeOf, SetPicker } from "./SetPicker";

const TYPES: Record<EventType, string> = { dialogue: "Dialogue", narration: "Narration", vocal_foley: "Sound", movement: "Movement", silence: "Silence", transition: "Transition" };
/** One each, so a voice can be followed down the page. */
const INK = ["#FFCA58", "#54D6A5", "#B9A1FF", "#FF8B92", "#7CC7FF", "#F6A15B", "#E8A0D8", "#B7D36B"];
const inkOf = (names: string[], who: string) => INK[Math.max(0, names.indexOf(who)) % INK.length];
const ORIGIN = { source: "", adapted: "Reworded", added: "Added" } as const;

/** Everything that will be performed, editable, before a single voice is paid for. */
export function Storyboard({ story: s, source, by, onChange, onBuild, onBack }: { story: Story; source: Source; by: string; onChange: (s: Story) => void; onBuild: () => void; onBack: () => void }) {
  const [compare, setCompare] = useState(false);
  const [near, setNear] = useState<string | null>(null);
  const [newcomer, setNewcomer] = useState("");
  const cost = useMemo(() => survey(s), [s]);
  // The order they are heard in is the order they are cast in, so what is shown here is what gets built.
  const order = useMemo(() => toScript(s).roles.map((r) => r.name), [s]);
  const names = s.characters.map((c) => c.name);
  const cast = (name: string, change: Partial<StoryCharacter>) => onChange({ ...s, characters: s.characters.map((c) => (c.name === name ? { ...c, ...change } : c)) });
  const events = s.scenes.flatMap((c) => c.events);
  const spokenBy = (name: string) => events.filter((e) => e.who === name);
  const add = (after: string, type: EventType) => onChange(insertAfter(s, after, newEvent({ type, who: type === "narration" ? NARRATOR : type === "silence" ? "" : events.find((e) => e.id === after)?.who || names[0] || NARRATOR, text: "", seconds: type === "silence" ? 1.5 : 0.5 })));
  let n = 0;

  return (
    <section aria-label="Script" className="space-y-5">
      <h1 className="sr-only">Check the story</h1>
      <div className={`${GLASS} p-4 sm:p-6`}>
        <input aria-label="Title" className="w-full bg-transparent font-display text-2xl font-extrabold focus:outline-none sm:text-5xl" value={s.title} maxLength={80} placeholder="Untitled story" onChange={(e) => onChange({ ...s, title: e.target.value })} />
        <p className="max-w-2xl text-sm text-[#FFF1D6]/75">
          {s.mode === "written" ? "Read by rules, in the author's own words." : s.mode === "faithful" ? `Read by ${by}. Every spoken line was checked against your text, word for word.` : `Adapted by ${by}. Anything reworded or added says so.`}{" "}
          {s.scenes.length > 1 ? `${s.scenes.length} scenes. ` : ""}About {Math.round(cost.seconds)} seconds, {cost.performers} {cost.performers === 1 ? "voice" : "voices"}{cost.languages.length ? `, in ${cost.languages.map((l) => LANGUAGE_NAMES[l] ?? l).join(" and ")}` : ""}.
        </p>
        {cost.unsure > 0 && <p role="alert" className="mt-2 text-sm font-bold text-[#FFCA58]">{cost.unsure} {cost.unsure === 1 ? "line does" : "lines do"} not make clear who is speaking. Choose for each.</p>}
        <Button className="mt-3" on={compare} onClick={() => setCompare(!compare)}>Compare with the original</Button>
      </div>

      <div className={`${GLASS} p-4 sm:p-6`}>
        <h2 className="mb-3 font-display text-2xl font-bold">Cast</h2>
        <ul className="space-y-2">
          {s.characters.map((c, i) => {
            const lines = spokenBy(c.name);
            const language = c.language ?? languageOf(lines.find((l) => l.type !== "vocal_foley")?.text ?? lines[0]?.text ?? "");
            const pool = voicesFor(language), speaker = c.speaker ?? firstVoice(c.body, language, Math.max(0, order.indexOf(c.name)));
            const list = pool.some((v) => v.speaker === speaker) ? pool : [...VOICE_LIBRARY.filter((v) => v.speaker === speaker), ...pool];
            return (
              <li key={i} className={`grid grid-cols-2 gap-2 border-l-4 pl-3 sm:grid-cols-[1.2fr_1.6fr_1fr_1fr] ${lines.length ? "" : "opacity-60"}`} style={{ borderColor: inkOf(names, c.name) }}>
                <NameBox name={c.name} label={`Name of role ${i + 1}`} onName={(to) => onChange(renameCharacter(s, c.name, to))} />
                <Select aria-label={`Voice of ${c.name}`} value={speaker} options={list.map((v) => ({ value: v.speaker, label: `${v.name}, ${v.style}${pool.includes(v) ? "" : ` (does not speak ${LANGUAGE_NAMES[language] ?? language})`}` }))} onChange={(v) => cast(c.name, { speaker: v })} />
                <Select aria-label={`Language of ${c.name}`} value={language} options={LANGUAGE_OPTIONS} onChange={(l) => cast(c.name, { language: l })} />
                {lines.length
                  ? <Select aria-label={`Merge ${c.name} into`} value="" options={[{ value: "", label: "Same person as…" }, ...names.filter((k) => k !== c.name).map((k) => ({ value: k, label: k }))]} onChange={(into) => into && onChange(mergeCharacters(s, c.name, into))} />
                  : <Button tone="quiet" onClick={() => onChange({ ...s, characters: s.characters.filter((k) => k !== c) })}>Remove, no lines</Button>}
              </li>
            );
          })}
        </ul>
        <form className="mt-2 flex max-w-sm gap-2" onSubmit={(e) => { e.preventDefault(); const name = newcomer.trim(); if (name && !names.some((k) => same(k, name))) onChange({ ...s, characters: [...s.characters, character(name)] }); setNewcomer(""); }}>
          <input aria-label="New character" placeholder="Another character" className={inputClass} maxLength={60} value={newcomer} onChange={(e) => setNewcomer(e.target.value)} />
          <Button type="submit" disabled={!newcomer.trim()}>Add</Button>
        </form>
      </div>

      <div className={compare ? "grid gap-5 lg:grid-cols-[2fr_3fr]" : ""}>
        {compare && <Original source={source} story={s} near={near} onNear={setNear} />}
        <div className="space-y-8">
          {s.scenes.map((scene, k) => (
            <section key={scene.id} aria-label={`Scene ${k + 1}`} className={`${GLASS} overflow-hidden`}>
              <div className="relative isolate flex flex-wrap items-end gap-2 p-4 pt-24 sm:px-6">
                <img src={`/sets/${placeOf(scene.set).replaceAll(" ", "-")}.jpg`} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" /><span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-[#0E1020] via-[#0E1020]/70 to-transparent" />
                <div className="min-w-48 flex-1"><Field label={`Scene ${k + 1}`}><input className={inputClass} maxLength={120} value={scene.title} onChange={(e) => onChange({ ...s, scenes: s.scenes.map((c) => (c === scene ? { ...c, title: e.target.value } : c)) })} /></Field></div>
                <div className="w-44"><SetPicker value={scene.set} story={[scene.title, ...scene.events.map((e) => e.text)].join("\n")} onChange={(set) => onChange({ ...s, scenes: s.scenes.map((c) => (c === scene ? { ...c, set: { ...c.set, ...set } as typeof c.set } : c)) })} /></div>
                {s.scenes.length > 1 && <>
                  <Button aria-label={`Move scene ${k + 1} earlier`} disabled={!k} onClick={() => onChange(moveScene(s, scene.id, -1))}>Earlier</Button>
                  <Button aria-label={`Move scene ${k + 1} later`} disabled={k === s.scenes.length - 1} onClick={() => onChange(moveScene(s, scene.id, 1))}>Later</Button>
                  <Button tone="danger" aria-label={`Remove scene ${k + 1}`} onClick={() => onChange({ ...s, scenes: s.scenes.filter((c) => c !== scene) })}>Remove</Button>
                </>}
              </div>
              <ol className="space-y-4 p-4 sm:p-6">
                {scene.events.map((e, i) => {
                  const number = (n += 1), quiet = e.type === "silence" || e.type === "transition";
                  return (
                    <li key={e.id} onFocus={() => setNear(e.source)} onMouseEnter={() => compare && setNear(e.source)} className={`border-l-4 pl-3 ${e.unsure ? "border-[#FFCA58]" : compare && near && near === e.source ? "border-[#54D6A5]" : e.origin === "added" ? "border-[#9B78FF]" : "border-transparent"}`}>
                      <div className="grid grid-cols-[9rem_1fr] items-start gap-2 max-sm:grid-cols-1">
                        <div>
                          {quiet && <p className="py-2 text-sm font-bold text-[#FFF1D6]/75">{TYPES[e.type]}</p>}
                          {!quiet && <Select aria-label={`Who says line ${number}`} className={`${inputClass} !font-bold`} style={{ color: inkOf(names, e.who) }} value={e.who} options={[...(e.who ? [] : [{ value: "", label: "Who?" }]), ...names.map((v) => ({ value: v, label: v }))]} onChange={(who) => onChange(patchEvent(s, e.id, { who, unsure: false }))} />}
                        </div>
                        {e.type === "silence"
                          ? <Field label="Seconds of silence"><input type="number" min={0.3} max={10} step={0.1} className={`${inputClass} w-24`} value={e.seconds} onChange={(v) => onChange(patchEvent(s, e.id, { seconds: Math.max(0.3, Math.min(10, Number(v.target.value) || 1)) }))} /></Field>
                          : <textarea aria-label={`Line ${number}`} rows={Math.max(e.type === "dialogue" ? 2 : 1, Math.ceil(e.text.length / (compare ? 45 : 70)))} maxLength={500} className={`${inputClass} [field-sizing:content]`} value={e.text} onChange={(v) => {
                              const text = v.target.value, own = source.paragraphs.find((p) => p.id === e.source);
                              onChange(patchEvent(s, e.id, { text, origin: !own ? "added" : wordsOf(own.text).includes(wordsOf(text)) ? "source" : "adapted" }));
                            }} />}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1 text-xs sm:pl-[9.5rem]">
                        <select aria-label={`Kind of line ${number}`} className="min-h-8 rounded bg-transparent px-1 font-bold text-[#FFF1D6]" value={e.loop ? "bed" : e.type} onChange={(v) => { const t = v.target.value; onChange(patchEvent(s, e.id, t === "bed" ? { type: "vocal_foley", loop: true } : { type: t as EventType, loop: false, ...(t === "narration" && names.includes(NARRATOR) ? { who: NARRATOR } : {}) })); }}>{[...EVENT_TYPES.map((t) => ({ value: t as string, label: TYPES[t] })), { value: "bed", label: "Background" }].map((o) => <option className="bg-[#0E1020]" key={o.value} value={o.value}>{o.label}</option>)}</select>
                        {e.unsure && e.who && <Button tone="main" onClick={() => onChange(patchEvent(s, e.id, { unsure: false }))}>Yes, {e.who} says it</Button>}
                        {ORIGIN[e.origin] && SPOKEN.has(e.type) && <span className={`pr-2 font-bold ${e.origin === "added" ? "text-[#B9A1FF]" : "text-[#54D6A5]"}`}>{e.type === "vocal_foley" && e.origin === "adapted" ? "Sound made from the text" : ORIGIN[e.origin]}</span>}
                        {SPOKEN.has(e.type) && <select aria-label={`Delivery of line ${number}`} className="min-h-8 rounded bg-transparent px-1 text-[#FFF1D6]/80" value={e.emotion ?? ""} onChange={(v) => onChange(patchEvent(s, e.id, { emotion: (v.target.value || null) as typeof e.emotion }))}><option className="bg-[#0E1020]" value="">plain delivery</option>{EMOTIONS.map((m) => <option className="bg-[#0E1020]" key={m}>{m}</option>)}</select>}
                        <select aria-label={`Add after line ${number}`} className="min-h-8 rounded bg-transparent px-1 text-[#FFF1D6]/80" value="" onChange={(v) => v.target.value && add(e.id, v.target.value as EventType)}><option className="bg-[#0E1020]" value="">Add after…</option>{(["dialogue", "narration", "vocal_foley", "silence"] as const).map((t) => <option className="bg-[#0E1020]" key={t} value={t}>{TYPES[t]}</option>)}</select>
                        {i > 0 && <Button tone="quiet" onClick={() => onChange(splitScene(s, e.id))}>Split scene</Button>}
                        <Button tone="quiet" aria-label={`Cut line ${number}`} disabled={events.length < 2} onClick={() => onChange(mapEvents(s, (v) => (v.id === e.id ? null : v)))}>Cut</Button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      </div>
      {s.notes.length > 0 && <div className="border-l-4 border-[#FFCA58] pl-3 text-sm"><p className="font-bold">{s.mode === "creative" ? "In your text, but not in this version" : "Not turned into sound"}</p><ul className="text-[#FFF1D6]/75">{s.notes.map((t, i) => <li key={i}>{t}</li>)}</ul></div>}
      {cost.problems.length > 0 && <ul role="alert" className="text-sm text-[#FF8B92]">{cost.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
      <div className={`${GLASS} sticky bottom-3 z-10 flex flex-wrap items-center gap-x-3 gap-y-2 !bg-[#0E1020]/90 p-3 sm:px-6`}>
        <Button tone="main" className="!min-h-11 !px-5 !text-sm" disabled={cost.problems.length > 0 || events.some((e) => e.unsure)} onClick={onBuild}>Build this scene</Button>
        <Button className="!min-h-11" onClick={onBack}>Back to the script</Button>
        <p className="text-xs text-[#FFF1D6]/75 max-sm:sr-only">Voicing it later takes {cost.requests} Bulbul requests, {cost.characters} characters, and gives about {Math.round(cost.seconds)} seconds. Building it takes none.</p>
      </div>
    </section>
  );
}

/** Renames when you leave the box, so a half-typed name never collides with someone else's. */
function NameBox({ name, label, onName }: { name: string; label: string; onName: (to: string) => void }) {
  const [draft, setDraft] = useState(name), [seen, setSeen] = useState(name);
  if (seen !== name) { setSeen(name); setDraft(name); }
  return <input aria-label={label} className={inputClass} value={draft} maxLength={60} onChange={(e) => setDraft(e.target.value)} onBlur={() => { if (draft.trim() && draft !== name) onName(draft.trim()); setDraft(name); }} />;
}

/** The author's text, bright where it is performed and dim where it is not. */
function Original({ source, story, near, onNear }: { source: Source; story: Story; near: string | null; onNear: (id: string) => void }) {
  const events = story.scenes.flatMap((c) => c.events);
  return (
    <div aria-label="Original text" role="region" className={`${GLASS} space-y-3 p-4 text-sm lg:sticky lg:top-4 lg:max-h-[85dvh] lg:self-start lg:overflow-y-auto`}>
      <h2 className="font-display text-xl font-bold">Your text</h2>
      {source.paragraphs.filter((p) => !p.off).map((p) => {
        const mine = events.filter((e) => e.source === p.id);
        const cuts = mine.map((e) => ({ at: p.text.indexOf(e.text), to: p.text.indexOf(e.text) + e.text.length })).filter((c) => c.at >= 0).sort((a, b) => a.at - b.at);
        const bits: React.ReactNode[] = [];
        let at = 0;
        for (const c of cuts) { if (c.at < at) continue; bits.push(<span key={`g${at}`} className="opacity-50">{p.text.slice(at, c.at)}</span>, <span key={`u${c.at}`}>{p.text.slice(c.at, c.to)}</span>); at = c.to; }
        bits.push(<span key="end" className={cuts.length ? "opacity-50" : ""}>{p.text.slice(at)}</span>);
        return <p key={p.id} onMouseEnter={() => onNear(p.id)} className={`whitespace-pre-wrap border-l-4 pl-3 ${near === p.id ? "border-[#54D6A5]" : "border-transparent"} ${mine.length ? "" : "opacity-50"}`}>{bits}{!mine.length && p.kind !== "heading" && <em className="block text-xs">not performed</em>}</p>;
      })}
    </div>
  );
}
