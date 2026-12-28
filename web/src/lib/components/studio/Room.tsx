"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";

/** Dark glass, for anything that stands in front of a place. */
export const GLASS = "rounded-2xl bg-[#0E1020]/75 ring-1 ring-[#FFF1D6]/12 backdrop-blur-md";

/** What the page shows until somebody says where they are. */
const PLACES = ["station", "haunted house", "space", "ship", "forest", "underwater"];

/** The top of the page happens somewhere: the place being described, or one after another until there are words. */
export function Backdrop({ of }: { of: string | null }) {
  const [turn, setTurn] = useState(0);
  const place = of ?? PLACES[turn % PLACES.length];
  const [shown, setShown] = useState([place]);
  const [ready, setReady] = useState("");
  if (shown[shown.length - 1] !== place) setShown([shown[shown.length - 1], place]);
  useEffect(() => {
    if (of || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => { if (!document.hidden) setTurn((n) => n + 1); }, 7000);
    return () => clearInterval(timer);
  }, [of]);
  return (
    // Measured from the page, not from the column, so it reaches both edges.
    <div aria-hidden data-backdrop={place} className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[62rem] overflow-hidden [mask-image:linear-gradient(#000_55%,transparent)]">
      {shown.map((k, i) => (
        // The new place waits until it has loaded, on top of the one before it.
        <img key={k} src={`/sets/${k.replaceAll(" ", "-")}.jpg`} alt="" onLoad={() => setReady(k)} className={`absolute inset-0 h-full w-full scale-[1.02] object-cover blur-[1.5px] transition-opacity duration-1000 motion-reduce:transition-none ${i === 0 || ready === k ? "" : "opacity-0"}`} />
      ))}
      <span className="absolute inset-0 bg-[linear-gradient(90deg,#15172Bcc,transparent_65%),linear-gradient(0deg,#15172Bd9,#15172B8c_55%,#15172Ba6)]" />
    </div>
  );
}

/** The heading of a step, with the way back above it. */
export function Heading({ title, children, onBack }: { title: string; children?: React.ReactNode; onBack?: () => void }) {
  return (
    <div className="mb-8">
      {onBack && <button type="button" onClick={onBack} className="-ml-2 mb-3 inline-flex min-h-10 items-center gap-2 rounded-md px-2 text-sm font-bold text-[#FFCA58] hover:bg-[#0E1020]/60 focus-visible:outline-2 focus-visible:outline-[#FFCA58]"><ArrowLeft className="h-4 w-4" aria-hidden />Back</button>}
      <h1 className="max-w-3xl text-balance font-display text-4xl font-extrabold leading-[1.05] sm:text-5xl">{title}</h1>
      {children && <div className="mt-3 max-w-2xl text-[#FFF1D6]/90">{children}</div>}
    </div>
  );
}

/** What happens to a story after it is handed over, in order. */
export const Steps = ({ of }: { of: string[] }) => (
  <ol className="space-y-3 text-sm">
    {of.map((t, i) => <li key={t} className="flex gap-3"><span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#FFCA58] font-display text-sm font-bold text-[#15172B]">{i + 1}</span><span className="pt-0.5">{t}</span></li>)}
  </ol>
);
