"use client";

import React, { useMemo, useRef, useState } from "react";
import { Play } from "lucide-react";
import { Button, Field, inputClass, LANGUAGE_OPTIONS, Select, Slider } from "@/lib/components/ui";
import { addAsset, loadAsset, previewBuffer, requestSpeech } from "@/lib/project/assets";
import { VOICE_LIBRARY } from "@/lib/project/cast";
import { db } from "@/lib/project/db";
import { newId, EFFECTS, type Effect } from "@/lib/project/schema";
import { connectEffect } from "@/lib/audio/graph";
import { CATEGORIES, FAILURES, type Category, type Experiment } from "@/lib/lab/experiments";
import { useStudio } from "@/lib/project/store";

const MAX_BATCH = 40;

export function Experiments({ list, refresh }: { list: Experiment[]; refresh: () => Promise<void> }) {
  const { live, models } = useStudio();
  const [chosen, setChosen] = useState<Category[]>(["onomatopoeia"]);
  const [text, setText] = useState<string>(CATEGORIES[0].text);
  const [picked, setModel] = useState("");
  const [picked2, setSpeaker] = useState("");
  const [language, setLanguage] = useState("hi-IN");
  const [settings, setSettings] = useState({ pitch: 0, pace: 1, loudness: 1, temperature: 0.6 });
  const [trials, setTrials] = useState(1);
  const [agreed, setAgreed] = useState(false);
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
  const [effect, setEffect] = useState<Effect>("radio");
  const [compare, setCompare] = useState<string[]>([]);
  const [error, setError] = useState("");
  const stop = useRef<AbortController | null>(null);

  const model = picked || models[0] || "bulbul:v4-flash";
  const voices = useMemo(() => {
    const family = model.startsWith("bulbul:v3") ? "bulbul:v3" : "bulbul:v4";
    const all = VOICE_LIBRARY.filter((v) => v.family === family);
    const fits = all.filter((v) => v.language === "any" || v.language === language);
    return (fits.length ? fits : all).map((v) => ({ value: v.speaker, label: `${v.name}, ${v.style}` }));
  }, [model, language]);
  const speaker = voices.some((v) => v.value === picked2) ? picked2 : voices[0]?.value ?? "";
  const requests = chosen.length * trials;

  const toggle = (id: Category) => {
    const next = chosen.includes(id) ? chosen.filter((c) => c !== id) : [...chosen, id];
    setChosen(next);
    setAgreed(false);
    if (next.length === 1) setText(CATEGORIES.find((c) => c.id === next[0])!.text);
  };

  const run = async () => {
    const ctl = (stop.current = new AbortController());
    setError("");
    const jobs = chosen.flatMap((category) => Array.from({ length: trials }, () => category));
    setProgress({ done: 0, of: jobs.length });
    // One at a time, so latency measures the service and not our own queue.
    for (const [i, category] of jobs.entries()) {
      if (ctl.signal.aborted) break;
      const line = chosen.length === 1 ? text.trim() : CATEGORIES.find((c) => c.id === category)!.text;
      const same = (await db.all<Experiment>("experiments")).filter((e) => e.text === line && e.speaker === speaker && e.model === model && e.language === language && JSON.stringify(e.settings) === JSON.stringify(settings));
      const id = newId("exp");
      const entry: Experiment = {
        id, category, text: line, model, speaker, language, settings, trial: Math.max(0, ...same.map((e) => e.trial)) + 1, at: new Date().toISOString(),
        requestId: null, ok: false, error: null, cached: false, retries: 0, latencyMs: null, seconds: null, rating: null, failure: null, notes: "",
      };
      try {
        const said = await requestSpeech({ text: line, language, model, voice: { speaker, ...settings }, trial: entry.trial }, ctl.signal);
        const { asset } = await addAsset(said.blob, { text: line, speaker, model, language, latencyMs: said.latencyMs, source: "bulbul" }, id);
        Object.assign(entry, { ok: true, requestId: said.requestId, cached: said.cached, retries: said.retries, latencyMs: said.latencyMs, seconds: asset.duration });
      } catch (err) {
        if (ctl.signal.aborted) break;
        entry.error = err instanceof Error ? err.message : "failed";
        entry.failure = "request failed";
      }
      try {
        await db.put("experiments", entry);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not save the result.");
        break;
      }
      setProgress({ done: i + 1, of: jobs.length });
      await refresh();
    }
    setProgress(null);
    setAgreed(false);
  };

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

  return (
    <div className="space-y-10">
      <form className="grid gap-6 md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void run(); }}>
        <fieldset>
          <legend className="mb-2 text-sm font-bold">What are you testing?</legend>
          <div className="grid gap-x-4 sm:grid-cols-2">
            {CATEGORIES.map((c) => (
              <label key={c.id} className="flex items-start gap-2 py-1 text-sm" title={c.ask}>
                <input type="checkbox" className="mt-1" checked={chosen.includes(c.id)} onChange={() => toggle(c.id)} />
                <span className="capitalize">{c.id}</span>
              </label>
            ))}
          </div>
          {chosen.length === 1 ? (
            <Field label={CATEGORIES.find((c) => c.id === chosen[0])!.ask}><textarea className={inputClass} rows={3} maxLength={500} value={text} onChange={(e) => { setText(e.target.value); setAgreed(false); }} /></Field>
          ) : (
            <p className="mt-2 text-xs text-[#FFF1D6]/65">Each test uses its own standard sentence. Choose a single test to write yours.</p>
          )}
        </fieldset>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Model"><Select value={model} options={models.length ? models : [model]} onChange={(v) => { setModel(v); setAgreed(false); }} /></Field>
            <Field label="Language"><Select value={language} options={LANGUAGE_OPTIONS} onChange={setLanguage} /></Field>
          </div>
          <Field label="Voice"><Select value={speaker} options={voices} onChange={setSpeaker} /></Field>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2">
            <Slider label="Pitch" value={settings.pitch} min={-0.5} max={0.5} step={0.05} onChange={(pitch) => setSettings({ ...settings, pitch })} />
            <Slider label="Pace" value={settings.pace} min={0.5} max={2} step={0.05} onChange={(pace) => setSettings({ ...settings, pace })} />
            <Slider label="Loudness" value={settings.loudness} min={0.1} max={2.5} step={0.1} onChange={(loudness) => setSettings({ ...settings, loudness })} />
            <Slider label="Temperature" value={settings.temperature} min={0.01} max={1} step={0.01} onChange={(temperature) => setSettings({ ...settings, temperature })} />
          </div>
          <Slider label="Trials of each" value={trials} min={1} max={10} step={1} onChange={(n) => { setTrials(n); setAgreed(false); }} />
          {requests > 1 && requests <= MAX_BATCH && (
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />Yes, spend {requests} Bulbul requests</label>
          )}
          {requests > MAX_BATCH && <p className="text-sm text-[#FF8B92]">That is {requests} requests. The limit for one batch is {MAX_BATCH}.</p>}
          {progress ? (
            <div className="flex items-center gap-3"><progress className="h-2 flex-1 accent-[#54D6A5]" value={progress.done} max={progress.of} aria-label="Batch progress" /><span className="text-xs tabular-nums">{progress.done} of {progress.of}</span><Button onClick={() => stop.current?.abort()}>Stop</Button></div>
          ) : (
            <Button tone="main" type="submit" disabled={!live || !requests || requests > MAX_BATCH || (requests > 1 && !agreed) || (chosen.length === 1 && !text.trim())}>{requests > 1 ? `Run ${requests} requests` : "Run 1 request"}</Button>
          )}
          {!live && <p className="text-sm text-[#FFCA58]">Running experiments needs live Sarvam access on the server.</p>}
        </div>
      </form>
      {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}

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
          <h2 className="font-display text-xl font-bold">Runs ({list.length})</h2>
          {list.length > 0 && <label className="flex items-center gap-2 text-xs">Processed preview uses <Select value={effect} options={EFFECTS.filter((e) => e !== "none")} onChange={setEffect} /></label>}
        </div>
        {!list.length && <p className="text-[#FFF1D6]/75">No runs yet.</p>}
        <ul className="divide-y divide-[#FFF1D6]/12">
          {list.map((e) => (
            <li key={e.id} className="grid gap-x-6 gap-y-2 py-4 md:grid-cols-[1.2fr_1fr]">
              <div>
                <p className="text-xs text-[#FFF1D6]/65"><span className="capitalize">{e.category}</span>, trial {e.trial}, {e.speaker.replaceAll("_", " ")}, {new Date(e.at).toLocaleString()}</p>
                <p className="my-1">{e.text}</p>
                {e.ok ? (
                  <p className="text-xs text-[#FFF1D6]/65">{e.seconds?.toFixed(2)} s, {e.cached ? "from cache" : `${e.latencyMs} ms`}{e.retries ? `, ${e.retries} retry` : ""}{e.requestId ? `, request ${e.requestId}` : ""}</p>
                ) : <p className="text-sm text-[#FF8B92]">{e.error}</p>}
                {e.ok && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    <Button onClick={() => void hear(e.id)}><Play className="h-3.5 w-3.5" aria-hidden />Raw</Button>
                    <Button tone="quiet" onClick={() => void hear(e.id, true)}>Processed</Button>
                    <Button tone="quiet" on={compare.includes(e.id)} onClick={() => setCompare((c) => (c.includes(e.id) ? c.filter((k) => k !== e.id) : [...c, e.id].slice(-2)))}>Compare</Button>
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <div role="group" aria-label="Rating" className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => <Button key={n} tone="quiet" className="px-2.5" disabled={!e.ok} on={e.rating === n} aria-label={`${n} out of 5`} onClick={() => update(e, { rating: e.rating === n ? null : n })}>{n}</Button>)}
                </div>
                <select aria-label="What went wrong" className={inputClass} value={e.failure ?? ""} onChange={(ev) => update(e, { failure: ev.target.value || null })}>
                  <option value="">Nothing wrong noted</option>
                  <optgroup label="The model">{FAILURES.model.map((f) => <option key={f}>{f}</option>)}</optgroup>
                  <optgroup label="Our app">{FAILURES.pipeline.map((f) => <option key={f}>{f}</option>)}</optgroup>
                </select>
                <input aria-label="Notes" className={inputClass} defaultValue={e.notes} maxLength={400} placeholder="What did you hear?" onBlur={(ev) => ev.target.value !== e.notes && update(e, { notes: ev.target.value })} />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
