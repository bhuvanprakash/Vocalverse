"use client";

import React, { useEffect, useRef, useState } from "react";
import { Button, inputClass } from "@/lib/components/ui";
import type { Project } from "@/lib/project/schema";
import { EXAMPLE_SCRIPT } from "@/lib/project/script";
import { toParagraphs, type Source } from "@/lib/project/source";
import { join, parts, readAsWritten, storyToProject, type Story } from "@/lib/project/story";
import { ask, DocumentImport, type Original } from "./DocumentImport";
import { SourceReview } from "./SourceReview";
import { Storyboard } from "./Storyboard";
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

  if (source && story) return <Storyboard story={story} source={source} by={by} onChange={setStory} onBuild={() => { try { onBuild(storyToProject(story, source)); built.current = true; keep(null); } catch (err) { setError(err instanceof Error ? err.message : "That could not be built."); } }} onBack={() => { setStory(null); if (source.from === "paste") { setText(source.paragraphs.map((p) => p.text).join("\n\n")); setSource(null); } }} />;

  const paste = !source;
  if (paste && way === "document") return <DocumentImport live={live} onBack={onBack} onSource={(s, o, w) => { urls.current = o; setSource(s); setOriginals(o); setWarning(w); }} />;
  if (paste && way === "voice") return <VoiceImport live={live} onBack={onBack} onSource={(s, h) => { setSource(s); setHeard(h); }} />;

  const ready = paste ? Boolean(text.trim()) : source.paragraphs.some((p) => !p.off && p.text.trim());
  const requests = ready ? parts(given().paragraphs).length : 1;
  const reader = (
    <div className="space-y-4">
      <fieldset disabled={Boolean(status)}>
        <legend className="mb-2 font-display text-xl font-bold">How should it be read?</legend>
        <div className="grid gap-3 sm:grid-cols-2">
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
          <Button tone={paste ? "plain" : "main"} disabled={!live || !ready} onClick={() => void read()}>Read it with Sarvam 105B</Button>
          <Button tone={paste ? "main" : "plain"} disabled={!ready} onClick={() => written(given())}>{paste ? "Read the script" : "Read it as written, free"}</Button>
          {paste && <Button onClick={() => { setText(EXAMPLE_SCRIPT); written({ from: "paste", paragraphs: toParagraphs(EXAMPLE_SCRIPT) }); }}>Use the example</Button>}
          <Button tone="quiet" onClick={() => { if (paste || start) onBack(); else { setSource(null); setOriginals([]); setHeard(null); } }}>Back</Button>
        </>}
      </div>
      <p className="max-w-2xl text-xs text-[#FFF1D6]/65">{live ? `Sarvam 105B takes ${requests} ${requests === 1 ? "request" : "requests"} for this text.` : "Sarvam 105B is off on this server."} Reading by rules is free: it understands “NAME: line” and screenplay layout, and reads everything else as narration. Neither makes any audio.</p>
    </div>
  );

  if (!paste) return <SourceReview source={source} originals={originals} heard={heard} warning={warning} onChange={setSource}>{reader}</SourceReview>;
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); written(given()); }}>
      <label className="block">
        <span className="font-display text-xl font-bold">Paste a script</span>
        <textarea className={`${inputClass} mt-2 p-3 text-base`} rows={12} maxLength={40_000} value={text} onChange={(e) => setText(e.target.value)} placeholder={EXAMPLE_SCRIPT} />
      </label>
      <p className="text-sm text-[#FFF1D6]/75">A script or plain prose. A sound&apos;s name on its own, like RAIN, becomes a performer who makes that sound.</p>
      {reader}
    </form>
  );
}
