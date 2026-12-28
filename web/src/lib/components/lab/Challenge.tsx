"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Play, X } from "lucide-react";
import { SOUND_ICON } from "./glyphs";
import { EngineTest } from "./EngineTest";
import auditions from "@content/auditions.json";
import { Button, Modal } from "@/lib/components/ui";
import { SHOW_TAKES } from "@/lib/store/show";
import { addAsset, assetBuffers, previewBuffer, requestSpeech } from "@/lib/project/assets";
import { stationPerformer, voiceRequest } from "@/lib/project/cast";
import { connectEffect } from "@/lib/audio/graph";
import { computeLabSummary, recordTrialVote, seededShuffle, trialsToCsv } from "@/lib/lab/results";
import { clearLabVotes, loadLabVotes, saveLabVote } from "@/lib/lab/storage";
import { download } from "@/lib/project/files";
import type { Effect } from "@/lib/project/schema";
import { useStudio } from "@/lib/project/store";
import { ACTOR_IDS, type ActorId, type LabTrial } from "@/lib/types";

/** Chai and the announcer speak words, which would give them away. */
const SOUNDS = ACTOR_IDS.filter((id) => id !== "chai" && id !== "announcer");
const LABEL: Record<ActorId, string> = { train: "Train", rain: "Rain", bell: "Bell", pigeon: "Pigeon", steps: "Footsteps", thunder: "Thunder", clock: "Clock", wind: "Wind", chai: "Chai seller", announcer: "Announcer" };
const TREAT: Partial<Record<ActorId, Effect>> = { train: "dark", thunder: "dark", wind: "hall", bell: "hall", steps: "hall", rain: "radio", clock: "radio", pigeon: "radio" };
const EXPLAIN: Record<Effect, string> = {
  none: "", dark: "a low-pass filter at 1.4 kHz, as if through a wall", hall: "three short echoes, like an empty hall", radio: "only 450 Hz to 2.8 kHz kept, like a loudspeaker", robot: "ring modulation at 62 Hz",
};
const LINES = Object.fromEntries(auditions.filter((a) => a.id.endsWith("-2")).map((a) => [a.actor, a.text])) as Record<ActorId, string>;

interface Sound { actor: ActorId; assetId: string; speaker: string }

