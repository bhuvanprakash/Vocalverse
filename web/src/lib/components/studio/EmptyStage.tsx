"use client";

import React, { useState } from "react";
import { Check } from "lucide-react";
import { Button, inputClass } from "@/lib/components/ui";
import { stationPerformer } from "@/lib/project/cast";
import { blankProject, type Project } from "@/lib/project/schema";
import { dress, setOf } from "@/lib/project/world";
import { ACTOR_IDS, type ActorId } from "@/lib/types";
import { Backdrop, GLASS, Heading } from "./Room";
import { EVERYWHERE, nameOf, SetPicture } from "./SetPicker";

const CAST = ACTOR_IDS.map(stationPerformer);

/** No story yet: only where it is, and who is already standing there. */
export function EmptyStage({ onBuild, onBack }: { onBuild: (p: Project) => void; onBack: () => void }) {
  const [place, setPlace] = useState<(typeof EVERYWHERE)[number]>("theatre");
  const [name, setName] = useState("");
  const [cast, setCast] = useState<ActorId[]>([]);
  const build = () => onBuild({ ...blankProject(name.trim() || undefined), ...dress(setOf(place), name), performers: CAST.filter((a) => cast.includes(a.id as ActorId)) });
  return (
    <section aria-label="Start empty">
      <Backdrop of={place} />
      <Heading title="Set an empty stage" onBack={onBack}>Pick where it happens and who is already there. Everything can change later.</Heading>
      <form onSubmit={(e) => { e.preventDefault(); build(); }} className="grid items-start gap-5 lg:grid-cols-[1.7fr_1fr]">
        <div role="group" aria-label="Where it happens" className={`${GLASS} p-4 sm:p-5`}>
          <h2 className="font-display text-xl font-bold">Where it happens</h2>
          <ul className="-mx-1 mt-3 grid max-h-[30rem] grid-cols-2 gap-3 overflow-y-auto p-1 sm:grid-cols-3">
            {EVERYWHERE.map((k) => (
              <li key={k}>
                <button type="button" aria-pressed={place === k} onClick={() => setPlace(k)} className="group w-full rounded-lg text-left text-sm font-bold focus-visible:outline-2 focus-visible:outline-[#FFCA58] aria-pressed:text-[#FFCA58]">
                  <span className={`relative block overflow-hidden rounded-lg ${place === k ? "ring-[3px] ring-[#FFCA58]" : ""}`}>
                    <SetPicture of={k} className="!rounded-none transition-transform duration-300 group-hover:scale-105 motion-reduce:transform-none" />
                    {place === k && <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-[#FFCA58] text-[#15172B]"><Check className="h-4 w-4" aria-hidden /></span>}
                  </span>
                  <span className="mt-1.5 block">{nameOf(k)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className={`${GLASS} space-y-6 p-4 sm:p-5`}>
          <label className="block"><span className="font-display text-xl font-bold">What it is called</span><input className={`${inputClass} mt-2 !text-base`} maxLength={80} placeholder="Untitled world" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <div role="group" aria-label="Who is there">
            <h2 className="font-display text-xl font-bold">Who is there</h2>
            <p className="mt-1 text-sm text-[#FFF1D6]/75">Nobody, if you like. In the Studio you can add anything you can name.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {CAST.map((a) => { const on = cast.includes(a.id as ActorId); return <button key={a.id} type="button" aria-pressed={on} onClick={() => setCast(on ? cast.filter((k) => k !== a.id) : [...cast, a.id as ActorId])} className={`inline-flex min-h-10 items-center gap-2 rounded-full px-3.5 text-sm font-semibold capitalize focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFCA58] ${on ? "bg-[#FFF1D6] text-[#15172B]" : "bg-[#2A2F57] hover:bg-[#363c6e]"}`}><span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: a.color }} />{a.object}</button>; })}
            </div>
          </div>
          <Button tone="main" type="submit" className="!min-h-12 w-full !text-base">Open the stage</Button>
        </div>
      </form>
    </section>
  );
}
