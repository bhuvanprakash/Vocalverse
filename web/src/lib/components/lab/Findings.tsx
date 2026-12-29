"use client";

import React, { useMemo, useState } from "react";
import evaluations from "@content/evaluations.json";
import { Play } from "lucide-react";
import { Button } from "@/lib/components/ui";
import { Backdrop, GLASS } from "@/lib/components/studio/Room";
import { Figure } from "./Front";
import { findings, type Heard } from "@/lib/lab/findings";
import { assetBuffers, previewBuffer } from "@/lib/project/assets";
import { loadTake } from "@/lib/project/recorded";
import takes from "@content/takes.json";

const found = findings(evaluations as Heard[], (takes as { approved: { id: string; text: string }[] }).approved);
const pct = (g: { kept: number; list: unknown[] }) => Math.round((g.kept / g.list.length) * 100);

/** What the project's own listening sessions showed. Read from the review file, so it changes when the file does. */
export function Findings({ go }: { go: (tab: "experiments" | "foley" | "challenge") => void }) {
  const [at, setAt] = useState<Heard | null>(null);
  const [error, setError] = useState("");
  const { talk, noise, all } = found;
  const hear = (e: Heard) => {
    setAt(e);
    setError("");
    if (found.recording(e)) void loadTake(e.id).then(({ asset }) => previewBuffer(assetBuffers.get(asset.id)!)).catch((err: Error) => setError(err.message));
  };
  return (
    <div className="space-y-12">
      <section aria-label="Speech against sounds" className="grid items-center gap-x-12 gap-y-8 lg:grid-cols-[1fr_1.15fr]">
        <Backdrop of="theatre" />
        <div>
          <h1 className="text-balance font-display text-4xl font-extrabold leading-[1.05] sm:text-6xl">Bulbul acts far better than it imitates.</h1>
          <p className="mt-5 max-w-xl text-[#FFF1D6]/90">We made {all.length} recordings, and one person listened to every one. Asked to speak in character, it passed {talk.kept} times in {talk.list.length}. Asked to be a train, a bell or a dog, it passed {noise.kept} times in {noise.list.length}.</p>
          <p className="mt-3 max-w-xl text-[#FFF1D6]/90">That shaped the show: things on stage talk about their work more than they do it.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button tone="main" className="!px-6 !py-3 !text-base" onClick={() => go("experiments")}>Run your own test</Button>
            <Button onClick={() => go("foley")}>Try a sound</Button>
            <Button onClick={() => go("challenge")}>Take the blind challenge</Button>
          </div>
        </div>
        <div className={`${GLASS} divide-y divide-[#FFF1D6]/12 px-5 sm:px-7`}>
          {([["Speaking in character", talk, "person-train"], ["Imitating an object", noise, "train"]] as const).map(([name, g, who]) => (
            <div key={name} className="grid grid-cols-[5.5rem_1fr] items-end gap-x-4 pt-6 sm:grid-cols-[9rem_1fr] sm:gap-x-6">
              <Figure of={who} className={`mx-auto max-h-44 !max-w-full transition-transform duration-300 motion-reduce:transition-none ${at && g.list.includes(at) ? "-translate-y-2 -rotate-3" : ""}`} />
              <div className="pb-6">
              <p><b className="font-display text-5xl font-extrabold leading-none sm:text-6xl">{pct(g)}%</b> <span className="text-sm text-[#FFF1D6]/80">kept</span></p>
              <h2 className="font-display text-xl font-bold">{name}</h2>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {g.list.map((e, i) => (
                  <button
                    key={i} type="button" onClick={() => hear(e)} onPointerEnter={() => setAt(e)} onFocus={() => setAt(e)}
                    aria-label={`${e.text} ${e.reviewStatus === "approved" ? "Kept" : "Not kept"}${found.recording(e) ? ". Play it" : ""}`}
                    className={`grid h-7 w-7 place-items-center rounded-md border-2 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFCA58] ${e.reviewStatus === "approved" ? "border-[#54D6A5] bg-[#54D6A5] text-[#15172B]" : "border-[#FFF1D6]/30 text-[#FFF1D6]/50"} ${at === e ? "ring-2 ring-[#FFF1D6]" : ""}`}
                  >{e.reviewStatus !== "approved" ? <span aria-hidden>×</span> : found.recording(e) ? <Play className="h-3.5 w-3.5 fill-current" aria-hidden /> : <span aria-hidden>✓</span>}</button>
                ))}
              </div>
              </div>
            </div>
          ))}
          <div className="min-h-28 py-5 text-sm" aria-live="polite">
            {error ? <p className="text-[#FF8B92]">{error}</p> : at ? (
              <>
                <p className="line-clamp-2">{at.text}</p>
                <p className="mt-1 text-[#FFF1D6]/70">{at.reviewStatus === "approved" ? "Kept" : "Not kept"}{at.rating ? `, rated ${at.rating} of 5` : ""}. {at.durationSec.toFixed(1)} s, <span className="capitalize">{at.speaker.split("_")[0]}</span>&rsquo;s voice.</p>
                {at.notes.trim() && <p className="mt-1 text-[#FFF1D6]/70">The listener wrote: &ldquo;{at.notes.trim()}&rdquo;</p>}
              </>
            ) : <p className="text-[#FFF1D6]/70">Each square is one recording. Press a green one with an arrow to hear it.</p>}
          </div>
        </div>
      </section>
      <Waits />
    </div>
  );
}