export function Challenge() {
  const live = useStudio((s) => s.live);
  const [sounds, setSounds] = useState<Sound[]>([]);
  const [votes, setVotes] = useState<LabTrial[]>([]);
  const [others, setOthers] = useState<LabTrial[]>([]);
  const [trials, setTrials] = useState<LabTrial[]>([]);
  const [at, setAt] = useState(0);
  const [heard, setHeard] = useState(false);
  const [loading, setLoading] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { void loadLabVotes().then(setVotes); }, []);

  const deal = useCallback((pool: Sound[]) => {
    const seed = Date.now() >>> 0;
    const session = seed.toString(36);
    setTrials(seededShuffle(pool, seed).map((s, i) => ({
      id: `${session}-${i}`, takeId: s.assetId, target: s.actor,
      choices: seededShuffle([s.actor, ...seededShuffle(SOUNDS.filter((a) => a !== s.actor), seed + i * 31 + 7).slice(0, 3)], seed + i * 13),
      processing: (seed + i) % 2 ? "processed" : "raw", timestamp: Date.now(),
    })));
    setAt(0);
    setHeard(false);
  }, []);

  const prepare = async () => {
    setLoading(true);
    setError("");
    const got: Sound[] = [];
    await Promise.all(SOUNDS.map(async (actor) => {
      try {
        const approved = SHOW_TAKES.find((t) => t.actor === actor && t.kind === "foley");
        const cast = stationPerformer(actor);
        if (!approved && !live) return;
        const said = approved ? null : await requestSpeech({ text: LINES[actor], language: "hi-IN", voice: voiceRequest(cast) });
        const blob = said?.blob ?? (await (await fetch(approved!.url)).blob());
        const speaker = said?.speaker ?? approved!.speaker ?? "local recording";
        // A fixed id per performance, so replaying the challenge stores nothing new.
        const { asset } = await addAsset(blob, { text: LINES[actor], speaker, model: said?.model ?? "approved take", language: "hi-IN", latencyMs: null, source: "bulbul" }, `challenge-${actor}`);
        got.push({ actor, assetId: asset.id, speaker });
      } catch (err) {
        setError(`${LABEL[actor]}: ${err instanceof Error ? err.message : "failed"}`);
      }
    }));
    setSounds(got);
    if (got.length) deal(got);
    setLoading(false);
  };

  const now = trials[at];
  const play = (processed: boolean) => {
    const buf = now && assetBuffers.get(now.takeId);
    if (!buf) return;
    setHeard(true);
    void previewBuffer(buf, processed ? (ctx, i, o) => connectEffect(ctx, TREAT[now.target] ?? "radio", i, o) : undefined).catch((e: Error) => setError(e.message));
  };
  const answer = async (guess: ActorId) => {
    const done = recordTrialVote(now, guess);
    setTrials((t) => t.map((k, i) => (i === at ? done : k)));
    await saveLabVote(done);
    setVotes(await loadLabVotes());
  };
  const speaker = sounds.find((s) => s.assetId === now?.takeId)?.speaker ?? "";

  return (
    <div className="space-y-12">
      <EngineTest />
      <section aria-label="Challenge">
        {!now ? (
          <div className="relative isolate flex min-h-[26rem] flex-col justify-end gap-4 overflow-hidden rounded-2xl p-6 ring-1 ring-[#FFF1D6]/12 sm:p-10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/sets/station.jpg" alt="" className="absolute inset-0 -z-20 h-full w-full object-cover" />
            <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(75deg,#0E1020_20%,#0E1020b3_55%,#0E102026)] max-sm:bg-[#0E1020]/75" />
            <h2 className="max-w-xl font-display text-3xl font-extrabold leading-tight sm:text-5xl">Can you recognize a world made entirely of voices?</h2>
            <ul aria-label="What you might hear" className="flex max-w-md flex-wrap gap-2">{SOUNDS.map((a) => { const Icon = SOUND_ICON[a]!; return <li key={a} title={LABEL[a]} className="grid h-10 w-10 place-items-center rounded-full bg-[#FFF1D6]/12"><Icon className="h-5 w-5" aria-hidden /><span className="sr-only">{LABEL[a]}</span></li>; })}</ul>
            <p className="max-w-lg text-[#FFF1D6]/90">Eight sounds, each made by a person&apos;s voice. Some are raw, some went through an effect. Guess what they are playing.</p>
            <Button tone="main" className="self-start !px-6 !py-3 !text-base" disabled={loading || (!live && !SHOW_TAKES.length)} onClick={() => void prepare()}>{loading ? "Warming up…" : live ? "Start (up to 8 Bulbul requests)" : "Start"}</Button>
            {!live && !SHOW_TAKES.length && <p className="text-sm text-[#FFCA58]">There are no recorded sounds in this build, and live voices are off, so the challenge cannot start.</p>}
          </div>
        ) : (
          <div className="mx-auto max-w-2xl space-y-6 rounded-2xl bg-[#1C2040] p-5 ring-1 ring-[#FFF1D6]/12 sm:p-8">
            <h2 className="sr-only">Can you recognize a world made entirely of voices?</h2>
            <div className="flex items-center justify-between gap-4">
              <p className="font-display text-lg font-bold">Sound {at + 1} of {trials.length}</p>
              <ol aria-label={`${trials.filter((t) => t.correct).length} right so far`} className="flex gap-1.5">{trials.map((t, i) => <li key={t.id} className={`grid h-6 w-6 place-items-center rounded-full ${t.guess ? (t.correct ? "bg-[#54D6A5] text-[#15172B]" : "bg-[#E4414C] text-[#FFF1D6]") : i === at ? "border-2 border-[#FFCA58]" : "bg-[#FFF1D6]/12"}`}>{t.guess && (t.correct ? <Check className="h-4 w-4" aria-hidden /> : <X className="h-4 w-4" aria-hidden />)}</li>)}</ol>
            </div>
            <button type="button" onClick={() => play(now.processing === "processed")} className="mx-auto flex flex-col items-center gap-3 rounded-xl p-2 font-display text-xl font-bold focus-visible:outline-2 focus-visible:outline-[#FFCA58]">
              <span className="grid h-24 w-24 place-items-center rounded-full bg-[#FFCA58] text-[#15172B] ring-8 ring-[#FFCA58]/20 transition-shadow hover:ring-[14px] motion-reduce:transition-none"><Play className="h-10 w-10 translate-x-0.5 fill-current" aria-hidden /></span>{heard ? "Hear it again" : "Listen"}
            </button>
            <div className="grid grid-cols-2 gap-3">
              {now.choices.map((c) => {
                const right = now.guess && c === now.target;
                const wrong = now.guess === c && !now.correct, Icon = SOUND_ICON[c];
                return (
                  <button key={c} type="button" disabled={!heard || Boolean(now.guess)} onClick={() => void answer(c)}
                    className={`flex items-center gap-3 rounded-lg border-2 px-4 py-4 text-left font-display text-xl font-bold transition-colors focus-visible:outline-2 focus-visible:outline-[#FFCA58] ${right ? "border-[#54D6A5] text-[#54D6A5]" : wrong ? "border-[#E4414C] text-[#FF8B92]" : "border-[#FFF1D6]/25 enabled:hover:border-[#FFCA58] disabled:opacity-50"}`}>
                    {Icon && <Icon className="h-6 w-6 shrink-0" aria-hidden />}<span>{LABEL[c]}{right ? ", correct" : wrong ? ", your guess" : ""}</span>
                  </button>
                );
              })}
            </div>
            {now.guess && (
              <div role="status" className="space-y-3 border-l-4 border-[#FFCA58] pl-4">
                <p>That was <b>{LABEL[now.target]}</b>, played by <b>{stationPerformer(now.target).name}</b> (voice: {speaker.replaceAll("_", " ")}). They were asked to say “{LINES[now.target]}”.</p>
                <p className="text-sm text-[#FFF1D6]/75">You heard the {now.processing} voice.{now.processing === "processed" ? ` The effect: ${EXPLAIN[TREAT[now.target] ?? "radio"]}.` : ""}</p>
                {at === trials.length - 1 && <p className="font-display text-2xl font-extrabold">You got {trials.filter((t) => t.correct).length} of {trials.length}.</p>}
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => play(false)}>Raw voice</Button>
                  <Button onClick={() => play(true)}>Processed</Button>
                  <Button tone="main" onClick={() => { if (at < trials.length - 1) { setAt(at + 1); setHeard(false); } else deal(sounds); }}>{at < trials.length - 1 ? "Next sound" : "Play another round"}</Button>
                </div>
              </div>
            )}
          </div>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-[#FF8B92]">{error}</p>}
      </section>

      <Results votes={votes} title="Your answers" note="From this browser only. One person can answer many times, so these are answers, not listeners." />
      {others.length > 0 && <Results votes={[...votes, ...others]} title="Combined with imported answers" note={`${others.length} imported and ${votes.length} from this browser.`} />}
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={!votes.length} onClick={() => download(new Blob([JSON.stringify(votes, null, 2)], { type: "application/json" }), "vocalverse-answers.json")}>Export JSON</Button>
        <Button disabled={!votes.length} onClick={() => download(new Blob([trialsToCsv(votes)], { type: "text/csv" }), "vocalverse-answers.csv")}>Export CSV</Button>
        <label className="cursor-pointer rounded-md px-3 py-1.5 text-xs font-bold text-[#FFF1D6]/80 focus-within:outline-2 focus-within:outline-[#FFCA58] hover:bg-[#FFF1D6]/10">
          Add someone else&apos;s answers
          <input type="file" accept="application/json,.json" className="sr-only" onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              const raw: unknown = JSON.parse(await f.text());
              const known = (v: unknown): v is ActorId => ACTOR_IDS.includes(v as ActorId);
              const ok = (Array.isArray(raw) ? (raw as LabTrial[]) : []).filter((t) => t && typeof t.id === "string" && known(t.target) && known(t.guess) && (t.processing === "raw" || t.processing === "processed"));
              if (!ok.length) throw new Error();
              const have = new Set([...votes, ...others].map((v) => v.id));
              setOthers((o) => [...o, ...ok.filter((t) => !have.has(t.id))]);
            } catch {
              setError("That is not an answers file exported from this lab.");
            }
          }} />
        </label>
        <Button tone="danger" disabled={!votes.length} onClick={() => setClearing(true)}>Clear my answers</Button>
      </div>
      <Modal title="Clear your answers?" open={clearing} onClose={() => setClearing(false)}>
        <p className="mb-4 text-sm">{votes.length} answers will be deleted from this browser. This cannot be undone.</p>
        <Button tone="danger" onClick={() => void clearLabVotes().then(() => { setVotes([]); setClearing(false); })}>Clear them</Button>
      </Modal>
    </div>
  );
}

