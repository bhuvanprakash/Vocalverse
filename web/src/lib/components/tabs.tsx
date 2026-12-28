"use client";

import React, { useEffect, useState } from "react";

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

export function Tabs<T extends string>({ tabs, tab, onTab, accent }: { tabs: readonly (readonly [T, string])[]; tab: T; onTab: (id: T) => void; accent: string }) {
  return (
    <div role="tablist" className="mb-8 flex gap-6 overflow-x-auto border-b border-[#FFF1D6]/15 print:hidden">
      {tabs.map(([id, label]) => (
        <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => onTab(id)} style={{ borderColor: tab === id ? accent : "transparent" }} className={`-mb-px whitespace-nowrap border-b-4 pb-2 font-display text-xl font-bold focus-visible:outline-2 focus-visible:outline-[#FFCA58] ${tab === id ? "" : "text-[#FFF1D6]/60 hover:text-[#FFF1D6]"}`}>{label}</button>
      ))}
    </div>
  );
}
