"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Button, LANGUAGE_NAMES, Modal } from "@/lib/components/ui";
import type { Buffers } from "@/lib/audio/graph";
import { renderProject } from "@/lib/audio/render";
import { previewBuffer, stopPreview } from "@/lib/project/assets";
import { alone, STEP_NAME, stepsOf, windowOf, without, type Step } from "@/lib/project/reveal";
import type { Project } from "@/lib/project/schema";
import { takesOf } from "@/lib/project/takes";

const STAGES = [
  { id: "voice", name: "Original voice", note: "The recording, exactly as Bulbul made it" },
  { id: "processed", name: "Processed voice", note: "This performer alone, with the steps below" },
  { id: "world", name: "Complete environment", note: "The same moment, with everyone" },
] as const;
type Stage = (typeof STAGES)[number]["id"];

/** From one voice saying words to the weather, one step at a time. */
export function RevealVoice({ project, clipId, buffers, onClose, onLab }: { project: Project; clipId: string; buffers: Buffers; onClose: () => void; onLab?: () => void }) {
  const clip = project.clips.find((c) => c.id === clipId)!, who = project.performers.find((a) => a.id === clip.performerId)!;
  const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
  const steps = useMemo(() => stepsOf(project, clipId), [project, clipId]);
  const takes = takesOf(project, clip).filter((t) => t.assetId !== clip.assetId && buffers.get(t.assetId));
  const [off, setOff] = useState<ReadonlySet<Step>>(new Set());
  const [playing, setPlaying] = useState<Stage | string | null>(null);
  const [error, setError] = useState("");
  const turn = useRef(0);
  const made = useRef(new Map<string, AudioBuffer>());
  useEffect(() => { const t = turn; return () => { t.current += 1; stopPreview(); }; }, []);

  const play = async (stage: Stage | string, without_ = off) => {
    const mine = (turn.current += 1);
    stopPreview();
    setError("");
    setPlaying(stage);
    try {
      let buf: AudioBuffer | undefined;
      if (stage === "processed" || stage === "world") {
        const key = `${stage}:${[...without_].sort().join()}`;
        buf = made.current.get(key);
        if (!buf) {
          const plain = without(project, clipId, without_), p = stage === "world" ? plain : alone(plain, clipId);
          const { wav } = await renderProject(p, buffers, windowOf(p, clipId));
          buf = await new OfflineAudioContext(2, 1, 44_100).decodeAudioData(await wav.arrayBuffer());
          made.current.set(key, buf);
        }
      } else buf = buffers.get(stage === "voice" ? clip.assetId! : stage);
      if (!buf) throw new Error("That recording is not in this browser.");
      if (turn.current === mine) await previewBuffer(buf, undefined, { seconds: 8 });
    } catch (err) {
      if (turn.current === mine) setError(err instanceof Error ? err.message : "That could not be played.");
    }
    if (turn.current === mine) setPlaying(null);
  };
  const halt = () => { turn.current += 1; stopPreview(); setPlaying(null); };
  const flip = (s: Step) => {
    const next = new Set(off);
    if (!next.delete(s)) next.add(s);
    setOff(next);
    // Hearing the difference at once is the whole point of the switch.
    void play(playing === "world" ? "world" : "processed", next);
  };

  return (
    <Modal title="Reveal the voice" open wide onClose={onClose}>
      <div className="space-y-6">
        <div>
          <p className="font-display text-3xl font-bold leading-tight" lang={asset?.language || undefined}>{clip.text || "An imported sound"}</p>
          <p className="mt-2 text-sm text-[#FFF1D6]/75">
            {asset?.source === "import" ? `An imported recording, performed as ${who.name}.` : <>This is a voice made by a speech model saying these words, not a recording of the real thing. {asset?.speaker.replaceAll("_", " ")}{asset?.model ? `, ${asset.model}` : ""}{asset?.language ? `, ${LANGUAGE_NAMES[asset.language] ?? asset.language}` : ""}, as {who.name}.</>}
          </p>
        </div>
        <ol className="grid gap-3 sm:grid-cols-3">
          {STAGES.map((s) => (
            <li key={s.id}>
              <button type="button" aria-pressed={playing === s.id} onClick={() => (playing === s.id ? halt() : void play(s.id))} className={`h-full w-full rounded-md p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFCA58] ${playing === s.id ? "bg-[#FFCA58] text-[#15172B]" : "bg-[#2A2F57] hover:bg-[#363c6e]"}`}>
                <span className="block font-display text-xl font-bold leading-tight">{s.name}</span>
                <span className="text-xs opacity-80">{playing === s.id ? "Playing. Press to stop" : s.note}</span>
              </button>
            </li>
          ))}
        </ol>
        {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
        <div>
          <h3 className="font-display text-xl font-bold">What was done to it</h3>
          {steps.length ? (
            <ul className="mt-2 divide-y divide-[#FFF1D6]/12">
              {steps.map(({ step, what }) => (
                <li key={step}>
                  <label className="flex min-h-12 cursor-pointer items-center gap-3 py-2">
                    <input type="checkbox" role="switch" className="h-5 w-5 accent-[#54D6A5]" checked={!off.has(step)} onChange={() => flip(step)} />
                    <span className={off.has(step) ? "opacity-50" : ""}><b>{STEP_NAME[step]}</b><br /><span className="text-sm text-[#FFF1D6]/75">{what}</span></span>
                  </label>
                </li>
              ))}
            </ul>
          ) : <p className="mt-1 text-sm text-[#FFF1D6]/75">Nothing. It plays as it was recorded.</p>}
          <p className="mt-2 text-xs text-[#FFF1D6]/65">{clip.loop ? "The silence around the recording is trimmed and its end is blended into its start over 30 ms, so it can repeat. " : ""}{clip.kind === "foley" ? "It also drops to 38% whenever someone speaks. " : ""}No other sound is mixed in.</p>
        </div>
        {takes.length > 0 && (
          <div>
            <h3 className="mb-2 font-display text-xl font-bold">Other takes that were not used</h3>
            <div className="flex flex-wrap gap-2">{takes.map((t, i) => <Button key={t.id} on={playing === t.assetId} onClick={() => (playing === t.assetId ? halt() : void play(t.assetId))}>Take {i + 1}, {t.duration.toFixed(1)} s</Button>)}</div>
          </div>
        )}
        {onLab && <Button onClick={() => { halt(); onLab(); }}>Look closer: waveform, spectrogram and problems</Button>}
      </div>
    </Modal>
  );
}
