"use client";

import React, { useState } from "react";
import { Dices, Shuffle } from "lucide-react";
import { Button, Field, inputClass, Modal, Select } from "@/lib/components/ui";
import type { Environment } from "@/lib/project/schema";
import { BACKDROPS, dress, FLOORS, guessSet, imagine, PLACES, PROPS, setName, setOf, SKIES, type Place, type SetChoice, type World } from "@/lib/project/world";

const OWN = ["station", "street", "theatre"] as const;
type Pick = "story" | Place | (typeof OWN)[number];
type Where = { environment: Environment; world: World | null };

const own = (k: string): k is (typeof OWN)[number] => (OWN as readonly string[]).includes(k);
const nameOf = (k: Pick) => (k === "elsewhere" ? "Somewhere else" : own(k) ? setName({ environment: k, world: null }) : k[0].toUpperCase() + k.slice(1));
export const placeOf = (w: Where) => (w.environment === "built" ? w.world?.place ?? "elsewhere" : w.environment);
/** A picture of a kind of place, taken from the real set. */
export const SetPicture = ({ of, className = "" }: { of: string; className?: string }) => <img src={`/sets/${of.replaceAll(" ", "-")}.jpg`} alt="" loading="lazy" width={384} height={240} className={`aspect-[8/5] w-full rounded-md bg-[#0E1020] object-cover ${className}`} />;
export const matchStory = (story: string): SetChoice => { const set = guessSet(story); return set ? dress(set, story) : imagine(story); };

/** Where a scene happens. "Match the story" reads the scene's own words; nothing here asks a model. */
export function SetPicker({ value, story, onChange }: { value: Where; story: string; onChange: (s: SetChoice) => void }) {
  const now = placeOf(value) as Pick;
  const label = (k: Pick) => (k === now ? setName(value) : k === "story" ? "Match the story" : nameOf(k));
  return (
    <Field label="Set">
      <Select<Pick> value={now} options={(["story", ...OWN, ...PLACES] as Pick[]).map((k) => ({ value: k, label: label(k) }))} onChange={(k) => onChange(k === "story" ? matchStory(story) : dress(setOf(k), story))} />
    </Field>
  );
}

const BACKDROP_NAMES: Record<World["backdrop"], string> = { room: "Plaster room", arches: "Pillared hall", brick: "Brick room", houses: "Row of houses", hills: "Hills", trees: "Woods", sea: "Sea", space: "Space", peaks: "Snow peaks", skyline: "City skyline", cave: "Cave", reef: "Coral reef", glass: "Glass hall", stage: "Show stage", shrine: "Temple towers", mansion: "Crooked house" };

/** Every part of a set, changed by hand. */
export function SetDesigner({ value, story, onChange }: { value: Where; story: string; /** `run` marks edits that belong together, so typing a name is one undo. */ onChange: (s: SetChoice, run?: string) => void }) {
  const [browsing, setBrowsing] = useState(false);
  const [words, setWords] = useState("");
  const w = value.world;
  const set = (change: Partial<World>, run?: string) => w && onChange({ environment: "built", world: { ...w, ...change } }, run);
  const pick = (k: Place | (typeof OWN)[number]) => { onChange(dress(setOf(k), story)); setBrowsing(false); };
  return (
    <div className="space-y-3">
      <button type="button" onClick={() => setBrowsing(true)} className="group relative block w-full overflow-hidden rounded-md text-left focus-visible:outline-2 focus-visible:outline-[#FFCA58]">
        <SetPicture of={placeOf(value)} />
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0E1020] to-transparent px-2.5 pb-2 pt-6 text-xs font-bold group-hover:text-[#FFCA58]">Browse all {PLACES.length + OWN.length} places</span>
      </button>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (words.trim()) onChange(matchStory(words)); }}>
        <input className={inputClass} value={words} maxLength={200} onChange={(e) => setWords(e.target.value)} aria-label="Describe a set" placeholder="Stormy ship with a treasure chest" />
        <Button type="submit" disabled={!words.trim()}>Build it</Button>
      </form>
      {w && (
        <details>
          <summary className="cursor-pointer text-xs font-bold text-[#FFCA58]">Change this set</summary>
          <div className="mt-2 space-y-3">
            <Field label="Sign"><input className={inputClass} value={w.name} maxLength={40} onChange={(e) => set({ name: e.target.value || " " }, "name")} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Behind"><Select value={w.backdrop} options={BACKDROPS.map((b) => ({ value: b, label: BACKDROP_NAMES[b] }))} onChange={(backdrop) => set({ backdrop })} /></Field>
              <Field label="Floor"><Select value={w.floor} options={FLOORS} onChange={(floor) => set({ floor })} /></Field>
              <Field label="Sky"><Select value={w.sky} options={SKIES} onChange={(sky) => set({ sky })} /></Field>
              <Field label="Colour"><input type="color" className="h-9 w-full cursor-pointer rounded-md border border-[#FFF1D6]/20 bg-[#0E1020] p-1" value={w.wall} onChange={(e) => set({ wall: e.target.value }, "wall")} /></Field>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => set({ layout: (w.layout + 1) % 4 })}><Shuffle className="h-3.5 w-3.5" aria-hidden />Rearrange</Button>
              <Button onClick={() => onChange(imagine(crypto.randomUUID()))}><Dices className="h-3.5 w-3.5" aria-hidden />Surprise me</Button>
            </div>
            <div role="group" aria-label="Things on stage">
              <p className="mb-1 text-xs text-[#FFF1D6]/75">On stage ({w.props.length} of 12)</p>
              <div className="flex flex-wrap gap-1">
                {[...PROPS].sort((a, b) => Number(w.props.includes(b)) - Number(w.props.includes(a))).map((k) => {
                  const on = w.props.includes(k);
                  return <Button key={k} tone="quiet" className="min-h-7 px-2 py-0.5 font-normal" on={on} disabled={!on && w.props.length >= 12} onClick={() => set({ props: on ? w.props.filter((p) => p !== k) : [...w.props, k] })}>{k === "cell" ? "jail cell" : k === "bath" ? "bathtub" : k}</Button>;
                })}
              </div>
            </div>
          </div>
        </details>
      )}
      <Modal title="Choose a place" open={browsing} onClose={() => setBrowsing(false)} wide>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {[...OWN, ...PLACES].map((k) => (
            <li key={k}><button type="button" aria-pressed={placeOf(value) === k} onClick={() => pick(k)} className="w-full rounded-md text-left text-sm font-bold hover:text-[#FFCA58] focus-visible:outline-2 focus-visible:outline-[#FFCA58] aria-pressed:text-[#54D6A5]"><SetPicture of={k} className="mb-1" />{nameOf(k)}</button></li>
          ))}
        </ul>
      </Modal>
    </div>
  );
}
