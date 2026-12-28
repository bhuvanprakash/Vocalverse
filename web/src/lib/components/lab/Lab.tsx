"use client";

import React, { useCallback, useEffect, useState } from "react";
import { db } from "@/lib/project/db";
import { upgradeRun, type Experiment } from "@/lib/lab/experiments";
import { studio } from "@/lib/project/store";
import { Tabs, useTab } from "@/lib/components/tabs";
import { Findings } from "./Findings";
import { Experiments } from "./Experiments";
import { Challenge } from "./Challenge";
import { FoleyLab } from "./FoleyLab";
import { VoiceDna } from "./VoiceDna";
import { Products } from "./Products";
import { Report } from "./Report";
import { TAB_ICON } from "./glyphs";

const TABS = [["findings", "Findings"], ["experiments", "Experiments"], ["foley", "Foley Lab"], ["voices", "Voice DNA"], ["challenge", "Blind challenge"], ["report", "Beta report"], ["products", "Sarvam products"]] as const;

export function Lab() {
  const [tab, setTab] = useTab(TABS.map(([id]) => id));
  const [list, setList] = useState<Experiment[]>([]);
  const [error, setError] = useState("");
  const refresh = useCallback(() => db.all<Experiment>("experiments").then((l) => setList(l.map(upgradeRun).sort((a, b) => b.at.localeCompare(a.at))), (e: Error) => setError(e.message)), []);
  useEffect(() => { void studio.checkLive(); void refresh(); }, [refresh]);
  return (
    <div>
      <Tabs tabs={TABS} tab={tab} onTab={setTab} accent="#9B78FF" icons={TAB_ICON} />
      {error && <p role="alert" className="mb-4 text-sm text-[#FF8B92]">{error}</p>}
      {tab === "findings" && <Findings go={setTab} />}
      {tab === "experiments" && <Experiments list={list} refresh={refresh} />}
      {tab === "foley" && <FoleyLab list={list} refresh={refresh} />}
      {tab === "voices" && <VoiceDna list={list} refresh={refresh} />}
      {tab === "challenge" && <Challenge />}
      {tab === "products" && <Products />}
      {tab === "report" && <Report list={list} />}
    </div>
  );
}
