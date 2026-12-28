"use client";

import React, { useMemo, useState } from "react";
import { GLASS, Heading } from "./Room";
import { Button, inputClass, Select } from "@/lib/components/ui";
import type { Paragraph, Source } from "@/lib/project/source";
import type { Original } from "./DocumentImport";
import type { Heard } from "./VoiceImport";

const KINDS = [{ value: "text", label: "Story text" }, { value: "dialogue", label: "Someone speaks" }, { value: "direction", label: "Stage direction" }, { value: "heading", label: "Title or scene" }] as const;

/** The original on one side, what was read from it on the other. Nothing goes further until a person has looked. */
export function SourceReview({ source, originals, heard, warning, onChange, onBack, children }: {
  source: Source; originals: Original[]; heard: Heard | null; warning: string; onChange: (s: Source) => void; onBack: () => void; children: React.ReactNode;
}) {
  const pages = useMemo(() => [...new Set([...source.paragraphs.flatMap((p) => p.page ?? []), ...originals.flatMap((o) => Array.from({ length: o.to - o.from + 1 }, (_, i) => o.from + i))])].sort((a, b) => a - b), [source.paragraphs, originals]);
  const [page, setPage] = useState(pages[0] ?? null);
  const [near, setNear] = useState<string | null>(null);
  const list = source.paragraphs;
  const shown = list.filter((p) => p.page === page);
  const original = originals.find((o) => page !== null && page >= o.from && page <= o.to);
  const box = shown.find((p) => p.id === near)?.box;
  const names = [...new Set(list.map((p) => p.speaker.trim()).filter(Boolean))];

  const set = (id: string, change: Partial<Paragraph>) => onChange({ ...source, paragraphs: list.map((p) => (p.id === id ? { ...p, ...change } : p)) });
  const join = (id: string) => {
    const at = list.findIndex((p) => p.id === id), next = list[at + 1];
    onChange({ ...source, paragraphs: list.flatMap((p, i) => (i === at ? [{ ...p, text: `${p.text} ${next.text}`.slice(0, 1500) }] : i === at + 1 ? [] : [p])) });
  };
  const whole = shown.some((p) => !p.off);

  return (
    <section aria-label="Check the text" className="space-y-5">
      <Heading title={source.from === "voice" ? "Is this what you said?" : "Does this match the page?"} onBack={onBack}>
        <p>
          {source.from === "voice" ? "Dictate tidied your words. Fix anything it got wrong." : "Read it against the original, handwriting above all. Document AI does not say how sure it was, so nothing here is marked as doubtful."}
        </p>
        {warning && <p role="alert" className="mt-2 text-sm text-[#FFCA58]">{warning}</p>}
      </Heading>
      {heard && (
        <div className={`${GLASS} p-4 text-sm`}>
          {heard.raw && <p className="mb-2 text-[#FFCA58]">Dictate could not tidy this one, so these are the words exactly as heard.</p>}
          <details><summary className="cursor-pointer font-bold text-[#FFCA58]">What was heard, before tidying</summary><p className="mt-2 max-w-3xl whitespace-pre-wrap text-[#FFF1D6]/80">{heard.transcript}</p></details>
          {heard.corrections.length > 0 && <ul className="mt-2 text-[#FFF1D6]/80">{heard.corrections.map((c, i) => <li key={i}>“{c.heard}” became “{c.wrote}”</li>)}</ul>}
        </div>
      )}
      {pages.length > 1 && (
        <nav aria-label="Pages" className="flex flex-wrap items-center gap-1">
          {pages.map((n) => <Button key={n} className="min-w-10" aria-label={`Page ${n}`} on={n === page} onClick={() => { setPage(n); setNear(null); }}>{n}</Button>)}
        </nav>
      )}
      <div className={original ? "grid gap-6 lg:grid-cols-2" : ""}>
        {original && (
          <div className={`${GLASS} p-3 lg:sticky lg:top-4 lg:self-start`}>
            {original.type === "application/pdf" ? (
              <object key={page} data={`${original.url}#page=${page! - original.from + 1}&view=FitH`} type="application/pdf" aria-label={`Page ${page} of the original`} className="h-[70dvh] w-full rounded bg-[#0E1020] max-lg:h-[45dvh]">
                <a className="block p-4 font-bold text-[#FFCA58] underline" href={original.url} target="_blank" rel="noreferrer">Open the PDF to compare</a>
              </object>
            ) : (
              <div className="max-h-[75dvh] overflow-auto rounded bg-[#0E1020] max-lg:max-h-[45dvh]">
                <div className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL, nothing to optimise */}
                  <img src={original.url} alt={`Page ${page} of the original`} className="block w-full" />
                  {box && <span aria-hidden className="absolute rounded-sm bg-[#FFCA58]/25 outline-2 outline-[#FFCA58]" style={{ left: `${box[0] * 100}%`, top: `${box[1] * 100}%`, width: `${(box[2] - box[0]) * 100}%`, height: `${(box[3] - box[1]) * 100}%` }} />}
                </div>
              </div>
            )}
          </div>
        )}
        <div className={`${GLASS} space-y-4 p-4 sm:p-5`}>
          {pages.length > 0 && shown.length > 0 && <Button tone="quiet" onClick={() => onChange({ ...source, paragraphs: list.map((p) => (p.page === page ? { ...p, off: whole } : p)) })}>{whole ? `Leave out page ${page}` : `Use page ${page}`}</Button>}
          {!shown.length && <p className="text-sm text-[#FFF1D6]/70">Nothing was read on this page.</p>}
          <ol className="space-y-4">
            {shown.map((p, i) => (
              <li key={p.id} onFocus={() => setNear(p.id)} onMouseEnter={() => setNear(p.id)} className={p.off ? "opacity-50" : ""}>
                <textarea aria-label={`Paragraph ${i + 1}`} lang="" disabled={p.off} rows={Math.max(1, Math.ceil(p.text.length / 60), p.text.split("\n").length)} maxLength={1500} className={`${inputClass} text-base [field-sizing:content]`} value={p.text} onChange={(e) => set(p.id, { text: e.target.value })} />
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {!p.off && <div className="w-36"><Select aria-label={`Kind of paragraph ${i + 1}`} value={p.kind} options={KINDS} onChange={(kind) => set(p.id, { kind })} /></div>}
                  {!p.off && p.kind === "dialogue" && <input aria-label={`Speaker of paragraph ${i + 1}`} list="speakers" placeholder="Who?" className={`${inputClass} w-32`} maxLength={40} value={p.speaker} onChange={(e) => set(p.id, { speaker: e.target.value })} />}
                  {!p.off && i < shown.length - 1 && p.text.length + shown[i + 1].text.length < 1500 && <Button tone="quiet" onClick={() => join(p.id)}>Join with next</Button>}
                  <Button tone="quiet" onClick={() => set(p.id, { off: !p.off })}>{p.off ? "Bring back" : "Leave out"}</Button>
                </div>
              </li>
            ))}
          </ol>
          <datalist id="speakers">{names.map((n) => <option key={n} value={n} />)}</datalist>
        </div>
      </div>
      <div className={`${GLASS} p-4 sm:p-6`}>{children}</div>
    </section>
  );
}
