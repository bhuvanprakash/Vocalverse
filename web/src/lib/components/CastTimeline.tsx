"use client";

import React from "react";
import type { ActorId, ActorState } from "@/lib/types";

export function CastTimeline({
  actors,
  selectedActor,
  onSelect,
}: {
  actors: readonly ActorState[];
  selectedActor: ActorId | null;
  onSelect: (id: ActorId) => void;
}) {
  return (
    <div className="rounded-2xl border border-[#FFF1D6]/12 bg-[#15172B]/90 p-3 backdrop-blur">
      <p className="mb-2 text-[10px] font-black uppercase tracking-[0.18em] text-[#FFCA58]">
        Cast timeline · click a lane
      </p>
      <ul className="space-y-1.5">
        {actors.map((actor) => {
          const width = `${Math.round((actor.mute ? 0.08 : actor.gain) * 100)}%`;
          const shift = `${Math.round(((actor.pan + 1) / 2) * 70)}%`;
          const active = selectedActor === actor.id;
          return (
            <li key={actor.id}>
              <button
                type="button"
                onClick={() => onSelect(actor.id)}
                className={`flex w-full items-center gap-2 rounded-lg px-1 py-0.5 text-left ${
                  active ? "bg-[#FFCA58]/10" : "hover:bg-[#FFF1D6]/5"
                }`}
              >
                <span className="w-16 shrink-0 truncate text-[10px] font-bold uppercase tracking-wide text-[#FFF1D6]/80">
                  {actor.id}
                  {actor.mute ? " · mute" : actor.solo ? " · solo" : ""}
                </span>
                <span className="relative h-2 flex-1 overflow-hidden rounded-full bg-[#1F2342]">
                  <span
                    className={`absolute top-0 h-2 rounded-full ${actor.mute ? "bg-[#FFF1D6]/20" : "bg-[#54D6A5]"}`}
                    style={{ width, left: `min(${shift}, calc(100% - ${width}))` }}
                  />
                </span>
                <span className="w-24 shrink-0 truncate text-[9px] text-[#9B78FF]">{actor.role}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
