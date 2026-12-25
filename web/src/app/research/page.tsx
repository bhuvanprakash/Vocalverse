"use client";

import React, { useEffect, useState } from "react";
import { SiteNav } from "@/lib/components/SiteNav";
import { BlindTest } from "@/lib/components/BlindTest";
import { buildResearchReport } from "@/lib/lab/results";
import { loadLabVotes } from "@/lib/lab/storage";
import { downloadJson } from "@/lib/audio/export";
import type { LabTrial } from "@/lib/types";

export default function ResearchPage() {
  const [votes, setVotes] = useState<LabTrial[]>([]);

  useEffect(() => {
    void loadLabVotes().then(setVotes);
  }, []);

  const report = buildResearchReport(votes);

  return (
    <div className="min-h-screen bg-[#15172B] text-[#FFF1D6]">
      <div className="mx-auto max-w-5xl space-y-4 px-5 pt-6 sm:px-10">
        <SiteNav current="research" />
        <section className="rounded-2xl border border-[#FFF1D6]/12 p-4">
          <h1 className="text-xl font-black tracking-tight">Research laboratory</h1>
          <p className="mt-1 text-sm text-[#FFF1D6]/70">
            Beta Testers track: find what Sarvam voices can and cannot do. Empty suites stay empty.
            Fabricated votes: {report.fabricatedVotes}.
          </p>
          <ul className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
            <li className="rounded-xl border border-[#FFF1D6]/10 p-3">
              <strong className="text-[#54D6A5]">Vocal Foley</strong>
              <p className="mt-1 text-[#FFF1D6]/65">{report.suites.vocalFoley}</p>
            </li>
            <li className="rounded-xl border border-[#FFF1D6]/10 p-3">
              <strong className="text-[#54D6A5]">Personality</strong>
              <p className="mt-1 text-[#FFF1D6]/65">{report.suites.personalityPreservation}</p>
            </li>
            <li className="rounded-xl border border-[#FFF1D6]/10 p-3">
              <strong className="text-[#9B78FF]">Multilingual</strong>
              <p className="mt-1 text-[#FFF1D6]/65">{report.suites.multilingualExpression}</p>
            </li>
            <li className="rounded-xl border border-[#FFF1D6]/10 p-3">
              <strong className="text-[#E4414C]">Failures</strong>
              <p className="mt-1 text-[#FFF1D6]/65">{report.suites.pronunciationFailures}</p>
            </li>
          </ul>
          <button
            type="button"
            onClick={() => downloadJson("vocalverse-research-report.json", report)}
            className="mt-3 rounded-full border border-[#FFCA58]/40 px-3 py-1.5 text-xs font-bold text-[#FFCA58]"
          >
            Export evaluation report
          </button>
        </section>
      </div>
      <BlindTest />
    </div>
  );
}
