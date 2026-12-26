"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Button, inputClass } from "@/lib/components/ui";
import type { Clip, Project } from "@/lib/project/schema";
import { sourceEdit } from "@/lib/project/source";
import { studio, useStudio } from "@/lib/project/store";

/** The author's text and the lines made from it, side by side with the tracks. Selecting in one place selects in all. */
export function StoryPanel({ project }: { project: Project }) {
  const { clipId } = useStudio();
  const [editing, setEditing] = useState<string | null>(null);
  const near = useRef<HTMLButtonElement>(null);
  useEffect(() => near.current?.scrollIntoView({ block: "nearest" }), [clipId]);
  const inOrder = [...project.clips].sort((a, b) => a.start - b.start);
  const paragraphs = project.source?.paragraphs ?? [];
  const known = new Set(paragraphs.map((p) => p.id));
  const own = inOrder.filter((c) => !c.source || !known.has(c.source));

  const line = (c: Clip) => {
    const who = project.performers.find((a) => a.id === c.performerId)!, on = c.id === clipId;
    return (
      <li key={c.id}>
        <button ref={on ? near : undefined} type="button" aria-pressed={on} onClick={() => studio.select(c.performerId, c.id)} className={`w-full rounded px-2 py-1.5 text-left text-xs focus-visible:outline-2 focus-visible:outline-[#FFCA58] ${on ? "bg-[#FFCA58] text-[#15172B]" : "hover:bg-[#FFF1D6]/10"}`}>
          <b>{who.name}</b> {c.text || "Imported sound"}
          <span className="block opacity-70">{[c.loop ? "background" : c.kind === "foley" ? "sound" : "", c.origin === "added" ? "added" : c.origin === "adapted" && c.kind === "dialogue" ? "reworded" : "", !c.assetId ? "not voiced" : c.stale ? "needs re-voicing" : ""].filter(Boolean).join(", ")}</span>
        </button>
      </li>
    );
  };

  return (
    <div className="h-full overflow-y-auto pb-4">
      {!paragraphs.length && <p className="px-3 pb-2 text-xs text-[#FFF1D6]/70">This project was not made from a text, so here are its lines in order.</p>}
      {paragraphs.map((p) => {
        const mine = inOrder.filter((c) => c.source === p.id);
        return (
          <div key={p.id} className={`border-l-4 px-3 py-2 ${mine.some((c) => c.id === clipId) ? "border-[#54D6A5] bg-[#FFF1D6]/6" : "border-transparent"}`}>
            {editing === p.id ? <Correct project={project} id={p.id} text={p.text} onDone={() => setEditing(null)} /> : (
              <div className="flex items-start gap-1">
                <button type="button" disabled={!mine.length} onClick={() => studio.select(mine[0].performerId, mine[0].id)} className={`min-w-0 flex-1 whitespace-pre-wrap text-left font-display text-sm leading-snug ${mine.length ? "" : "opacity-60"}`}>{p.text}</button>
                <Button tone="quiet" className="px-2" aria-label={`Correct “${p.text.slice(0, 30)}”`} onClick={() => setEditing(p.id)}>Edit</Button>
              </div>
            )}
            {mine.length > 0 && <ul className="mt-1">{mine.map(line)}</ul>}
          </div>
        );
      })}
      {own.length > 0 && <div className="px-3 py-2">{paragraphs.length > 0 && <p className="text-xs font-bold text-[#B9A1FF]">Not in the text</p>}<ul>{own.map(line)}</ul></div>}
    </div>
  );
}

/** Says what a correction will change before changing it. */
function Correct({ project, id, text, onDone }: { project: Project; id: string; text: string; onDone: () => void }) {
  const [draft, setDraft] = useState(text);
  const plan = useMemo(() => sourceEdit(project, id, draft), [project, id, draft]);
  const redo = plan.changes.filter((c) => project.clips.find((k) => k.id === c.clipId)?.assetId).length;
  const nameOf = (clipId: string) => { const c = project.clips.find((k) => k.id === clipId)!; return `${project.performers.find((a) => a.id === c.performerId)?.name}: ${c.text.slice(0, 40)}`; };
  return (
    <div className="space-y-2">
      <textarea autoFocus aria-label="Correct the text" className={inputClass} rows={Math.max(3, Math.ceil(draft.length / 28))} maxLength={6000} value={draft} onChange={(e) => setDraft(e.target.value)} />
      <p role="status" className="text-xs text-[#FFF1D6]/80">
        {draft === text ? "Nothing changes yet." : `${plan.changes.length || "No"} ${plan.changes.length === 1 ? "line changes" : "lines change"}${redo ? `, ${redo} ${redo === 1 ? "recording has" : "recordings have"} to be made again` : ""}. The other ${project.clips.length - plan.changes.length} stay as they are.`}
      </p>
      {plan.unclear.length > 0 && <p className="text-xs text-[#FFCA58]">Look at these yourself, they may no longer fit: {plan.unclear.map(nameOf).join("; ")}</p>}
      <div className="flex gap-2">
        <Button tone="main" disabled={draft === text || !draft.trim()} onClick={() => { if (studio.edit((p) => sourceEdit(p, id, draft).project)) onDone(); }}>Change it</Button>
        <Button onClick={onDone}>Cancel</Button>
      </div>
    </div>
  );
}
