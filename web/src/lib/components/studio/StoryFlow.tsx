"use client";

import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/lib/components/ui";
import type { Project } from "@/lib/project/schema";
import { EXAMPLE_SCRIPT } from "@/lib/project/script";
import { toParagraphs, type Source } from "@/lib/project/source";
import { join, parts, readAsWritten, storyToProject, survey, type Story } from "@/lib/project/story";
import { setName } from "@/lib/project/world";
import { Backdrop, GLASS, Heading } from "./Room";
import { placeOf } from "./SetPicker";
import { ask, DocumentImport, type Original } from "./DocumentImport";
import { SourceReview } from "./SourceReview";
import { Storyboard } from "./Storyboard";
import { useStep } from "./useStep";
import { VoiceImport, type Heard } from "./VoiceImport";

const DRAFT = "vv-draft";
export interface Draft { source: Source; story: Story | null; by: string }
/** Work not yet built into a project, so closing the tab does not lose an hour of corrections. */
export const readDraft = (): Draft | null => {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT) ?? "null") as Draft | null;
    return d?.source?.paragraphs?.length && (!d.story || d.story.version === 1) ? d : null;
  } catch { return null; }
};
const keep = (d: Draft | null) => { try { if (d) localStorage.setItem(DRAFT, JSON.stringify(d)); else localStorage.removeItem(DRAFT); } catch { /* A full disk only costs the draft. */ } };

