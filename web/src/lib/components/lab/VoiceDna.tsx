"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Play } from "lucide-react";
import { Button, Field, inputClass, LANGUAGE_NAMES, LANGUAGE_OPTIONS, Select } from "@/lib/components/ui";
import { GLASS } from "@/lib/components/studio/Room";
import { Figure, Front } from "./Front";
import { readingOf, type Reading } from "@/lib/lab/analyse";
import { SCALES, type Experiment } from "@/lib/lab/experiments";
import { expectedRepeats, syllables } from "@/lib/lab/measure";
import { planJobs, type Job } from "@/lib/lab/plan";
import { runPlan } from "@/lib/lab/run";
import { loadAsset, previewBuffer } from "@/lib/project/assets";
import { VOICE_LIBRARY, voicesFor } from "@/lib/project/cast";
import { loadTake } from "@/lib/project/recorded";
import { db, listProjects } from "@/lib/project/db";
import type { Asset, Project } from "@/lib/project/schema";
import { connectEffect } from "@/lib/audio/graph";
import { useStudio } from "@/lib/project/store";
import { InspectorDialog, runOfAsset } from "./AudioInspector";
import { FeedbackDialog } from "./FeedbackDialog";
import { Wave } from "./visuals";
import takes from "@content/takes.json";

/** Recordings this project made and kept. They let the page open with real voices, and cost nothing. */
const KEPT = (takes as { approved: { id: string; speaker: string }[] }).approved;
const SHOWN = ["shreya_hi_news", "ashok_hi_character", "kunal_hi_kids"];
const TINT = ["#FFCA58", "#54D6A5", "#9B78FF"];
/** Somebody in a coat of the same colour. They mark the column, they are not a picture of the speaker. */
const COAT: Record<string, string> = { "#FFCA58": "person-horse", "#54D6A5": "person-rain", "#9B78FF": "person-thunder" };
const NEUTRAL = { pitch: 0, pace: 1, loudness: 1, temperature: 0.6 };
/** The same four lines for every voice, or the numbers could not be compared. */
const LINES: Record<string, Omit<Job, "model" | "speaker" | "language" | "settings">[]> = {
  "hi-IN": [{ category: "character", text: "सुनिए, आज की आखिरी गाड़ी ज़रा देर से आएगी।" }, { category: "repetition", text: "टिप टिप टिप टिप टिप टिप।" }, { category: "emotion", text: "नहीं! मुझे यहाँ अकेला मत छोड़ो!" }, { category: "multilingual", text: "भाई, platform change हो गया, जल्दी आओ।" }],
  "en-IN": [{ category: "character", text: "Listen, the last train tonight will be a little late." }, { category: "repetition", text: "Tick tick tick tick tick tick." }, { category: "emotion", text: "No! Do not leave me here alone!" }, { category: "multilingual", text: "Bhai, the platform has changed, jaldi aao." }],
};
const GROUPS = [{ value: "text", label: "script" }, { value: "language", label: "language" }, { value: "settings", label: "settings" }] as const;

interface Sample { run: Experiment; from: string | null; reading: Reading | null }
const median = (l: number[]) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
const label = (speaker: string) => { const v = VOICE_LIBRARY.find((k) => k.speaker === speaker); return v ? `${v.name}, ${v.style}` : speaker; };