function Results({ votes, title, note }: { votes: LabTrial[]; title: string; note: string }) {
  const s = useMemo(() => computeLabSummary(votes), [votes]);
  const seen = SOUNDS.filter((a) => s.perClass.find((c) => c.actor === a)?.total);
  const rate = (hit: number, of: number) => (of ? `${Math.round((hit / of) * 100)}% of ${of}` : "no answers");
  if (!s.totalAnswered) return <section aria-label={title}><h2 className="font-display text-2xl font-bold">{title}</h2><p className="mt-1 text-[#FFF1D6]/80">None yet. As you play, this shows which sounds fool you and what you mistake them for.</p></section>;
  return (
    <section aria-label={title}>
      <h2 className="font-display text-2xl font-bold">{title}</h2>
      <dl className="my-4 grid gap-x-8 gap-y-4 sm:grid-cols-3">
        {([["Correct", s.correctCount, s.totalAnswered], ["Raw voices", s.byProcessing.raw.correct, s.byProcessing.raw.answered], ["Processed", s.byProcessing.processed.correct, s.byProcessing.processed.answered]] as const).map(([k, hit, of]) => (
          <div key={k}>
            <dt className="text-sm text-[#FFF1D6]/80">{k}</dt>
            <dd><b className="font-display text-3xl font-extrabold">{of ? `${Math.round((hit / of) * 100)}%` : "None"}</b> <span className="text-sm text-[#FFF1D6]/75">{of ? `of ${of}` : "heard yet"}</span>
              <span aria-hidden className="relative mt-1 block h-2.5 rounded-full bg-[#FFF1D6]/12"><span className="absolute inset-y-0 left-0 rounded-full bg-[#54D6A5]" style={{ width: `${of ? (hit / of) * 100 : 0}%` }} /><span className="absolute -inset-y-1 left-1/4 w-0.5 bg-[#FFF1D6]" /></span></dd>
          </div>
        ))}
      </dl>
      <p className="text-sm">The white line marks 25%, what guessing would score.</p>
      <p className="text-xs text-[#FFF1D6]/65">{note}{s.totalAnswered < 30 ? " Too few to draw a conclusion." : ""}</p>
      <div className="mt-4 overflow-x-auto">
        <table className="text-sm">
          <caption className="mb-1 text-left text-xs text-[#FFF1D6]/65">Confusion matrix. Rows are what it was, columns are what was guessed.</caption>
          <thead><tr><td />{SOUNDS.map((c) => <th key={c} scope="col" className="px-2 py-1 text-xs font-normal text-[#FFF1D6]/75">{LABEL[c]}</th>)}<th scope="col" className="px-2 text-xs">Correct</th></tr></thead>
          <tbody>
            {seen.map((r) => {
              const total = s.perClass.find((c) => c.actor === r)!.total;
              return (
                <tr key={r}>
                  <th scope="row" className="pr-3 text-left text-xs">{LABEL[r]}</th>
                  {SOUNDS.map((c) => {
                    const n = s.matrix[r][c];
                    return <td key={c} className="h-9 min-w-10 border border-[#15172B] text-center tabular-nums" style={{ background: n ? `rgb(${r === c ? "84 214 165" : "228 65 76"} / ${0.25 + 0.6 * (n / total)})` : "#1C2040" }}>{n || ""}</td>;
                  })}
                  <td className="px-2 text-xs tabular-nums">{rate(s.matrix[r][r], total)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
