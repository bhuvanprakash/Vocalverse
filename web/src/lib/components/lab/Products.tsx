"use client";

import React, { useEffect, useState } from "react";
import { Check, CircleDashed, TriangleAlert, type LucideIcon } from "lucide-react";
import type { integrations } from "@/lib/server/registry";
import { PRODUCT_ICON } from "./glyphs";
import { GLASS } from "@/lib/components/studio/Room";
import { Front } from "./Front";
import { api } from "@/lib/api";

type Answer = ReturnType<typeof integrations>;
type Product = Answer["products"][number];
const GOOD = "bg-[#54D6A5]/15 text-[#54D6A5]", WAIT = "bg-[#FFCA58]/15 text-[#FFCA58]", OFF = "bg-[#FFF1D6]/10 text-[#FFF1D6]/75";
const STATE: Record<Product["state"], readonly [string, string, string, LucideIcon]> = {
  verified: ["Working", "Its last call from this server succeeded", GOOD, Check],
  checked: ["Working", "", GOOD, Check],
  configured: ["Ready, not used yet", "There is a key, but nothing has called it since the server started", OFF, CircleDashed],
  available: ["Needs a key", "Built in, but this server has no Sarvam key", WAIT, CircleDashed],
  disabled: ["Switched off", "Live calls are off on this server", WAIT, CircleDashed],
  unavailable: ["Not working", "Its last call failed", "bg-[#E4414C]/20 text-[#FF8B92]", TriangleAlert],
};
/** The way a story really travels through the app. */
const STAGES = [
  { name: "Takes your story in", why: "A page, a recording or a spoken order becomes text.", has: ["Document AI", "Dictate", "Saaras"] },
  { name: "Works out the scene", why: "The text becomes a cast, their lines and their moods.", has: ["Sarvam 105B", "Sarvam Prism", "Mayura"] },
  { name: "Performs it", why: "The lines become voices, and the sounds become voices too.", has: ["Bulbul", "Dubbing"] },
];
const day = (at: string) => new Date(at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const when = (at: string) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** Read from the server's own calls. Opening this page asks Sarvam nothing. */
export function Products() {
  const [got, setGot] = useState<Answer | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api("/api/integrations").then((r) => r.json()).then(setGot, () => setError("The server did not answer.")); }, []);
  if (error) return <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>;
  if (!got) return <p className="text-sm text-[#FFF1D6]/70">Asking the server…</p>;
  const works = got.products.filter((p) => p.module && (p.state === "verified" || p.state === "checked")).length;
  const known = STAGES.flatMap((s) => s.has), rest = got.products.filter((p) => !known.includes(p.product));
  const stages = rest.length ? [...STAGES, { name: "Also connected", why: "", has: rest.map((p) => p.product) }] : STAGES;
  return (
    <section aria-label="Sarvam products">
      <Front place="station" title={`${works} of ${got.products.length} Sarvam products do a real job here.`} cast={["train"]}>
          <p>A product counts as working only after it has done one. This is the way a story passes through them.</p>
          <p className="mt-5 flex max-w-sm items-baseline justify-between text-sm"><span>Calls made by this server today</span><b className="tabular-nums">{got.calls} of {got.budget}</b></p>
          <div className="mt-2 h-2.5 max-w-sm overflow-hidden rounded-full bg-[#FFF1D6]/12"><div className="h-full rounded-full bg-[#54D6A5]" style={{ width: `${Math.min(100, (got.calls / Math.max(1, got.budget)) * 100)}%` }} /></div>
      </Front>
      <ol className={`${GLASS} grid gap-8 p-5 sm:p-7 lg:grid-cols-3 lg:gap-5`}>
        {stages.map((s, n) => (
          <li key={s.name} className="relative">
            {/* The line the story travels along. */}
            {n < stages.length - 1 && <span aria-hidden className="absolute left-[17px] top-9 -bottom-8 w-0.5 bg-[#9B78FF]/50 lg:bottom-auto lg:left-9 lg:-right-5 lg:top-[17px] lg:h-0.5 lg:w-auto" />}
            <div className="mb-4 flex items-start gap-3 max-lg:relative lg:min-h-32 lg:flex-col">
              <span aria-hidden className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#9B78FF] font-display text-lg font-extrabold text-[#15172B]">{n + 1}</span>
              <div><h3 className="font-display text-xl font-bold leading-9">{s.name}</h3><p className="text-sm text-[#FFF1D6]/75">{s.why}</p></div>
            </div>
            <ul className="space-y-3">{s.has.flatMap((k) => got.products.filter((p) => p.product === k)).map((p) => <Item key={p.product} p={p} />)}</ul>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Item({ p }: { p: Product }) {
  const [name, why, tone, Mark] = p.module ? STATE[p.state] : (["Not connected", "", OFF, CircleDashed] as const), Icon = PRODUCT_ICON[p.product] ?? CircleDashed;
  const proof = [why, p.check && p.state !== "disabled" && p.state !== "available" && `Real test on ${day(p.check.at)}: it ${p.check.did}`, p.lastFailed && `${p.lastFailed.why} at ${when(p.lastFailed.at)}`, p.lastOk && `Last used at ${when(p.lastOk)}`, p.calls && `${p.calls} ${p.calls === 1 ? "call" : "calls"} since the server started`].filter(Boolean).join(". ");
  return (
    <li className={`rounded-xl p-4 ${p.module ? "relative bg-[#1C2040] ring-1 ring-inset ring-[#FFF1D6]/10" : "border border-dashed border-[#FFF1D6]/25"}`}>
      <div className="flex items-center gap-3">
        <Icon className={`h-6 w-6 shrink-0 ${p.module ? "text-[#FFCA58]" : "text-[#FFF1D6]/50"}`} aria-hidden />
        <h4 className="min-w-0 flex-1 font-display text-lg font-bold">{p.product}</h4>
        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}><Mark className="h-3.5 w-3.5" aria-hidden /><span>{name}</span></span>
      </div>
      <p className="mt-2 text-sm">{p.does.replace(/^Not connected\. /, "")}</p>
      {proof && <p className="mt-2 text-xs leading-relaxed text-[#FFF1D6]/75">{proof}</p>}
      {p.operation && <details className="mt-2 text-xs"><summary className="cursor-pointer text-[#FFF1D6]/75 hover:text-[#FFF1D6]">Where it is in the code</summary><p className="mt-1 break-words text-[#FFF1D6]/75">{p.operation}, in {p.module}</p></details>}
    </li>
  );
}