const W = 720, H = 280, L = 64, B = 26;
/** Every request, by how much speech came back and how long it took. */
function Waits() {
  const [at, setAt] = useState<Heard | null>(null);
  const { short, long, all } = found;
  const top = useMemo(() => Math.ceil(Math.max(...all.map((e) => e.latencyMs)) / 500) * 500, [all]);
  const far = Math.ceil(Math.max(...all.map((e) => e.durationSec)) / 2) * 2;
  const x = (s: number) => L + (s / far) * (W - L - 12), y = (ms: number) => H - B - (ms / top) * (H - B - 12);
  return (
    <figure className={`${GLASS} p-5 sm:p-8`}>
      <figcaption>
        <h2 className="font-display text-2xl font-bold">You wait about {(short / 1000).toFixed(1)} s for a short line, {(long / 1000).toFixed(1)} s for a long one.</h2>
        <p className="mb-3 max-w-2xl text-sm text-[#FFF1D6]/75">Middle values for lines under 3 seconds and over 5. Each dot is one of the same {all.length} requests to bulbul:v4-flash, sent from our own server.</p>
      </figcaption>
      <div className="relative" onPointerLeave={() => setAt(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Waiting time against length of speech. Short lines ${short} milliseconds, long lines ${long} milliseconds, in the middle.`}>
          {Array.from({ length: top / 500 + 1 }, (_, i) => i * 500).map((ms) => <g key={ms}><line x1={L} x2={W - 12} y1={y(ms)} y2={y(ms)} stroke="#FFF1D6" strokeOpacity={ms ? 0.1 : 0.35} /><text x={L - 8} y={y(ms) + 4} textAnchor="end" fontSize="11" className="max-sm:text-[24px]" fill="#FFF1D6" fillOpacity="0.7">{ms / 1000} s</text></g>)}
          {Array.from({ length: far / 2 + 1 }, (_, i) => i * 2).map((s) => <text key={s} x={x(s)} y={H - 4} textAnchor="middle" fontSize="11" className="max-sm:text-[24px]" fill="#FFF1D6" fillOpacity="0.7">{s}</text>)}
          {all.map((e, i) => (
            <g key={i} onPointerEnter={() => setAt(e)}><circle cx={x(e.durationSec)} cy={y(e.latencyMs)} r="8" fill="transparent" /><circle cx={x(e.durationSec)} cy={y(e.latencyMs)} r={at === e ? 7 : 5} className="max-sm:[r:8px]" fill="#9B78FF" stroke="#15172B" strokeWidth="2" /></g>
          ))}
        </svg>
        {at && <p className="pointer-events-none absolute z-10 w-52 -translate-x-1/2 -translate-y-full rounded-md bg-[#2A2F57] px-3 py-2 text-xs shadow-lg" style={{ left: `clamp(6.5rem, ${(x(at.durationSec) / W) * 100}%, calc(100% - 6.5rem))`, top: `calc(${(y(at.latencyMs) / H) * 100}% - 12px)` }}><b>{at.latencyMs} ms</b> for {at.durationSec.toFixed(1)} s<span className="line-clamp-2 text-[#FFF1D6]/75">{at.text}</span></p>}
      </div>
      <p className="mt-1 text-right text-xs text-[#FFF1D6]/75">seconds of speech made</p>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-xs font-bold text-[#FFCA58]">See the numbers</summary>
        <div className="mt-2 max-h-72 overflow-auto"><table className="w-full text-left text-xs"><thead><tr><th scope="col" className="pr-4">Line</th><th scope="col" className="pr-4">Speech</th><th scope="col">Wait</th></tr></thead>
          <tbody>{all.map((e, i) => <tr key={i} className="border-t border-[#FFF1D6]/10"><td className="py-1 pr-4">{e.text}</td><td className="whitespace-nowrap pr-4 tabular-nums">{e.durationSec.toFixed(1)} s</td><td className="whitespace-nowrap tabular-nums">{e.latencyMs} ms</td></tr>)}</tbody></table></div>
      </details>
    </figure>
  );
}
