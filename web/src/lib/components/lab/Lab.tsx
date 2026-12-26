"use client";

import React, { useCallback, useEffect, useState } from "react";
import { db } from "@/lib/project/db";
import { upgradeRun, type Experiment } from "@/lib/lab/experiments";
import { studio } from "@/lib/project/store";
import { Experiments } from "./Experiments";
import { Challenge } from "./Challenge";
import { FoleyLab } from "./FoleyLab";
import { VoiceDna } from "./VoiceDna";
import { Products } from "./Products";
import { Report } from "./Report";

const TABS = [["experiments", "Experiments"], ["foley", "Foley Lab"], ["voices", "Voice DNA"], ["challenge", "Blind challenge"], ["report", "Beta report"], ["products", "Sarvam products"]] as const;

export function Lab() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("experiments");
  const [list, setList] = useState<Experiment[]>([]);
  const [error, setError] = useState("");
  const refresh = useCallback(() => db.all<Experiment>("experiments").then((l) => setList(l.map(upgradeRun).sort((a, b) => b.at.localeCompare(a.at))), (e: Error) => setError(e.message)), []);
  useEffect(() => { void studio.checkLive(); void refresh(); }, [refresh]);
  return (
    <div>
      <div role="tablist" className="mb-6 flex gap-6 overflow-x-auto border-b border-[#FFF1D6]/15 print:hidden">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`-mb-px whitespace-nowrap border-b-4 pb-2 font-display text-xl font-bold ${tab === id ? "border-[#9B78FF]" : "border-transparent text-[#FFF1D6]/60 hover:text-[#FFF1D6]"}`}>{label}</button>
        ))}
      </div>
      {error && <p role="alert" className="mb-4 text-sm text-[#FF8B92]">{error}</p>}
      {tab === "experiments" && <Experiments list={list} refresh={refresh} />}
      {tab === "foley" && <FoleyLab list={list} refresh={refresh} />}
      {tab === "voices" && <VoiceDna list={list} refresh={refresh} />}
      {tab === "challenge" && <Challenge />}
      {tab === "products" && <Products />}
      {tab === "report" && <Report list={list} />}
    </div>
  );
}
