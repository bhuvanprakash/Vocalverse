"use client";

import React, { useEffect, useRef, useState } from "react";
import { Button, inputClass, Slider } from "@/lib/components/ui";
import { CATEGORIES, type Category, type Experiment } from "@/lib/lab/experiments";
import { planJobs } from "@/lib/lab/plan";
import { runPlan } from "@/lib/lab/run";
import { useStudio } from "@/lib/project/store";
import { TEST_ICON } from "./glyphs";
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
      <div>
        <h2 className="font-display text-3xl font-extrabold leading-tight sm:text-4xl">Pick a question. Hear Bulbul answer it.</h2>
        <p className="mt-3 max-w-xl text-[#FFF1D6]/80">Each test has a sentence built to break something. Choose one and change the words, or choose several and compare.</p>
      </div>
      <form className="grid items-start gap-8 lg:grid-cols-[1.55fr_1fr]" onSubmit={(e) => { e.preventDefault(); void run(); }}>
        <fieldset>
          <legend className="sr-only">What are you testing?</legend>
          <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-3">
            {CATEGORIES.map((c) => {
              const on = chosen.includes(c.id), Icon = TEST_ICON[c.id], mine = list.filter((e) => e.category === c.id && !e.item && e.ok), rated = mine.flatMap((e) => e.rating ?? []);
              return (
                <label key={c.id} className={`flex cursor-pointer flex-col rounded-xl p-3.5 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#FFCA58] ${on ? "bg-[#9B78FF] text-[#15172B]" : "bg-[#1C2040] hover:bg-[#262b55]"}`}>
                  <span className="flex items-center justify-between"><Icon className={`h-6 w-6 ${on ? "" : "text-[#9B78FF]"}`} aria-hidden /><input type="checkbox" className="h-4 w-4 accent-[#15172B]" aria-label={c.id} checked={on} onChange={() => toggle(c.id)} /></span>
                  <b className="mt-2.5 font-display text-lg capitalize leading-tight">{c.id}</b>
                  <span className={`mt-0.5 flex-1 text-xs leading-snug ${on ? "" : "text-[#FFF1D6]/75"}`}>{c.ask}</span>
                  {mine.length > 0 && <span className="mt-2 text-xs font-bold">{mine.length} {mine.length === 1 ? "run" : "runs"}{rated.length ? `, ${(rated.reduce((a, b) => a + b, 0) / rated.length).toFixed(1)} of 5` : ", not rated"}</span>}
                </label>
              );
            })}
          </div>
        </fieldset>
        <div className="space-y-4 rounded-xl bg-[#1C2040] p-5 lg:sticky lg:top-4">
          <div>
            <h3 className="mb-2 font-display text-xl font-bold">What Bulbul will read</h3>
            {chosen.length === 1 ? (
              <textarea aria-label="The sentence" className={`${inputClass} !text-lg leading-relaxed`} rows={3} maxLength={500} value={text} onChange={(e) => { setText(e.target.value); setAgreed(false); }} />
            ) : chosen.length ? (
              <ul className="max-h-44 space-y-1.5 overflow-y-auto text-sm">{chosen.map((id) => <li key={id} className="border-l-4 border-[#9B78FF] pl-2.5">{CATEGORIES.find((c) => c.id === id)!.text}</li>)}</ul>
            ) : <p className="text-sm text-[#FFF1D6]/75">Pick a test to see its sentence.</p>}
          </div>
          <VoiceForm v={v} onChange={() => setAgreed(false)} />
          <Slider label="Trials of each" value={trials} min={1} max={10} step={1} onChange={(n) => { setTrials(n); setAgreed(false); }} />
          {requests > 1 && requests <= MAX_BATCH && (
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />Yes, spend {requests} Bulbul requests</label>
          )}
          {requests > MAX_BATCH && <p className="text-sm text-[#FF8B92]">That is {requests} requests. The limit for one batch is {MAX_BATCH}.</p>}
          {progress ? (
            <div className="flex items-center gap-3"><progress className="h-2 flex-1 accent-[#54D6A5]" value={progress.done} max={progress.of} aria-label="Batch progress" /><span className="text-xs tabular-nums">{progress.done} of {progress.of}</span><Button onClick={() => stop.current?.abort()}>Stop</Button></div>
          ) : (
            <Button tone="main" type="submit" className="w-full !min-h-11 !text-sm" disabled={!live || !requests || requests > MAX_BATCH || (requests > 1 && !agreed) || (chosen.length === 1 && !text.trim())}>{requests > 1 ? `Run ${requests} requests` : "Run 1 request"}</Button>
          )}
          {!live && <p className="text-sm text-[#FFCA58]">Running experiments needs live Sarvam access on the server.</p>}
        </div>
      </form>
      {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}

      <Runs list={list} refresh={refresh} empty="No runs yet. When you run a test, its waveform, timing and your rating are kept here, in this browser." />
    </div>
  );
}
