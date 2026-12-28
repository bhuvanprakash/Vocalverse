"use client";

import React, { useEffect, useState } from "react";
import type { LucideIcon } from "lucide-react";

/** Tabs that live in the address, so a link can open one. */
export function useTab<T extends string>(ids: readonly T[]): [T, (id: T) => void] {
  const [tab, setTab] = useState<T>(ids[0]);
  useEffect(() => {
    const read = () => { const h = location.hash.slice(1) as T; if (ids.includes(h)) setTab(h); };
    read();
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return [tab, (id) => { setTab(id); history.replaceState(null, "", `#${id}`); }];
}

export function Tabs<T extends string>({ tabs, tab, onTab, accent, icons }: { tabs: readonly (readonly [T, string])[]; tab: T; onTab: (id: T) => void; accent: string; icons?: Record<string, LucideIcon> }) {
  return (
    <div role="tablist" className={`mb-8 flex ${icons ? "gap-5" : "gap-6"} overflow-x-auto border-b border-[#FFF1D6]/15 print:hidden`}>
      {tabs.map(([id, label]) => { const Icon = icons?.[id]; return (
        <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => onTab(id)} style={{ borderColor: tab === id ? accent : "transparent" }} className={`-mb-px whitespace-nowrap border-b-4 pb-2 font-display ${icons ? "text-lg" : "text-xl"} font-bold focus-visible:outline-2 focus-visible:outline-[#FFCA58] ${tab === id ? "" : "text-[#FFF1D6]/60 hover:text-[#FFF1D6]"}`}>{Icon && <Icon className="mr-1.5 inline h-[18px] w-[18px] align-[-3px]" style={{ color: tab === id ? accent : undefined }} aria-hidden />}{label}</button>
      ); })}
    </div>
  );
}