export function VoiceDna({ list, refresh }: { list: Experiment[]; refresh: () => Promise<void> }) {
  const { live, models } = useStudio();
  const [language, setLanguage] = useState("hi-IN");
  const [picked, setPicked] = useState<string[]>([]);
  const [own, setOwn] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [readings, setReadings] = useState<Record<string, Reading | null>>({});
  const [group, setGroup] = useState<(typeof GROUPS)[number]["value"]>("text");
  const [kept, setKept] = useState<Asset[]>([]);
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
  const [error, setError] = useState("");
  const [inspecting, setInspecting] = useState<string | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const stop = useRef<AbortController | null>(null);
  // Leaving takes the Stop button away, so leaving stops the spending too.
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => { void listProjects().then(setProjects, () => {}); }, []);

  const pool = voicesFor(language);
  const shown = SHOWN.filter((s) => pool.some((v) => v.speaker === s));
  const speakers = picked.length ? picked : shown.length ? shown : pool.slice(0, 1).map((v) => v.speaker);
  useEffect(() => {
    let on = true;
    void Promise.all(KEPT.filter((t) => speakers.includes(t.speaker)).map((t) => loadTake(t.id).then((k) => k.asset, () => null))).then((l) => { if (on) setKept(l.filter((a): a is Asset => a !== null)); });
    return () => { on = false; };
  }, [speakers.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const samples = useMemo(() => {
    const seen = new Map<string, Omit<Sample, "reading">>();
    for (const run of list) if (run.ok && speakers.includes(run.speaker)) seen.set(run.id, { run, from: null });
    for (const p of projects) for (const a of Object.values(p.assets) as Asset[]) if (a.source === "bulbul" && speakers.includes(a.speaker) && !seen.has(a.id)) seen.set(a.id, { run: runOfAsset(a), from: p.name });
    for (const a of kept) if (speakers.includes(a.speaker) && !seen.has(a.id)) seen.set(a.id, { run: runOfAsset(a), from: "our own show" });
    return [...seen.values()];
  }, [list, projects, kept, speakers.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let on = true;
    void (async () => {
      for (const s of samples) {
        if (!on) return;
        if (s.run.id in readings) continue;
        const buf = await loadAsset(s.run.id).catch(() => null);
        const r = buf ? await readingOf(buf).catch(() => null) : null;
        if (on) setReadings((k) => ({ ...k, [s.run.id]: r }));
      }
    })();
    return () => { on = false; };
  }, [samples]); // eslint-disable-line react-hooks/exhaustive-deps

  const lines = own.trim() ? [{ category: "character" as const, text: own.trim() }] : LINES[language] ?? [];
  const jobs: Job[] = speakers.flatMap((speaker) => {
    const family = VOICE_LIBRARY.find((v) => v.speaker === speaker)?.family ?? "";
    const model = models.find((m) => m.startsWith(family));
    return model ? lines.map((l) => ({ ...l, speaker, language, model, settings: NEUTRAL })) : [];
  });
  const plan = planJobs(jobs, list, 1, true);
  const run = async () => {
    const ctl = (stop.current = new AbortController());
    setProgress({ done: 0, of: plan.run.length });
    try {
      setError(await runPlan(plan.run, ctl.signal, (done) => { setProgress({ done, of: plan.run.length }); return refresh(); }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the result.");
    }
    setProgress(null);
  };
  const save = async (e: Experiment, change: Partial<Experiment>) => {
    await db.put("experiments", { ...((await db.get<Experiment>("experiments", e.id)) ?? e), ...change });
    await refresh();
  };
  const hear = async (id: string, processed = false) => {
    const buf = await loadAsset(id);
    if (!buf) return setError("That recording is no longer in this browser.");
    await previewBuffer(buf, processed ? (ctx, i, o) => connectEffect(ctx, "radio", i, o) : undefined).catch((err: Error) => setError(err.message));
  };

  const of = (speaker: string) => samples.filter((s) => s.run.speaker === speaker).map((s) => ({ ...s, reading: readings[s.run.id] ?? null }));
  const num = (l: Sample[], read: (r: Reading, e: Experiment) => number | null | undefined, show: (v: number) => string) => {
    const v = l.flatMap((s) => { const n = s.reading ? read(s.reading, s.run) : null; return n === null || n === undefined || !Number.isFinite(n) ? [] : [n]; });
    return v.length ? `${show(median(v)!)} (n=${v.length})` : "not measured";
  };
  const rows: { name: string; of: (l: Sample[]) => React.ReactNode }[] = [
    { name: "Length", of: (l) => num(l, (r) => r.seconds, (v) => `${v.toFixed(2)} s`) },
    { name: "Speaking rate (estimated)", of: (l) => num(l, (r, e) => { const n = syllables(e.text); return n && r.voiced ? n / r.voiced : null; }, (v) => `${v.toFixed(1)} syllables/s`) },
    { name: "Average level", of: (l) => num(l, (r) => r.rmsDb, (v) => `${v.toFixed(1)} dBFS`) },
    { name: "Median pitch", of: (l) => num(l, (r) => r.f0?.median, (v) => `${Math.round(v)} Hz`) },
    { name: "Pitch range (middle 80%)", of: (l) => <PitchRange list={l} /> },
    { name: "Pitch variation", of: (l) => num(l, (r) => r.f0?.semitones, (v) => `${v.toFixed(1)} semitones`) },
    { name: "Pauses", of: (l) => num(l, (r) => (r.pauses.length / r.seconds) * 10, (v) => `${v.toFixed(1)} per 10 s`) },
    { name: "Average pause", of: (l) => num(l, (r) => (r.pauses.length ? r.pauses.reduce((n, p) => n + p.to - p.from, 0) / r.pauses.length : null), (v) => `${v.toFixed(2)} s`) },
    { name: "Silence", of: (l) => num(l, (r) => r.silenceRatio * 100, (v) => `${Math.round(v)}%`) },
    { name: "Repeats heard, of those asked for", of: (l) => num(l, (r, e) => { const n = expectedRepeats(e.text); return n >= 4 ? (100 * r.bursts.count) / n : null; }, (v) => `${Math.round(v)}%`) },
    { name: "Unevenness of repeats", of: (l) => num(l, (r, e) => (expectedRepeats(e.text) >= 4 && r.bursts.spacing !== null ? r.bursts.spacing * 100 : null), (v) => `${Math.round(v)}%`) },
    { name: "Clipped samples", of: (l) => num(l, (r) => r.clipped, (v) => String(v)) },
    { name: "Time to generate", of: (l) => { const v = l.flatMap((s) => (s.run.latencyMs === null || s.run.cached ? [] : [s.run.latencyMs])); return v.length ? `${Math.round(median(v)!)} ms (n=${v.length})` : "not measured"; } },
  ];
  const rated = (l: Sample[], k: (typeof SCALES)[number]) => l.flatMap((s) => s.run.scales?.[k] ?? []);
  const groups = new Map<string, Sample[]>();
  for (const s of samples) {
    const key = group === "text" ? s.run.text : group === "language" ? LANGUAGE_NAMES[s.run.language] ?? s.run.language : s.run.settings.pace === undefined ? "settings not recorded" : `pitch ${s.run.settings.pitch}, pace ${s.run.settings.pace}, loudness ${s.run.settings.loudness}, temperature ${s.run.settings.temperature}`;
    groups.set(key, [...(groups.get(key) ?? []), { ...s, reading: readings[s.run.id] ?? null }]);
  }
  const open = samples.find((s) => s.run.id === inspecting)?.run;
  const report = list.find((e) => e.id === reporting);
  const cols = `minmax(8rem,14rem) repeat(${speakers.length}, minmax(8.5rem,1fr))`;

  return (
    <div className="space-y-10">
      <div>
      <Front place="concert" title="What makes a voice that voice?">Compare up to three Bulbul voices. The numbers are measured from real recordings. The opinions come only from you.</Front>
      <div className="grid gap-4 md:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
        {speakers.map((s, i) => <Portrait key={s} speaker={s} tint={TINT[i]} list={of(s)} busy={samples.some((k) => k.run.speaker === s && !(k.run.id in readings))} hear={(id) => void hear(id)} figures={[["Pitch", rows[3].of(of(s))], ["Speed", rows[1].of(of(s))], ["Pauses", rows[6].of(of(s))]]} />)}
      </div>
      </div>
      <PitchMap lanes={speakers.map((s, i) => ({ speaker: s, tint: TINT[i], list: of(s) }))} hear={(id) => void hear(id)} />
      <div className="grid items-start gap-x-8 gap-y-6 rounded-2xl bg-[#1C2040] p-5 ring-1 ring-[#FFF1D6]/12 sm:p-7 lg:grid-cols-[1.55fr_1fr]">
        <div className="space-y-4">
          <h3 className="font-display text-xl font-bold">Choose the voices</h3>
          <Field label="Language"><Select value={language} options={LANGUAGE_OPTIONS} onChange={(l) => { setLanguage(l); setPicked([]); }} /></Field>
          <fieldset>
            <legend className="mb-1.5 text-xs text-[#FFF1D6]/75">{pool.length} configured voices</legend>
            <div className="flex flex-wrap gap-1.5">
              {pool.map((v) => <Button key={v.speaker} tone="plain" on={speakers.includes(v.speaker)} disabled={!speakers.includes(v.speaker) && picked.length === 3} onClick={() => setPicked(picked.includes(v.speaker) ? picked.filter((s) => s !== v.speaker) : [...picked, v.speaker])}>{v.name}, {v.style}</Button>)}
            </div>
          </fieldset>
        </div>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void run(); }}>
          <h3 className="font-display text-xl font-bold">Give them the same words</h3>
          <Field label={LINES[language] ? "Your own line, or leave empty for the four standard ones" : "A line in this language"}><input className={inputClass} maxLength={300} value={own} onChange={(e) => setOwn(e.target.value)} placeholder={LINES[language]?.[0].text} /></Field>
          <p className="text-xs text-[#FFF1D6]/65">{lines.length ? `${plan.run.length} new ${plan.run.length === 1 ? "request" : "requests"}${plan.reused.length ? `, ${plan.reused.length} already recorded` : ""}. Every voice reads the same words at neutral settings.` : "There is no standard script for this language yet, so write a line to compare with."}</p>
          {progress ? <div className="flex items-center gap-3"><progress className="h-2 flex-1 accent-[#54D6A5]" value={progress.done} max={progress.of} aria-label="Recording progress" /><Button onClick={() => stop.current?.abort()}>Stop</Button></div>
            : <Button tone="main" type="submit" disabled={!live || !plan.run.length}>{!live ? "Live voices are off" : plan.run.length ? `Record ${plan.run.length} ${plan.run.length === 1 ? "line" : "lines"}` : "All recorded"}</Button>}
          {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
        </form>
      </div>

      <div className="overflow-x-auto">
        <h3 className="font-display text-2xl font-bold">Every measurement</h3>
        <div role="table" aria-label="Voices compared" className="min-w-max text-sm sm:min-w-0">
          <Row cols={cols} head cells={["", ...speakers.map((s) => <span key={s} className="font-display text-lg font-bold">{label(s)}</span>)]} />
          <Row cols={cols} cells={["Published as", ...speakers.map((s) => { const v = VOICE_LIBRARY.find((k) => k.speaker === s)!; return `${v.style}, ${v.family}, ${v.language === "any" ? "any supported language" : LANGUAGE_NAMES[v.language] ?? v.language}`; })]} />
          <Row cols={cols} cells={["Used in", ...speakers.map((s) => projects.filter((p) => p.performers.some((a) => a.voice.speaker === s) || Object.values(p.assets).some((a) => a.speaker === s)).map((p) => p.name).join(", ") || "no project here")]} />
          <Row cols={cols} cells={["Problems you marked", ...speakers.map((s) => [...new Set(of(s).flatMap((k) => k.run.failure ?? []))].join(", ") || "none")]} />
          <Row cols={cols} head cells={["Measured", ...speakers.map((s) => `${of(s).length} recordings`)]} />
          {rows.map((r) => <Row key={r.name} cols={cols} cells={[r.name, ...speakers.map((s) => <React.Fragment key={s}>{r.of(of(s))}</React.Fragment>)]} />)}
          <Row cols={cols} head cells={["Your ratings", ...speakers.map((s) => (SCALES.some((k) => rated(of(s), k).length) ? "" : <span key={s} className="font-normal text-[#FFF1D6]/75">not rated yet</span>))]} />
          {SCALES.filter((k) => speakers.some((s) => rated(of(s), k).length)).map((k) => <Row key={k} cols={cols} cells={[<span key="k" className="capitalize">{k}</span>, ...speakers.map((s) => { const v = rated(of(s), k); return v.length ? `${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)} of 5 (n=${v.length})` : "not rated"; })]} />)}
        </div>
      </div>
      <p className="max-w-[70ch] text-xs text-[#FFF1D6]/60">Medians, with the number of recordings behind each. Rates and repeats are estimated from the text and the loudness curve. Recordings of different lines or settings are not a fair comparison; the standard lines are.</p>

      <section aria-label="Samples">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3"><h3 className="font-display text-2xl font-bold">Recordings</h3><label className="flex items-center gap-2 text-xs">Group by <Select value={group} options={[...GROUPS]} onChange={setGroup} /></label></div>
        {!samples.length && <p className="text-[#FFF1D6]/75">No recordings of {speakers.map(label).join(" or ")} in this browser yet.</p>}
        <ul className="space-y-4">
          {[...groups].map(([key, l]) => (
            <li key={key}>
              <p className="border-b border-[#FFF1D6]/12 pb-1 text-sm font-bold">{key}</p>
              <ul>
                {l.map(({ run: e, from }) => (
                  <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5 text-sm">
                    <b className="w-40">{label(e.speaker)}</b>
                    <Button onClick={() => void hear(e.id)}><Play className="h-3.5 w-3.5" aria-hidden />Raw</Button>
                    <Button tone="quiet" onClick={() => void hear(e.id, true)}>Radio</Button>
                    <Button tone="quiet" onClick={() => setInspecting(e.id)}>Inspect</Button>
                    <span className="min-w-40 flex-1 text-xs text-[#FFF1D6]/65">{group === "text" ? "" : `${e.text} `}{e.seconds?.toFixed(2)} s{from ? `, from ${from}` : ""}</span>
                    <Rate run={e} onSave={(scales) => void save(e, { scales })} />
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </section>
      {open && <InspectorDialog run={open} onClose={() => setInspecting(null)} onSave={(c) => void save(open, c)} onReport={() => { setInspecting(null); setReporting(open.id); }} />}
      {report && <FeedbackDialog run={report} list={list} onClose={() => setReporting(null)} />}
    </div>
  );
}

type Lane = { speaker: string; tint: string; list: Sample[] };

/** One voice at a glance: what it sounds like, then the three numbers that tell it apart. */
function Portrait({ speaker, tint, list, busy, figures, hear }: Omit<Lane, "list"> & { list: Sample[]; busy: boolean; figures: [string, React.ReactNode][]; hear: (id: string) => void }) {
  const first = list[0]?.run, [name, style] = label(speaker).split(", ");
  return (
    <div className="flex flex-col">
    <Figure of={COAT[tint]} className="h-36 self-center md:h-52" />
    <article className={`${GLASS} flex flex-1 flex-col p-5`} style={{ borderTop: `4px solid ${tint}` }}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-display text-2xl font-extrabold leading-tight">{name}<span className="block font-sans text-sm font-normal text-[#FFF1D6]/75">{style}</span></h3>
        {first && <button type="button" aria-label={`Hear ${name}`} onClick={() => hear(first.id)} className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-[#15172B] hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFF1D6]" style={{ background: tint }}><Play className="h-5 w-5 translate-x-px fill-current" aria-hidden /></button>}
      </div>
      {first ? (
        <>
          <Wave id={first.id} color={tint} className="mt-4 h-14" />
          <p className="mt-2 line-clamp-2 min-h-10 text-sm text-[#FFF1D6]/85">{first.text}</p>
          <dl className="mt-3 grid gap-1 border-t border-[#FFF1D6]/12 pt-3 text-sm">{figures.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-[#FFF1D6]/75">{k}</dt><dd className="font-bold tabular-nums">{busy ? "measuring…" : v}</dd></div>)}</dl>
        </>
      ) : <p className="mt-4 text-sm text-[#FFF1D6]/80">No recording of this voice here yet. Record the standard lines below to see its shape.</p>}
    </article>
    </div>
  );
}

/** Every recording by its middle pitch, on one scale. The bar is where most of that voice sits. */
function PitchMap({ lanes, hear }: { lanes: Lane[]; hear: (id: string) => void }) {
  const at = (hz: number) => Math.max(0, Math.min(100, (100 * Math.log(hz / PITCH.min)) / Math.log(PITCH.max / PITCH.min)));
  if (!lanes.some((l) => l.list.some((s) => s.reading?.f0))) return null;
  return (
    <figure className="rounded-2xl bg-[#1C2040] p-5 ring-1 ring-[#FFF1D6]/12 sm:p-7">
      <figcaption><h3 className="font-display text-2xl font-bold">How high, and how far it moves</h3><p className="mb-4 text-sm text-[#FFF1D6]/75">Each dot is the middle pitch of one recording. Press it to hear it. The bar covers the middle 80% of that voice.</p></figcaption>
      <div className="space-y-1">
        {lanes.map(({ speaker, tint, list }) => {
          const f = list.flatMap((s) => s.reading?.f0 ?? []), low = median(f.map((k) => k.low)), high = median(f.map((k) => k.high));
          return (
            <div key={speaker} className="grid items-center gap-x-4 sm:grid-cols-[9rem_1fr]">
              <b className="text-sm">{label(speaker)}</b>
              <div className="relative mr-3 h-11 border-b border-[#FFF1D6]/12">
                {low !== null && high !== null && <span className="absolute top-1/2 h-5 -translate-y-1/2 rounded-full opacity-25" style={{ background: tint, left: `${at(low)}%`, width: `${Math.max(1, at(high) - at(low))}%` }} />}
                {list.map(({ run: e, reading }) => reading?.f0 && (
                  <button key={e.id} type="button" onClick={() => hear(e.id)} title={`${Math.round(reading.f0.median)} Hz: ${e.text}`} aria-label={`${label(speaker)}, ${Math.round(reading.f0.median)} hertz: ${e.text} Play it`} className="absolute top-1/2 grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full hover:z-10 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-[#FFF1D6]" style={{ left: `${at(reading.f0.median)}%` }}>
                    <span className="h-3.5 w-3.5 rounded-full ring-2 ring-[#15172B]" style={{ background: tint }} />
                  </button>
                ))}
                {!f.length && <span className="absolute inset-y-0 left-0 flex items-center text-xs text-[#FFF1D6]/70">Not recorded yet</span>}
              </div>
            </div>
          );
        })}
        <div aria-hidden className="grid gap-x-4 sm:grid-cols-[9rem_1fr]"><span className="max-sm:hidden" /><div className="relative mr-3 h-5 text-xs tabular-nums text-[#FFF1D6]/75">{[60, 100, 150, 220, 330, 500].map((hz) => <span key={hz} className={`absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full whitespace-nowrap ${hz === 330 ? "max-sm:hidden" : ""}`} style={{ left: `${at(hz)}%` }}>{hz} Hz</span>)}</div></div>
      </div>
    </figure>
  );
}

function Row({ cols, cells, head }: { cols: string; cells: React.ReactNode[]; head?: boolean }) {
  return (
    <div role="row" className={`grid items-center gap-x-4 border-b py-1.5 ${head ? "border-[#FFF1D6]/30 pt-4 font-bold" : "border-[#FFF1D6]/10"}`} style={{ gridTemplateColumns: cols }}>
      {cells.map((c, i) => <div key={i} role={head ? "columnheader" : i ? "cell" : "rowheader"} className={i || head ? "tabular-nums" : "text-[#FFF1D6]/70"}>{c}</div>)}
    </div>
  );
}

const PITCH = { min: 60, max: 500 };
/** Where the middle 80% of a voice's pitch sits, on one log scale shared by every column. */
function PitchRange({ list }: { list: Sample[] }) {
  const f = list.flatMap((s) => s.reading?.f0 ?? []);
  if (!f.length) return <>not measured</>;
  const at = (hz: number) => (100 * Math.log(hz / PITCH.min)) / Math.log(PITCH.max / PITCH.min);
  const low = median(f.map((k) => k.low))!;
  const high = median(f.map((k) => k.high))!;
  const mid = median(f.map((k) => k.median))!;
  return (
    <span className="block" title={`${Math.round(low)} to ${Math.round(high)} Hz, middle ${Math.round(mid)} Hz. The bar runs from 60 to 500 Hz.`}>
      <span className="relative my-1 block h-2 rounded-full bg-[#FFF1D6]/12">
        <span className="absolute inset-y-0 rounded-full bg-[#54D6A5]" style={{ left: `${at(low)}%`, width: `${Math.max(2, at(high) - at(low))}%` }} />
        <span className="absolute -inset-y-1 w-0.5 bg-[#FFF1D6]" style={{ left: `${at(mid)}%` }} />
      </span>
      <span className="text-xs">{Math.round(low)} to {Math.round(high)} Hz</span>
    </span>
  );
}

function Rate({ run, onSave }: { run: Experiment; onSave: (s: NonNullable<Experiment["scales"]>) => void }) {
  const [scale, setScale] = useState<(typeof SCALES)[number]>("naturalness");
  const now = run.scales?.[scale];
  return (
    <span className="flex items-center gap-1">
      <Select aria-label="What to rate" value={scale} options={SCALES} onChange={setScale} />
      {[1, 2, 3, 4, 5].map((n) => <Button key={n} tone="quiet" className="px-2" on={now === n} aria-label={`${scale}: ${n} out of 5`} onClick={() => { const next = { ...run.scales }; if (now === n) delete next[scale]; else next[scale] = n; onSave(next); }}>{n}</Button>)}
    </span>
  );
}
