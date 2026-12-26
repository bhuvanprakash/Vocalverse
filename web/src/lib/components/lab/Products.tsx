"use client";

import React, { useEffect, useState } from "react";
import type { integrations } from "@/lib/server/registry";

type Answer = ReturnType<typeof integrations>;
const STATE = {
  verified: ["Working", "Its last call from this server succeeded", "text-[#54D6A5]"],
  checked: ["Working", "", "text-[#54D6A5]"],
  configured: ["Ready, not used yet", "There is a key, but nothing has called it since the server started", "text-[#FFF1D6]"],
  available: ["Needs a key", "Built in, but this server has no Sarvam key", "text-[#FFCA58]"],
  disabled: ["Switched off", "Live calls are off on this server", "text-[#FFCA58]"],
  unavailable: ["Not working", "Its last call failed", "text-[#FF8B92]"],
} as const;
const day = (at: string) => new Date(at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const when = (at: string) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** Read from the server's own calls. Opening this page asks Sarvam nothing. */
export function Products() {
  const [got, setGot] = useState<Answer | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { fetch("/api/integrations").then((r) => r.json()).then(setGot, () => setError("The server did not answer.")); }, []);
  if (error) return <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>;
  if (!got) return <p className="text-sm text-[#FFF1D6]/70">Asking the server…</p>;
  return (
    <section aria-label="Sarvam products">
      <p className="mb-6 max-w-2xl text-sm text-[#FFF1D6]/75">A product counts as working only after it has done a real job. This server has made {got.calls} of the {got.budget} calls it may make in a day.</p>
      <ul className="divide-y divide-[#FFF1D6]/12">
        {got.products.map((p) => {
          const [name, why, tone] = p.module ? STATE[p.state] : (["Not connected", "", "text-[#FFF1D6]/60"] as const);
          return (
            <li key={p.product} className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[1fr_1.2fr]">
              <div><h2 className="font-display text-xl font-bold">{p.product}</h2><p className="text-sm text-[#FFF1D6]/75">{p.does}</p></div>
              <div className="text-sm">
                <p className={`font-bold ${tone}`}>{name}</p>
                <p className="text-[#FFF1D6]/75">{[why, p.check && p.state !== "disabled" && p.state !== "available" && `Real test on ${day(p.check.at)}: it ${p.check.did}`, p.lastFailed && `${p.lastFailed.why} at ${when(p.lastFailed.at)}`, p.lastOk && `Last used at ${when(p.lastOk)}`, p.calls && `${p.calls} ${p.calls === 1 ? "call" : "calls"} since the server started`].filter(Boolean).join(". ")}</p>
                {p.operation && <p className="mt-1 break-words text-xs text-[#FFF1D6]/60">{p.operation}, in {p.module}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