/** One road for every story: bring it in, check the text, read it into scenes, change anything, build. */
export function StoryFlow({ way, live, start, onBuild, onBack }: { way: "script" | "document" | "voice"; live: boolean; start?: Draft; onBuild: (p: Project) => void; onBack: () => void }) {
  const [text, setText] = useState("");
  const [source, setSource] = useState<Source | null>(start?.source ?? null);
  const [originals, setOriginals] = useState<Original[]>([]);
  const [heard, setHeard] = useState<Heard | null>(null);
  const [warning, setWarning] = useState("");
  const [story, setStory] = useState<Story | null>(start?.story ?? null);
  const [by, setBy] = useState(start?.by ?? "");
  const [mode, setMode] = useState<"faithful" | "creative">("faithful");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const stop = useRef<AbortController | null>(null), built = useRef(false), urls = useRef<Original[]>([]);
  useEffect(() => () => { stop.current?.abort(); urls.current.forEach((o) => URL.revokeObjectURL(o.url)); }, []);
  useEffect(() => { if (!source) return; const t = setTimeout(() => { if (!built.current) keep({ source, story, by }); }, 400); return () => clearTimeout(t); }, [source, story, by]);

  const given = (): Source => source ?? { from: "paste", paragraphs: toParagraphs(text) };
  const written = (from: Source) => {
    try {
      setStory(readAsWritten(from));
      setSource(from);
      setBy("");
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "That script could not be read.");
    }
  };
  const read = async () => {
    const from = given(), list = parts(from.paragraphs);
    if (!list.length) return setError("There is no story text to read.");
    const signal = (stop.current = new AbortController()).signal;
    setError("");
    try {
      let whole: Story | null = null, who = "";
      for (const [i, part] of list.entries()) {
        setStatus(list.length > 1 ? `Sarvam 105B is reading part ${i + 1} of ${list.length}` : "Sarvam 105B is reading the story");
        const got: { story: Story; by: string } = await ask<{ story: Story; by: string }>("/api/studio/story", {
          method: "POST", signal, headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode, known: whole?.characters.map((c) => c.name) ?? [], paragraphs: part.map(({ id, text, kind, speaker }) => ({ id, text, kind, speaker })) }),
        });
        whole = whole ? join(whole, got.story) : got.story;
        if (got.by.length > who.length) who = got.by;
      }
      setSource(from);
      setStory(whole);
      setBy(who);
    } catch (err) {
      setError(signal.aborted ? "Stopped. Your text is still here." : err instanceof Error ? err.message : "The story could not be read.");
    } finally {
      setStatus("");
    }
  };

  // Files, then the check, then the script. A script that was pasted, or picked up again, has no check to go back to.
  const checks = way !== "script" && !start;
  useStep(2, checks && Boolean(source), () => { stop.current?.abort(); setSource(null); setOriginals([]); setHeard(null); });
  useStep(checks ? 3 : 2, Boolean(source && story), () => {
    setStory(null);
    if (source?.from === "paste") { setText(source.paragraphs.map((p) => p.text).join("\n\n")); setSource(null); }
  });

  const paste = !source;
  // The place behind the page is the one in the story, as soon as there is one.
  const words = useDeferredValue(text);
  const found = useMemo(() => { const from = source ?? { from: "paste" as const, paragraphs: toParagraphs(words) }; try { return from.paragraphs.length ? readAsWritten(from) : null; } catch { return null; } }, [source, words]);
  const set = (story ?? found)?.scenes[0]?.set;
  const room = <Backdrop of={set ? placeOf(set) : { script: "theatre", document: "post office", voice: "forest" }[way]} />;

  if (source && story) return <>{room}<Storyboard story={story} source={source} by={by} onChange={setStory} onBuild={() => { try { onBuild(storyToProject(story, source)); built.current = true; keep(null); } catch (err) { setError(err instanceof Error ? err.message : "That could not be built."); } }} onBack={onBack} /></>;
  if (paste && way === "document") return <>{room}<DocumentImport live={live} onBack={onBack} onSource={(s, o, w) => { urls.current = o; setSource(s); setOriginals(o); setWarning(w); }} /></>;
  if (paste && way === "voice") return <>{room}<VoiceImport live={live} onBack={onBack} onSource={(s, h) => { setSource(s); setHeard(h); }} /></>;

  const ready = paste ? Boolean(text.trim()) : source.paragraphs.some((p) => !p.off && p.text.trim());
  const requests = ready ? parts(given().paragraphs).length : 1;
  const reader = (
    <div className="space-y-4">
      <fieldset disabled={Boolean(status)}>
        <legend className="mb-2 font-display text-xl font-bold">How should it be read?</legend>
        <div className={`grid gap-3 ${paste ? "" : "sm:grid-cols-2"}`}>
          {([["faithful", "Faithful", "Your words, exactly. Sarvam 105B only works out who speaks, where it happens and which sounds are described."], ["creative", "Creative", "It may reword, cut and add. Every change is marked, and your text stays beside it."]] as const).map(([id, name, note]) => (
            <label key={id} className={`flex cursor-pointer gap-3 rounded-md p-3 ${mode === id ? "bg-[#2A2F57]" : "hover:bg-[#2A2F57]/50"}`}>
              <input type="radio" name="mode" className="mt-1 accent-[#FFCA58]" checked={mode === id} onChange={() => setMode(id)} />
              <span><b className="font-display text-lg leading-tight">{name}</b><br /><span className="text-sm text-[#FFF1D6]/75">{note}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {status ? <><p role="status" className="text-sm">{status}</p><Button onClick={() => stop.current?.abort()}>Stop</Button></> : <>
          <Button tone={paste ? "plain" : "main"} className="!min-h-11 !px-4 !text-sm" disabled={!live || !ready} onClick={() => void read()}>Read it with Sarvam 105B</Button>
          <Button tone={paste ? "main" : "plain"} className="!min-h-11 !px-4 !text-sm" disabled={!ready} onClick={() => written(given())}>{paste ? "Read the script" : "Read it as written, free"}</Button>
        </>}
      </div>
      <p className="max-w-2xl text-xs leading-relaxed text-[#FFF1D6]/75">{live ? `Sarvam 105B takes ${requests} ${requests === 1 ? "request" : "requests"} for this text.` : "Sarvam 105B is off on this server."} Reading by rules is free: it understands “NAME: line” and screenplay layout, and reads everything else as narration. Neither makes any audio.</p>
    </div>
  );

  if (!paste) return <>{room}<SourceReview source={source} originals={originals} heard={heard} warning={warning} onChange={setSource} onBack={onBack}>{reader}</SourceReview></>;
  const cast = found?.characters.map((c) => c.name) ?? [], size = found ? survey(found) : null;
  return (
    <form onSubmit={(e) => { e.preventDefault(); written(given()); }}>
      {room}
      <Heading title="Put the script on the table" onBack={onBack}>Dialogue, a screenplay or plain prose. A sound&apos;s name on its own, like RAIN, becomes a performer who makes that sound.</Heading>
      <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
        <textarea aria-label="Paste a script" rows={18} maxLength={40_000} value={text} onChange={(e) => setText(e.target.value)} placeholder={EXAMPLE_SCRIPT} className="min-h-[34rem] w-full resize-y rounded-sm bg-[#FFF1D6] px-6 py-8 font-serif text-lg leading-relaxed text-[#15172B] shadow-2xl placeholder:text-[#15172B]/55 focus:outline-[3px] focus:outline-offset-4 focus:outline-[#FFCA58] max-sm:min-h-[22rem] sm:px-12 sm:py-10" />
        <div className={`${GLASS} space-y-5 p-4 sm:p-5`}>
          <div data-testid="found">
            <h2 className="font-display text-xl font-bold">{found ? "Found so far" : "Nothing on the page yet"}</h2>
            {found && size ? (
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                <dt className="text-[#FFF1D6]/75">Where</dt><dd className="font-semibold">{[...new Set(found.scenes.map((c) => setName(c.set)))].join(", then ")}</dd>
                <dt className="text-[#FFF1D6]/75">Who</dt><dd className="font-semibold">{cast.slice(0, 8).join(", ")}{cast.length > 8 ? ` and ${cast.length - 8} more` : ""}</dd>
                <dt className="text-[#FFF1D6]/75">How long</dt><dd className="font-semibold">{found.scenes.reduce((n, c) => n + c.events.length, 0)} lines, about {Math.round(size.seconds)} seconds</dd>
              </dl>
            ) : <div className="mt-2 space-y-3 text-sm text-[#FFF1D6]/80"><p>Who speaks and where it happens will show up here while you write.</p><Button className="!min-h-10" onClick={() => { setText(EXAMPLE_SCRIPT); written({ from: "paste", paragraphs: toParagraphs(EXAMPLE_SCRIPT) }); }}>Use the example</Button></div>}
          </div>
          <div className="border-t border-[#FFF1D6]/12 pt-5">{reader}</div>
        </div>
      </div>
    </form>
  );
}
