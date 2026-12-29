"use client";

import React, { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { master } from "@/lib/audio/loudness";
import { forged, record } from "@/lib/audio/performance";
import { SOLO, subjectOf } from "@/lib/audio/subjects";
import { LIVES } from "@/lib/components/playground/Turning";
import { Button } from "@/lib/components/ui";
import { GLASS } from "@/lib/components/studio/Room";
import { Figure, Front } from "./Front";
import { dealEngine, readTrials, scoreEngine, type EngineTrial } from "@/lib/lab/engineTest";
import { previewBuffer, stopPreview } from "@/lib/project/assets";
import { download } from "@/lib/project/files";

const KEY = "vocalverse-engine-test-v1";
const IDS = SOLO.map((s) => s.id);
const STARS = ["Not at all", "A little", "Halfway", "Nearly", "Completely"];
const load = () => { try { return readTrials(JSON.parse(localStorage.getItem(KEY) ?? "[]"), IDS); } catch { return []; } };

/** Does the engine make a voice more like the real thing, or does it only sound that way to us? */
export function EngineTest() {
  const [past, setPast] = useState<EngineTrial[]>([]);
  const [others, setOthers] = useState<EngineTrial[]>([]);
  const [trials, setTrials] = useState<EngineTrial[]>([]);
  const [at, setAt] = useState(0);
  const [heard, setHeard] = useState(false);
  const [guess, setGuess] = useState<EngineTrial["guess"]>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const buffers = useRef(new Map<string, AudioBuffer>());
  useEffect(() => { setPast(load()); return () => stopPreview(); }, []);

  const begin = async () => {
    setLoading(true);
    setError("");
    try {
      const dealt = dealEngine(IDS, Date.now() >>> 0);
      for (const t of dealt) for (const made of ["voice", "engine"] as const) {
        const key = `${t.target}-${made}`, s = subjectOf(t.target);
        if (buffers.current.has(key)) continue;
        // The same rhythm and the same loudness either way, so only the sound itself can give it away.
        const seconds = s.pace.start < 1 ? 7 : 4.5, a = await record(s, await forged(s), { seconds, calls: t.target === "cooker" ? [1.2] : [], moment: () => ({ become: made === "engine" ? 1 : 0, speed: s.pace.start, side: 0, away: 0 }) });
        master(a, -18);
        const b = new AudioBuffer({ length: a.channels[0].length, numberOfChannels: 2, sampleRate: a.sampleRate });
        a.channels.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i));
        buffers.current.set(key, b);
      }
      setTrials(dealt);
      setAt(0);
      setHeard(false);
      setGuess(undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The sounds could not be made.");
    }
    setLoading(false);
  };
  const now = trials[at], done = now?.real !== undefined;
  const play = (made = now.made) => {
    const b = buffers.current.get(`${now.target}-${made}`);
    if (b) { setHeard(true); void previewBuffer(b).catch((e: Error) => setError(e.message)); }
  };
  const rate = (real: number) => {
    const t = { ...now, guess, real };
    setTrials((l) => l.map((k, i) => (i === at ? t : k)));
    setPast((l) => {
      const next = [...l, t];
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { setError("Browser storage is full, so this answer is not saved."); }
      return next;
    });
  };
  const next = () => { stopPreview(); if (at === trials.length - 1) return void begin(); setAt(at + 1); setHeard(false); setGuess(undefined); };
  const all = [...past, ...others], score = scoreEngine(all);

  return (
    <section aria-label="Listening test">
      <Front place={done ? LIVES[now.target].place : "forest"} title="Does it sound real?">Eight sounds. Half are a person saying the word, and half are what our engine made of that same voice. Say what you hear and how real it is.</Front>
      {/* Only shapes, until an answer lights one up. */}
      <div aria-hidden data-shapes className="grid h-24 grid-cols-8 items-end gap-2 px-3 sm:h-44 sm:gap-6 sm:px-8">
        {IDS.map((id) => <span key={id} data-lit={(done && id === now.target) || undefined} className={`h-full transition-transform duration-500 motion-reduce:transition-none ${done && id === now.target ? "scale-110 bg-contain" : "bg-[#9B78FF] [mask-position:bottom] [mask-repeat:no-repeat] [mask-size:contain]"} bg-bottom bg-no-repeat origin-bottom`} style={done && id === now.target ? { backgroundImage: `url(/band/${id}.webp)` } : { maskImage: `url(/band/${id}.webp)` }} />)}
      </div>
      <div className={`${GLASS} !bg-[#0E1020]/85 p-5 sm:p-8`}>
      {!now ? (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button tone="main" className="!px-6 !py-3 !text-base" disabled={loading} onClick={() => void begin()}>{loading ? "Making the sounds…" : "Take the sound test"}</Button>
          <p className="text-sm text-[#FFF1D6]/80">It uses no Bulbul requests.</p>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl space-y-5">
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => play()} aria-label={heard ? "Play the sound again" : "Play the sound"} className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-[#FFCA58] text-[#15172B] hover:bg-[#ffd985] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFCA58]"><Play className="h-9 w-9 translate-x-0.5 fill-current" aria-hidden /></button>
            <p><b className="block font-display text-2xl">Listen {at + 1} of {trials.length}</b><span className="text-sm text-[#FFF1D6]/75">{!heard ? "Press play first." : !guess ? "What is it?" : !done ? "How real did it sound?" : ""}</span></p>
          </div>
          <div role="group" aria-label="What is it?" className="grid grid-cols-2 gap-2">
            {now.choices.map((c) => { const right = done && c === now.target; return (
              <button key={c} type="button" disabled={!heard || Boolean(guess)} aria-pressed={guess === c} onClick={() => setGuess(c)} className={`flex min-h-14 items-center gap-3 rounded-lg border-2 px-3 text-left font-display text-lg font-bold focus-visible:outline-2 focus-visible:outline-[#FFCA58] ${right ? "border-[#54D6A5] text-[#54D6A5]" : guess === c ? "border-[#FFCA58]" : "border-[#FFF1D6]/20 enabled:hover:border-[#FFCA58] disabled:opacity-60"}`}><Figure of={c} className="h-12 !w-12 shrink-0" />{subjectOf(c).name}{right ? ", correct" : ""}</button>
            ); })}
          </div>
          {guess && !done && (
            <div role="group" aria-label="How real?" className="grid grid-cols-5 gap-1.5">
              {STARS.map((label, i) => <button key={label} type="button" onClick={() => rate(i + 1)} className="rounded-lg bg-[#2A2F57] px-0.5 py-2.5 text-center text-xs max-sm:text-[11px] hover:bg-[#363c6e] focus-visible:outline-2 focus-visible:outline-[#FFCA58]"><b className="block font-display text-2xl">{i + 1}</b>{label}</button>)}
            </div>
          )}
          {done && (
            <div role="status" className="space-y-3">
              <p>That was the <b>{subjectOf(now.target).name.toLowerCase()}</b>, {now.made === "engine" ? "made by the engine out of one voice" : "as a person said it, before the engine"}.</p>
              <div className="flex flex-wrap gap-2"><Button onClick={() => play("voice")}>Hear the person</Button><Button onClick={() => play("engine")}>Hear the engine</Button><Button tone="main" disabled={loading} onClick={next}>{at === trials.length - 1 ? "Take it again" : "Next"}</Button></div>
            </div>
          )}
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-[#FF8B92]">{error}</p>}
      <div className="mt-8 border-t border-[#FFF1D6]/12 pt-5">
        <h3 className="font-display text-xl font-bold">What listeners said</h3>
        {all.length ? (
          <>
            <table className="mt-2 w-full max-w-xl text-sm">
              <thead><tr className="text-left text-xs text-[#FFF1D6]/75"><th scope="col" className="py-1 font-normal">What they heard</th><th scope="col" className="font-normal">How real, out of 5</th><th scope="col" className="font-normal">Named it right</th></tr></thead>
              <tbody>{([["voice", "A person saying it"], ["engine", "What the engine made"]] as const).map(([k, name]) => <tr key={k} className="border-t border-[#FFF1D6]/12"><th scope="row" className="py-2.5 text-left">{name}</th><td><b className="font-display text-2xl">{score[k].real?.toFixed(1) ?? "None"}</b></td><td>{score[k].answered ? `${score[k].correct} of ${score[k].answered}` : "none yet"}</td></tr>)}</tbody>
            </table>
            <p className="mt-2 text-xs text-[#FFF1D6]/70">{past.length} answers from this browser{others.length ? ` and ${others.length} added from files` : ""}. Guessing alone names 1 in 4.{all.length < 40 ? " Too few to prove anything yet." : ""}</p>
          </>
        ) : <p className="mt-1 text-sm text-[#FFF1D6]/75">Nobody has taken it in this browser yet, so there is no number to show.</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button disabled={!past.length} onClick={() => download(new Blob([JSON.stringify(past, null, 2)], { type: "application/json" }), "vocalverse-listening-test.json")}>Export these answers</Button>
          <label className="cursor-pointer rounded-md px-3 py-1.5 text-xs font-bold text-[#FFF1D6]/80 focus-within:outline-2 focus-within:outline-[#FFCA58] hover:bg-[#FFF1D6]/10">Add a friend&apos;s file
            <input type="file" accept="application/json,.json" className="sr-only" onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              const got = readTrials(await f.text().then(JSON.parse).catch(() => null), IDS), have = new Set(all.map((t) => t.id)), fresh = got.filter((t) => !have.has(t.id));
              if (!got.length) return setError("That is not an answers file from this test.");
              setError(fresh.length ? "" : "Those answers are already counted.");
              setOthers((o) => [...o, ...fresh]);
            }} />
          </label>
        </div>
      </div>
      </div>
    </section>
  );
}
