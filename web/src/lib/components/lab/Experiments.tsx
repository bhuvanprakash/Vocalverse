"use client";

import React, { useEffect, useRef, useState } from "react";
import { Button, Field, inputClass, Slider } from "@/lib/components/ui";
import { CATEGORIES, type Category, type Experiment } from "@/lib/lab/experiments";
import { planJobs } from "@/lib/lab/plan";
import { runPlan } from "@/lib/lab/run";
import { useStudio } from "@/lib/project/store";
import { Runs } from "./Runs";
import { useVoice, VoiceForm } from "./VoiceForm";

export const MAX_BATCH = 40;

export function Experiments({ list, refresh }: { list: Experiment[]; refresh: () => Promise<void> }) {
  const live = useStudio((s) => s.live);
  const v = useVoice();
  const { model, speaker, language, settings } = v;
  const [chosen, setChosen] = useState<Category[]>(["onomatopoeia"]);
  const [text, setText] = useState<string>(CATEGORIES[0].text);
  const [trials, setTrials] = useState(1);
  const [agreed, setAgreed] = useState(false);
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
  const [error, setError] = useState("");
  const stop = useRef<AbortController | null>(null);
  // Leaving takes the Stop button away, so leaving stops the spending too.
  useEffect(() => () => stop.current?.abort(), []);

  const requests = chosen.length * trials;

  const toggle = (id: Category) => {
    const next = chosen.includes(id) ? chosen.filter((c) => c !== id) : [...chosen, id];
    setChosen(next);
    setAgreed(false);
    if (next.length === 1) setText(CATEGORIES.find((c) => c.id === next[0])!.text);
  };

  const run = async () => {
    const ctl = (stop.current = new AbortController());
    setError("");
    try {
      const jobs = chosen.map((category) => ({ category, text: chosen.length === 1 ? text.trim() : CATEGORIES.find((c) => c.id === category)!.text, model, speaker, language, settings }));
      const { run: plan } = planJobs(jobs, list, trials);
      setProgress({ done: 0, of: plan.length });
      setError(await runPlan(plan, ctl.signal, (done) => { setProgress({ done, of: plan.length }); return refresh(); }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the result.");
    }
    setProgress(null);
    setAgreed(false);
  };

  return (
    <div className="space-y-10">
      <form className="grid gap-6 md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void run(); }}>
        <fieldset>
          <legend className="mb-2 text-sm font-bold">What are you testing?</legend>
          <div className="grid gap-x-4 sm:grid-cols-2">
            {CATEGORIES.map((c) => (
              <label key={c.id} className="flex items-start gap-2 py-1 text-sm" title={c.ask}>
                <input type="checkbox" className="mt-1" checked={chosen.includes(c.id)} onChange={() => toggle(c.id)} />
                <span className="capitalize">{c.id}</span>
              </label>
            ))}
          </div>
          {chosen.length === 1 ? (
            <Field label={CATEGORIES.find((c) => c.id === chosen[0])!.ask}><textarea className={inputClass} rows={3} maxLength={500} value={text} onChange={(e) => { setText(e.target.value); setAgreed(false); }} /></Field>
          ) : (
            <p className="mt-2 text-xs text-[#FFF1D6]/65">Each test uses its own standard sentence. Choose a single test to write yours.</p>
          )}
        </fieldset>
        <div className="space-y-3">
          <VoiceForm v={v} onChange={() => setAgreed(false)} />
          <Slider label="Trials of each" value={trials} min={1} max={10} step={1} onChange={(n) => { setTrials(n); setAgreed(false); }} />
          {requests > 1 && requests <= MAX_BATCH && (
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />Yes, spend {requests} Bulbul requests</label>
          )}
          {requests > MAX_BATCH && <p className="text-sm text-[#FF8B92]">That is {requests} requests. The limit for one batch is {MAX_BATCH}.</p>}
          {progress ? (
            <div className="flex items-center gap-3"><progress className="h-2 flex-1 accent-[#54D6A5]" value={progress.done} max={progress.of} aria-label="Batch progress" /><span className="text-xs tabular-nums">{progress.done} of {progress.of}</span><Button onClick={() => stop.current?.abort()}>Stop</Button></div>
          ) : (
            <Button tone="main" type="submit" disabled={!live || !requests || requests > MAX_BATCH || (requests > 1 && !agreed) || (chosen.length === 1 && !text.trim())}>{requests > 1 ? `Run ${requests} requests` : "Run 1 request"}</Button>
          )}
          {!live && <p className="text-sm text-[#FFCA58]">Running experiments needs live Sarvam access on the server.</p>}
        </div>
      </form>
      {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}

      <Runs list={list} refresh={refresh} />
    </div>
  );
}
