import React from "react";
import { Backdrop } from "@/lib/components/studio/Room";

/** The top of a Lab tab: a place, a question, and who is here to answer it. They stand on whatever comes next. */
export function Front({ place, title, children, cast = [] }: { place: string; title: string; children?: React.ReactNode; cast?: string[] }) {
  return (
    <div className="flex flex-col justify-between gap-x-8 md:flex-row md:items-end">
      <Backdrop of={place} />
      <div className={`max-w-2xl ${cast.length ? "pb-4 md:pb-10" : "pb-8"}`}>
        <h1 className="text-balance font-display text-4xl font-extrabold leading-[1.05] sm:text-5xl">{title}</h1>
        {children && <div className="mt-3 max-w-xl text-[#FFF1D6]/90">{children}</div>}
      </div>
      {cast.length > 0 && <div aria-hidden className="flex shrink-0 items-end justify-end gap-3 pr-4 sm:pr-8">{cast.map((k) => <Figure key={k} of={k} className="h-32 md:h-56" />)}</div>}
    </div>
  );
}

/** One of the show's own models, cut out. */
export const Figure = ({ of, className }: { of: string; className: string }) => <img src={`/band/${of}.webp`} alt="" className={`w-auto max-w-none object-contain object-bottom drop-shadow-[0_3px_6px_#0007] ${className}`} />;
