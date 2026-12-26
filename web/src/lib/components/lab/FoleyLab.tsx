"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import library from "@content/foley.json";
import { Button, Slider } from "@/lib/components/ui";
import type { Experiment } from "@/lib/lab/experiments";
import { planJobs, retryJobs, type Planned } from "@/lib/lab/plan";
import { runPlan } from "@/lib/lab/run";
import { useStudio } from "@/lib/project/store";
import { MAX_BATCH } from "./Experiments";
import { Runs } from "./Runs";
import { Beats, Ratings } from "./visuals";
import { useVoice, VoiceForm } from "./VoiceForm";

const CATEGORIES = [...new Set(library.map((i) => i.category))];
const SPELLINGS = [{ value: "hi-IN", label: "Hindi spellings" }, { value: "en-IN", label: "English spellings" }];

export function FoleyLab({ list, refresh }: { list: Experiment[]; refresh: () => Promise<void> }) {
  const live = useStudio((s) => s.live);
  const v = useVoice();
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [trials, setTrials] = useState(1);
  const [size, setSize] = useState(10);
  const [dry, setDry] = useState(false);
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
  const [error, setError] = useState("");
  const stop = useRef<AbortController | null>(null);
  // Leaving takes the Stop button away, so leaving stops the spending too.
  useEffect(() => () => stop.current?.abort(), []);
  const mine = useMemo(() => list.filter((e) => e.item), [list]);
  const failed = mine.filter((e) => !e.ok);
  const best = (id: string) => mine.filter((e) => e.item === id && e.rating !== null).sort((a, b) => b.rating! - a.rating!)[0];

  const plan = planJobs(
    library.filter((i) => chosen.includes(i.id)).flatMap((i) => i.scripts.filter((s) => s.language === v.language).map((s) => ({ category: "foley" as const, item: i.id, text: s.text, language: s.language, model: v.model, speaker: v.speaker, settings: v.settings }))),
    list, trials, true
  );
  const batch = plan.run.slice(0, size);
  const run = async (jobs: readonly Planned[]) => {
    const ctl = (stop.current = new AbortController());
    setError("");
    setProgress({ done: 0, of: jobs.length });
    try {
      setError(await runPlan(jobs, ctl.signal, (done) => { setProgress({ done, of: jobs.length }); return refresh(); }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the result.");
    }
    setProgress(null);
    setDry(false);
  };
  const change = (next: string[]) => { setChosen(next); setDry(false); };

  return (
    <div className="space-y-10">
      <div>
        <h2 className="font-display text-3xl font-extrabold">Can a voice become anything?</h2>
        <p className="mt-1 max-w-[65ch] text-sm text-[#FFF1D6]/75">{library.length} sounds, each spelled several ways. These are guesses until somebody listens. Pick some, see exactly what would be sent, then rate what comes back.</p>
      </div>
      <Ratings />
      <div className="grid gap-8 md:grid-cols-[1.3fr_1fr]">
        <div>
          <div role="group" aria-label="Kind of sound" className="mb-3 flex flex-wrap gap-1">{CATEGORIES.map((c) => <Button key={c} tone="quiet" on={category === c} onClick={() => setCategory(c)}>{c}</Button>)}</div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {library.filter((i) => i.category === category).map((i) => {
              const top = best(i.id);
              return (
                <li key={i.id}>
                  <label className={`flex h-full cursor-pointer flex-col gap-1.5 rounded-lg p-3 focus-within:outline-2 focus-within:outline-[#FFCA58] ${chosen.includes(i.id) ? "bg-[#54D6A5]/18" : "bg-[#1C2040] hover:bg-[#252a52]"}`}>
                    <span className="flex items-center justify-between gap-2"><Beats text={i.scripts.find((s) => s.language === v.language)?.text ?? ""} on={chosen.includes(i.id)} /><input type="checkbox" className="h-4 w-4 accent-[#54D6A5]" checked={chosen.includes(i.id)} onChange={() => change(chosen.includes(i.id) ? chosen.filter((k) => k !== i.id) : [...chosen, i.id])} /></span>
                    <span className="min-w-0 flex-1 text-sm"><b className="font-display text-lg">{i.name}</b><span className="block text-xs text-[#FFF1D6]/70">{i.scripts.filter((s) => s.language === v.language).map((s) => s.text).join("  /  ")}</span></span>
                    <span className="shrink-0 text-xs text-[#FFF1D6]/65">{top ? `best ${top.rating} of 5` : mine.some((e) => e.item === i.id && e.ok) ? "not rated" : "not tried"}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          <Button tone="quiet" className="mt-2" onClick={() => { const ids = library.filter((i) => i.category === category).map((i) => i.id); change([...new Set([...chosen, ...ids])]); }}>Pick all of {category}</Button>
          {chosen.length > 0 && <Button tone="quiet" onClick={() => change([])}>Clear {chosen.length} picked</Button>}
        </div>
        <div className="space-y-3">
          <VoiceForm v={v} languages={SPELLINGS} onChange={() => setDry(false)} />
          <Slider label="Trials of each spelling" value={trials} min={1} max={5} step={1} onChange={(n) => { setTrials(n); setDry(false); }} />
          <Slider label="Most requests in one go" value={size} min={1} max={MAX_BATCH} step={1} onChange={(n) => { setSize(n); setDry(false); }} />
          {progress ? (
            <div className="flex items-center gap-3"><progress className="h-2 flex-1 accent-[#54D6A5]" value={progress.done} max={progress.of} aria-label="Batch progress" /><span className="text-xs tabular-nums">{progress.done} of {progress.of}</span><Button onClick={() => stop.current?.abort()}>Stop</Button></div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button tone={dry ? "plain" : "main"} disabled={!chosen.length} onClick={() => setDry(true)}>Dry run</Button>
              {failed.length > 0 && <Button disabled={!live} onClick={() => void run(retryJobs(failed).slice(0, size))}>Retry {Math.min(size, failed.length)} failed</Button>}
            </div>
          )}
          {dry && !progress && (
            <div role="status" className="space-y-2 rounded-md bg-[#0E1020] p-3 text-sm">
              <p><b>{batch.length} {batch.length === 1 ? "request" : "requests"}</b>, {batch.reduce((n, j) => n + [...j.text].length, 0)} characters.{plan.reused.length ? ` ${plan.reused.length} already recorded here and not sent again.` : ""}{plan.run.length > batch.length ? ` ${plan.run.length - batch.length} more wait for the next batch.` : ""}</p>
              <ol className="max-h-40 overflow-y-auto text-xs text-[#FFF1D6]/80">{batch.map((j, i) => <li key={i}>{j.item!.replaceAll("-", " ")}, trial {j.trial}: {j.text}</li>)}</ol>
              <p className="text-xs text-[#FFF1D6]/60">No price is shown, because the app cannot see what your Sarvam plan charges.</p>
              <Button tone="main" disabled={!live || !batch.length} onClick={() => void run(batch)}>{batch.length ? `Send ${batch.length} ${batch.length === 1 ? "request" : "requests"}` : "Nothing new to send"}</Button>
            </div>
          )}
          {!live && <p className="text-sm text-[#FFCA58]">A dry run works now. Sending needs live Sarvam access on the server.</p>}
          {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
        </div>
      </div>
      <Runs list={mine} all={list} refresh={refresh} title="Attempts" empty="Nothing has been performed yet, so nothing here has been judged." />
    </div>
  );
}
