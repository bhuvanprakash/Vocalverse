"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, RotateCcw, FlaskConical, Play } from "lucide-react";
import takesSeed from "@content/takes.json";
import { buildBlindTrials, computeLabSummary, recordTrialVote, trialsToCsv } from "@/lib/lab/results";
import { clearLabVotes, loadLabVotes, saveLabVote } from "@/lib/lab/storage";
import { downloadJson } from "@/lib/audio/export";
import { ACTOR_IDS, type ActorId, type LabTrial, type TakesManifest } from "@/lib/types";

const MANIFEST = takesSeed as TakesManifest;

export function BlindTest() {
  const [trials, setTrials] = useState<LabTrial[]>([]);
  const [savedVotes, setSavedVotes] = useState<LabTrial[]>([]);
  const [index, setIndex] = useState(0);
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);

  useEffect(() => {
    void loadLabVotes().then((votes) => {
      setSavedVotes(votes);
      setTrials(buildBlindTrials(MANIFEST.approved, 2026));
    });
  }, []);

  const current = trials[index];
  const summary = computeLabSummary(savedVotes);

  const playCurrent = () => {
    if (!current) return;
    const take = MANIFEST.approved.find((t) => t.id === current.takeId);
    if (!take) return;
    audioEl?.pause();
    const el = new Audio(take.url);
    setAudioEl(el);
    void el.play().catch(() => {});
  };

  const handleVote = async (guess: ActorId) => {
    if (!current || current.guess !== undefined) return;
    const updated = recordTrialVote(current, guess);
    await saveLabVote(updated);
    setTrials((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    setSavedVotes((prev) => [...prev.filter((v) => v.id !== updated.id), updated]);
  };

  const handleReset = async () => {
    await clearLabVotes();
    setSavedVotes([]);
    setTrials(buildBlindTrials(MANIFEST.approved, Date.now()));
    setIndex(0);
  };

  const exportCsv = () => {
    const csv = trialsToCsv(savedVotes);
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "vocalverse-lab-votes.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <main className="min-h-screen bg-[#15172B] text-[#FFF1D6] px-5 py-8 sm:px-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#FFF1D6]/10 pb-4">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FFCA58] hover:underline mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Back to Platform Zero
            </Link>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight flex items-center gap-2">
              <FlaskConical className="w-6 h-6 text-[#54D6A5]" aria-hidden="true" />
              Blind Listening Lab
            </h1>
            <p className="text-xs text-[#FFF1D6]/65 mt-1">
              Approved Foley only. Local trials stored in IndexedDB (not unique listeners). Never seeded with fake votes.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => downloadJson("vocalverse-lab-votes.json", savedVotes)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#FFF1D6]/20 px-3 py-1.5 text-xs font-bold hover:border-[#54D6A5]"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              JSON
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#FFF1D6]/20 px-3 py-1.5 text-xs font-bold hover:border-[#54D6A5]"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => void handleReset()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4414C]/40 px-3 py-1.5 text-xs font-bold text-[#E4414C] hover:bg-[#E4414C]/10"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset
            </button>
          </div>
        </header>

        {!current ? (
          <section className="rounded-2xl border border-[#9B78FF]/40 bg-[#1C1F38] p-8 text-center space-y-3">
            <h2 className="text-lg font-black text-[#FFCA58]">No approved Foley clips loaded yet</h2>
            <p className="text-sm text-[#FFF1D6]/75 max-w-xl mx-auto">
              Run <code className="rounded bg-[#15172B] px-2 py-0.5 text-[#54D6A5]">python3 tools/audition.py --subset core</code>{" "}
              and approve cleared takes with{" "}
              <code className="rounded bg-[#15172B] px-2 py-0.5 text-[#54D6A5]">python3 tools/approve.py</code> to unlock blind trials.
              This lab deliberately shows zero fabricated results when empty.
            </p>
          </section>
        ) : (
          <section className="rounded-2xl border border-[#FFCA58]/30 bg-[#1C1F38] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-widest text-[#FFCA58]">
                Trial {index + 1} / {trials.length} · {current.processing}
              </span>
              <button
                type="button"
                onClick={playCurrent}
                className="inline-flex items-center gap-2 rounded-full bg-[#E4414C] px-5 py-2 text-xs font-black uppercase tracking-wider text-[#FFF1D6]"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                Play mystery voice
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {current.choices.map((choice) => {
                const chosen = current.guess === choice;
                const reveal = current.guess !== undefined;
                const isTarget = choice === current.target;
                return (
                  <button
                    key={choice}
                    type="button"
                    disabled={reveal}
                    onClick={() => void handleVote(choice)}
                    className={`rounded-xl border px-4 py-3 text-sm font-black uppercase tracking-wider transition ${
                      reveal && isTarget
                        ? "border-[#54D6A5] bg-[#54D6A5]/20 text-[#54D6A5]"
                        : reveal && chosen
                        ? "border-[#E4414C] bg-[#E4414C]/20 text-[#E4414C]"
                        : "border-[#FFF1D6]/20 bg-[#15172B] hover:border-[#FFCA58]"
                    }`}
                  >
                    {choice}
                  </button>
                );
              })}
            </div>
            {current.guess && index < trials.length - 1 && (
              <button
                type="button"
                onClick={() => setIndex((i) => i + 1)}
                className="rounded-lg bg-[#FFCA58] px-4 py-2 text-xs font-black text-[#15172B]"
              >
                Next trial
              </button>
            )}
          </section>
        )}

        {/* Confusion Matrix */}
        <section className="rounded-2xl border border-[#FFF1D6]/10 bg-[#1C1F38] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-black uppercase tracking-widest text-[#FFCA58]">
              Confusion Matrix (actual rows, guessed columns)
            </h2>
            <span className="text-xs text-[#FFF1D6]/70">
              {summary.totalAnswered} local trial(s) · Accuracy:{" "}
              {summary.totalAnswered ? `${Math.round(summary.accuracy * 100)}%` : "n/a (small sample)"}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[10px] border-collapse">
              <thead>
                <tr>
                  <th className="text-left p-1.5 text-[#FFF1D6]/60">Actual \ Guess</th>
                  {ACTOR_IDS.map((col) => (
                    <th key={col} className="p-1.5 text-[#FFF1D6]/60 uppercase">
                      {col.slice(0, 4)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ACTOR_IDS.map((row) => (
                  <tr key={row} className="border-t border-[#FFF1D6]/5">
                    <td className="p-1.5 font-bold uppercase text-[#FFF1D6]/85">{row}</td>
                    {ACTOR_IDS.map((col) => {
                      const count = summary.matrix[row][col];
                      return (
                        <td
                          key={col}
                          className={`p-1.5 text-center font-mono ${
                            count > 0 && row === col
                              ? "text-[#54D6A5] font-bold"
                              : count > 0
                              ? "text-[#E4414C]"
                              : "text-[#FFF1D6]/25"
                          }`}
                        >
                          {count}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
