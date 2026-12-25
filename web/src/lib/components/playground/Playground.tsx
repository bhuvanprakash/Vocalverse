"use client";

import React, { useEffect, useState } from "react";
import { studio } from "@/lib/project/store";
import { MouthMachine } from "./MouthMachine";
import { Miscast } from "./Miscast";

export function Playground() {
  const [tab, setTab] = useState<"miscast" | "machine">("miscast");
  useEffect(() => { void studio.checkLive(); }, []);
  return (
    <div>
      <div role="tablist" className="mb-6 flex gap-6 border-b border-[#FFF1D6]/15">
        {([["miscast", "Miscast"], ["machine", "Mouth Machine"]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`-mb-px border-b-4 pb-2 font-display text-xl font-bold ${tab === id ? "border-[#E4414C]" : "border-transparent text-[#FFF1D6]/60 hover:text-[#FFF1D6]"}`}>{label}</button>
        ))}
      </div>
      {tab === "miscast" ? <Miscast /> : <MouthMachine />}
    </div>
  );
}
