"use client";

import React, { useEffect } from "react";
import { Tabs, useTab } from "@/lib/components/tabs";
import { studio } from "@/lib/project/store";
import { BeatMachine } from "./BeatMachine";
import { Becoming } from "./Becoming";
import { MouthMachine } from "./MouthMachine";
import { Miscast } from "./Miscast";

const TABS = [["beat", "Beat Machine"], ["become", "Voice to sound"], ["miscast", "Miscast"], ["machine", "Mouth Machine"]] as const;

export function Playground() {
  const [tab, setTab] = useTab(TABS.map(([id]) => id));
  useEffect(() => { void studio.checkLive(); }, []);
  return (
    <div>
      <Tabs tabs={TABS} tab={tab} onTab={setTab} accent="#E4414C" />
      {tab === "beat" ? <BeatMachine /> : tab === "become" ? <Becoming /> : tab === "miscast" ? <Miscast /> : <MouthMachine />}
    </div>
  );
}
