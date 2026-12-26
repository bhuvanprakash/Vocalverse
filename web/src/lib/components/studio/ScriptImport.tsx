"use client";

import React, { useMemo, useState } from "react";
import { Button, Field, inputClass, Select } from "@/lib/components/ui";
import { VOICE_LIBRARY, voicesFor, detectLanguage, makePerformer } from "@/lib/project/cast";
import type { Project } from "@/lib/project/schema";
import { SetPicker } from "./SetPicker";
import { estimate, EXAMPLE_SCRIPT, parseScript, scriptToProject, type Script, type ScriptLine } from "@/lib/project/script";

/** Paste a script, check how it was read, and only then build it. Nothing is generated here. */
export function ScriptImport({ onBuild, onBack }: { onBuild: (p: Project) => void; onBack: () => void }) {
  const [source, setSource] = useState("");
  const [script, setScript] = useState<Script | null>(null);
  const [error, setError] = useState("");
  const read = (text: string) => {
    try {
      setScript(parseScript(text));
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "That script could not be read.");
    }
  };

  if (!script) {
    return (
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); read(source); }}>
        <label className="block">
          <span className="font-display text-xl font-bold">Paste a script</span>
          <textarea className={`${inputClass} mt-2 p-3 text-base`} rows={12} maxLength={40_000} value={source} onChange={(e) => setSource(e.target.value)} placeholder={EXAMPLE_SCRIPT} />
        </label>
        <p className="text-sm text-[#FFF1D6]/70">Plain text, “NAME: line” dialogue, Markdown or JSON. A sound&apos;s name on its own, like RAIN, becomes a performer who makes that sound.</p>
        {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button tone="main" type="submit" disabled={!source.trim()}>Read the script</Button>
          <Button onClick={() => { setSource(EXAMPLE_SCRIPT); read(EXAMPLE_SCRIPT); }}>Use the example</Button>
          <Button tone="quiet" onClick={onBack}>Back</Button>
        </div>
      </form>
    );
  }
  return <Review script={script} onChange={setScript} onBuild={() => onBuild(scriptToProject(script))} onBack={() => setScript(null)} />;
}

function Review({ script: s, onChange, onBuild, onBack }: { script: Script; onChange: (s: Script) => void; onBuild: () => void; onBack: () => void }) {
  const cost = estimate(s);
  const line = (i: number, change: Partial<ScriptLine> | null) => onChange({ ...s, lines: s.lines.flatMap((l, k) => (k !== i ? [l] : change ? [{ ...l, ...change }] : [])) });
  // The voice each role would get anyway, so the list shows a real choice and not a blank.
  const given = useMemo(() => s.roles.map((r, i) => makePerformer({ name: r.name, body: r.body }, i).voice.speaker), [s.roles.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const used = new Set(s.lines.map((l) => l.role));
  const build = () => onBuild();
  return (
    <section aria-label="Script" className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <input aria-label="Title" className="min-w-60 flex-1 bg-transparent font-display text-3xl font-bold focus:outline-none" value={s.title} maxLength={80} onChange={(e) => onChange({ ...s, title: e.target.value })} />
        <div className="w-44"><SetPicker value={s} story={[s.title, ...s.roles.map((r) => r.name), ...s.lines.map((l) => l.text)].join("\n")} onChange={(set) => onChange({ ...s, ...set })} /></div>
      </div>
      <div>
        <h2 className="mb-2 font-display text-xl font-bold">Cast</h2>
        <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {s.roles.map((r, i) => {
            const language = detectLanguage(s.lines.find((l) => l.role === r.name)?.text ?? "");
            const pool = voicesFor(language);
            const speaker = r.speaker ?? given[i];
            const list = pool.some((v) => v.speaker === speaker) ? pool : [...VOICE_LIBRARY.filter((v) => v.speaker === speaker), ...pool];
            return (
              <li key={i} className={`grid grid-cols-[1fr_1.2fr] gap-2 ${used.has(r.name) ? "" : "opacity-50"}`}>
                <input aria-label={`Name of role ${i + 1}`} className={inputClass} value={r.name} maxLength={60} onChange={(e) => {
                  const name = e.target.value;
                  if (s.roles.some((k, n) => n !== i && k.name === name)) return;
                  onChange({ ...s, roles: s.roles.map((k, n) => (n === i ? { ...k, name } : k)), lines: s.lines.map((l) => (l.role === r.name ? { ...l, role: name } : l)) });
                }} />
                <Select aria-label={`Voice of ${r.name}`} value={speaker} options={list.map((v) => ({ value: v.speaker, label: `${v.name}, ${v.style}` }))} onChange={(v) => onChange({ ...s, roles: s.roles.map((k, n) => (n === i ? { ...k, speaker: v } : k)) })} />
              </li>
            );
          })}
        </ul>
      </div>
      <div>
        <h2 className="mb-2 font-display text-xl font-bold">Timeline</h2>
        <ol className="space-y-2">
          {s.lines.map((l, i) => (
            <li key={i} className="grid grid-cols-[9rem_1fr_auto] items-start gap-2 max-sm:grid-cols-[1fr_auto]">
              <div className="space-y-1 max-sm:col-span-2 max-sm:flex max-sm:gap-2">
                <Select aria-label={`Who says line ${i + 1}`} value={l.role} options={s.roles.map((r) => r.name)} onChange={(role) => line(i, { role })} />
                <Select aria-label={`Kind of line ${i + 1}`} value={l.loop ? "bed" : l.kind} options={[{ value: "dialogue", label: "Dialogue" }, { value: "foley", label: "Sound" }, { value: "bed", label: "Background" }]} onChange={(k) => line(i, { loop: k === "bed", kind: k === "dialogue" ? "dialogue" : "foley" })} />
              </div>
              <textarea aria-label={`Line ${i + 1}`} rows={Math.max(2, Math.ceil(l.text.length / 70))} maxLength={500} className={inputClass} value={l.text} onChange={(e) => line(i, { text: e.target.value })} />
              <Button tone="quiet" aria-label={`Cut line ${i + 1}`} disabled={s.lines.length < 2} onClick={() => line(i, null)}>Cut</Button>
            </li>
          ))}
        </ol>
      </div>
      {s.notes.length > 0 && <div className="border-l-4 border-[#FFCA58] pl-3 text-sm"><p className="font-bold">Not turned into sound</p><ul className="text-[#FFF1D6]/75">{s.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></div>}
      <div className="flex flex-wrap items-center gap-3">
        <Button tone="main" disabled={!s.title.trim() || s.lines.some((l) => !l.text.trim()) || s.roles.some((r) => !r.name.trim())} onClick={build}>Build this scene</Button>
        <Button onClick={onBack}>Back to the script</Button>
        <p className="text-xs text-[#FFF1D6]/65">Voicing it later takes {cost.requests} Bulbul requests, {cost.characters} characters, and gives about {Math.round(cost.seconds)} seconds. Building it takes none.</p>
      </div>
    </section>
  );
}
