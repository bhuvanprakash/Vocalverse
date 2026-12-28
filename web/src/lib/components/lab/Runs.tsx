"use client";

import React, { useRef, useState } from "react";
import { Play } from "lucide-react";
import { Button, inputClass, Select } from "@/lib/components/ui";
import { loadAsset, previewBuffer } from "@/lib/project/assets";
import { db } from "@/lib/project/db";
import { EFFECTS, type Effect } from "@/lib/project/schema";
import { connectEffect } from "@/lib/audio/graph";
import { FAILURES, type Experiment } from "@/lib/lab/experiments";
import { FeedbackDialog } from "./FeedbackDialog";
import { InspectorDialog } from "./AudioInspector";
import { RevealVoice } from "@/lib/components/RevealVoice";
import { assetBuffers } from "@/lib/project/assets";
import { asBackground } from "@/lib/lab/background";
import { Wave } from "./visuals";

export function FailureSelect({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  return (
    <select aria-label="What went wrong" className={inputClass} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">Nothing wrong noted</option>
      <optgroup label="The model">{FAILURES.model.map((f) => <option key={f}>{f}</option>)}</optgroup>
      <optgroup label="The service">{FAILURES.service.map((f) => <option key={f}>{f}</option>)}</optgroup>
      <optgroup label="Our app">{FAILURES.pipeline.map((f) => <option key={f}>{f}</option>)}</optgroup>
    </select>
  );
}

/** Recorded runs, with everything a listener can say about them. `all` is every run, for counting repeats. */
export function Runs({ list, all = list, refresh, title = "Runs", empty = "No runs yet." }: { list: Experiment[]; all?: Experiment[]; refresh: () => Promise<void>; title?: string; empty?: string }) {
  const [effect, setEffect] = useState<Effect>("radio");
  const [compare, setCompare] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [revealed, setRevealed] = useState<ReturnType<typeof asBackground> | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);

  // Edits queue up and start from what is stored, so two quick answers never overwrite each other.
  const saving = useRef(Promise.resolve());
  const update = (e: Experiment, change: Partial<Experiment>) => {
    saving.current = saving.current
      .then(async () => { await db.put("experiments", { ...((await db.get<Experiment>("experiments", e.id)) ?? e), ...change }); })
      .then(refresh)
      .catch((err: Error) => setError(err.message));
  };
  const hear = async (id: string, processed = false) => {
    const buf = await loadAsset(id);
    if (!buf) return setError("That recording is no longer in this browser.");
    await previewBuffer(buf, processed ? (ctx, i, o) => connectEffect(ctx, effect, i, o) : undefined).catch((e: Error) => setError(e.message));
  };
  const pair = compare.map((id) => list.find((e) => e.id === id)).filter((e): e is Experiment => Boolean(e));

  const inspected = list.find((e) => e.id === opened);
  const reported = list.find((e) => e.id === reporting);

  return (
    <div className="space-y-10">
      {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
      {inspected && <InspectorDialog run={inspected} onClose={() => setOpened(null)} onSave={(change) => update(inspected, change)} onReport={() => { setOpened(null); setReporting(inspected.id); }} onReveal={() => { setOpened(null); setRevealed(asBackground(inspected)); }} />}
      {revealed && <RevealVoice {...revealed} buffers={assetBuffers} onClose={() => setRevealed(null)} />}
      {reported && <FeedbackDialog run={reported} list={all} onClose={() => setReporting(null)} />}
      {pair.length === 2 && (
        <section aria-label="Comparison" className="border-l-4 border-[#9B78FF] pl-4">
          <h2 className="mb-2 font-display text-xl font-bold">Side by side</h2>
          <div className="grid gap-4 text-sm sm:grid-cols-2">
            {pair.map((e, i) => (
              <div key={e.id} className="space-y-1">
                <Button onClick={() => void hear(e.id)}><Play className="h-3.5 w-3.5" aria-hidden />Play {i ? "B" : "A"}</Button>
                <p>{e.text}</p>
                <p className="text-xs text-[#FFF1D6]/70">{e.model}, {e.speaker.replaceAll("_", " ")}, trial {e.trial}. Pitch {e.settings.pitch}, pace {e.settings.pace}, temperature {e.settings.temperature}. {e.seconds?.toFixed(2)} s long{e.cached ? "" : `, ${e.latencyMs} ms to generate`}. Rating {e.rating ?? "none"}.</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section aria-label="Results">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold">{title} ({list.length})</h2>
          {list.length > 0 && <label className="flex items-center gap-2 text-xs">Processed preview uses <Select value={effect} options={EFFECTS.filter((e) => e !== "none")} onChange={setEffect} /></label>}
        </div>
        {!list.length && <p className="max-w-[60ch] rounded-xl border border-dashed border-[#FFF1D6]/25 p-5 text-sm text-[#FFF1D6]/80">{empty}</p>}
        <ul className="divide-y divide-[#FFF1D6]/12">
          {list.map((e) => (
            <li key={e.id} className="grid gap-x-6 gap-y-2 py-4 md:grid-cols-[1.2fr_1fr]">
              <div>
                <p className="text-xs text-[#FFF1D6]/65"><span className="capitalize">{e.item?.replaceAll("-", " ") ?? e.category}</span>, trial {e.trial}, {e.speaker.replaceAll("_", " ")}, {new Date(e.at).toLocaleString()}</p>
                <p className="my-1">{e.text}</p>
                {e.ok && <Wave id={e.id} />}
                {e.ok ? (
                  <p className="text-xs text-[#FFF1D6]/65">{e.seconds?.toFixed(2)} s, {e.cached ? "from cache" : `${e.latencyMs} ms`}{e.retries ? `, ${e.retries} retry` : ""}{e.requestId ? `, request ${e.requestId}` : ""}</p>
                ) : <p className="text-sm text-[#FF8B92]">{e.error}</p>}
                {e.ok && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    <Button onClick={() => void hear(e.id)}><Play className="h-3.5 w-3.5" aria-hidden />Raw</Button>
                    <Button tone="quiet" onClick={() => void hear(e.id, true)}>Processed</Button>
                    <Button tone="quiet" on={compare.includes(e.id)} onClick={() => setCompare((c) => (c.includes(e.id) ? c.filter((k) => k !== e.id) : [...c, e.id].slice(-2)))}>Compare</Button>
                    <Button tone="quiet" onClick={() => setOpened(e.id)}>Inspect</Button>
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <div role="group" aria-label="Rating" className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => <Button key={n} tone="quiet" className="px-2.5" disabled={!e.ok} on={e.rating === n} aria-label={`${n} out of 5`} onClick={() => update(e, { rating: e.rating === n ? null : n })}>{n}</Button>)}
                </div>
                <FailureSelect value={e.failure} onChange={(failure) => update(e, { failure })} />
                <input aria-label="Notes" className={inputClass} defaultValue={e.notes} maxLength={400} placeholder="What did you hear?" key={e.notes} onBlur={(ev) => ev.target.value !== e.notes && update(e, { notes: ev.target.value })} />
                {(e.failure || e.problem) && <Button tone="quiet" className="px-0" onClick={() => setReporting(e.id)}>Create reproducible feedback report</Button>}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
