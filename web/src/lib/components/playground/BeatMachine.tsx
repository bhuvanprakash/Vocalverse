"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Dices, Download, Pause, Play } from "lucide-react";
import { Button, inputClass, Slider } from "@/lib/components/ui";
import { barSeconds, beatProject, pattern, PATTERN_NAMES, shuffled, stepAt, STEPS, WORDS, type Beat, type Row, type Sound } from "@/lib/audio/beatbox";
import { vocalEngine } from "@/lib/audio/engine";
import { renderProject } from "@/lib/audio/render";
import { addAsset, assetBuffers, levelOf, loadAsset, requestSpeech } from "@/lib/project/assets";
import { detectLanguage, stationPerformer, voiceRequest } from "@/lib/project/cast";
import { download } from "@/lib/project/files";
import { loadTake } from "@/lib/project/recorded";
import { LIMIT, type Asset } from "@/lib/project/schema";
import { createProject, useStudio } from "@/lib/project/store";

const KEY = "vocalverse-beat-v1";
const AHEAD = 0.12;
const cast = Object.fromEntries(WORDS.map((w) => [w.actor, stationPerformer(w.actor)]));
const firstRows = (): Row[] => {
  const { on } = pattern(PATTERN_NAMES[0]);
  return WORDS.map((w, i) => ({ id: w.id, actor: w.actor, on: on[i], rate: w.rate, mute: false, sound: { word: w.word, assetId: `take-${w.take}`, from: w.from, to: w.to, gain: w.gain } }));
};
type Saved = { beat: Beat; own: Record<string, Asset> };

/** Words cut from real performances, played as drums. The audio clock keeps time; React only draws the grid. */
export function BeatMachine() {
  const router = useRouter();
  const live = useStudio((s) => s.live);
  const [beat, setBeat] = useState<Beat>(() => ({ tempo: pattern(PATTERN_NAMES[0]).tempo, swing: pattern(PATTERN_NAMES[0]).swing, rows: firstRows() }));
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [editing, setEditing] = useState<{ row: string; text: string } | null>(null);
  const now = useRef(beat);
  now.current = beat;
  const own = useRef<Record<string, Asset>>({});
  const faces = useRef<Record<string, HTMLElement | null>>({});
  const head = useRef<HTMLDivElement>(null);
  const sounding = useRef<Record<string, { src: AudioBufferSourceNode; gain: GainNode } | undefined>>({});
  const stop = useRef<(() => void) | null>(null);
  const saved = useRef(false);

  useEffect(() => {
    let gone = false;
    void (async () => {
      try {
        const old = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
        if (old?.beat.rows.length === WORDS.length && old.beat.rows.every((r, i) => r.id === WORDS[i].id && r.on.length === STEPS)) {
          // A word whose recording was cleared goes back to the one it came with.
          const fresh = firstRows();
          const kept = await Promise.all(old.beat.rows.map(async (r, i) => (r.sound.assetId.startsWith("take-") || (await loadAsset(r.sound.assetId).catch(() => null)) ? r : { ...r, sound: fresh[i].sound })));
          own.current = old.own ?? {};
          if (!gone) setBeat({ ...old.beat, rows: kept });
        }
      } catch {
        // An unreadable save starts fresh.
      }
      saved.current = true;
      try {
        for (const got of await Promise.all([...new Set(WORDS.map((w) => w.take))].map(loadTake))) own.current[got.asset.id] = got.asset;
        if (!gone) setReady(true);
      } catch (err) {
        if (!gone) setError(err instanceof Error ? err.message : "The sounds did not load.");
      }
    })();
    return () => { gone = true; stop.current?.(); };
  }, []);
  useEffect(() => {
    if (!saved.current) return;
    try { localStorage.setItem(KEY, JSON.stringify({ beat, own: own.current } satisfies Saved)); } catch { /* Storage is full; the beat still plays. */ }
  }, [beat]);

  const hit = useCallback((row: Row, at?: number) => {
    const out = vocalEngine.output, buffer = assetBuffers.get(row.sound.assetId);
    if (!out || !buffer) return;
    const ctx = out.context, when = Math.max(ctx.currentTime, at ?? 0), last = sounding.current[row.id];
    if (last) { last.gain.gain.setTargetAtTime(0, when, 0.005); last.src.stop(when + 0.04); }
    const src = ctx.createBufferSource(), gain = ctx.createGain(), long = (row.sound.to - row.sound.from) / row.rate;
    src.buffer = buffer;
    src.playbackRate.value = row.rate;
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(row.sound.gain, when + 0.005);
    gain.gain.setValueAtTime(row.sound.gain, when + Math.max(0.006, long - 0.03));
    gain.gain.linearRampToValueAtTime(0, when + long);
    src.connect(gain).connect(out);
    src.start(when, row.sound.from, row.sound.to - row.sound.from);
    const mine = { src, gain };
    sounding.current[row.id] = mine;
    src.onended = () => { gain.disconnect(); if (sounding.current[row.id] === mine) sounding.current[row.id] = undefined; };
    setTimeout(() => faces.current[row.id]?.animate([{ transform: "translateY(0) scale(1)" }, { transform: "translateY(-3px) scale(1.18, 1.3)" }, { transform: "translateY(0) scale(1)" }], { duration: 220, easing: "ease-out" }), (when - ctx.currentTime) * 1000);
  }, []);

  const toggle = useCallback(async () => {
    if (stop.current) return stop.current();
    if (!(await vocalEngine.unlock()) || !vocalEngine.output) return setError("Your browser blocked sound. Press play again.");
    const ctx = vocalEngine.output.context;
    let step = 0, bar = ctx.currentTime + 0.08, raf = 0;
    const queue: { step: number; at: number }[] = [];
    const pump = () => {
      for (;;) {
        const b = now.current, at = bar + stepAt(step, b.tempo, b.swing);
        if (at > ctx.currentTime + AHEAD) return;
        for (const r of b.rows) if (r.on[step] && !r.mute) hit(r, at);
        queue.push({ step, at });
        step += 1;
        if (step === STEPS) { step = 0; bar += barSeconds(b.tempo); }
      }
    };
    const draw = () => {
      while (queue[1] && queue[1].at <= ctx.currentTime) queue.shift();
      if (head.current && queue[0]) { head.current.style.opacity = "1"; head.current.style.left = `${(queue[0].step / STEPS) * 100}%`; }
      raf = requestAnimationFrame(draw);
    };
    pump();
    draw();
    const timer = setInterval(pump, 25);
    stop.current = () => {
      clearInterval(timer);
      cancelAnimationFrame(raf);
      for (const s of Object.values(sounding.current)) s?.src.stop();
      if (head.current) head.current.style.opacity = "0";
      stop.current = null;
      setPlaying(false);
    };
    setPlaying(true);
  }, [hit]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || (e.target as HTMLElement).closest("input, textarea, select, dialog")) return;
      const row = now.current.rows[Number(e.key) - 1];
      if (row) void vocalEngine.unlock().then((ok) => ok && hit(row));
      // On a button, space already means "press this one".
      else if (e.key === " " && !(e.target as HTMLElement).closest("button, a")) { e.preventDefault(); void toggle(); }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [hit, toggle]);

  const setRow = (id: string, change: (r: Row) => Partial<Row>) => setBeat((b) => ({ ...b, rows: b.rows.map((r) => (r.id === id ? { ...r, ...change(r) } : r)) }));
  const lay = (on: boolean[][], more: Partial<Beat> = {}) => setBeat((b) => ({ ...b, ...more, rows: b.rows.map((r, i) => ({ ...r, on: on[i] })) }));
  const guard = async (what: string, work: () => Promise<void>) => {
    setBusy(what);
    setError("");
    try { await work(); } catch (err) { setError(err instanceof Error ? err.message : "That did not work."); }
    setBusy("");
  };
  const say = (row: Row, text: string) => guard(row.id, async () => {
    const who = cast[row.actor], language = detectLanguage(text, "hi-IN");
    const said = await requestSpeech({ text, language, voice: voiceRequest(who) });
    const { asset, voiced } = await addAsset(said.blob, { text, speaker: said.speaker, model: said.model, language, latencyMs: said.cached ? null : said.latencyMs, source: "bulbul", settings: said.settings, requestId: said.requestId });
    own.current[asset.id] = asset;
    const { rms } = levelOf(assetBuffers.get(asset.id)!, voiced.start, voiced.end - voiced.start);
    const sound: Sound = { word: text, assetId: asset.id, from: voiced.start, to: voiced.end, gain: Math.min(1.6, 0.14 / Math.max(0.01, rms)) };
    setRow(row.id, () => ({ sound, rate: 1 }));
    setEditing(null);
    if (!stop.current && (await vocalEngine.unlock())) hit({ ...row, sound, rate: 1 });
  });
  const project = (bars: number) => beatProject(beat, bars, Object.values(cast), own.current);
  const empty = !beat.rows.some((r) => !r.mute && r.on.some(Boolean));

  return (
    <section aria-label="Beat Machine" className="space-y-6">
      <p className="max-w-2xl text-[#FFF1D6]/75">No drum samples here. Every hit is a word somebody said, cut from this show&rsquo;s own Sarvam Bulbul recordings. Playing costs nothing.</p>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <Button tone="main" className="min-h-12 min-w-32 px-6 !text-base" disabled={!ready} onClick={() => void toggle()}>{playing ? <Pause className="h-5 w-5" aria-hidden /> : <Play className="h-5 w-5" aria-hidden />}{!ready && !error ? "Loading…" : playing ? "Pause" : "Play"}</Button>
        <div className="w-40"><Slider label="Tempo" value={beat.tempo} min={60} max={160} step={1} show={(v) => `${v} bpm`} onChange={(tempo) => setBeat((b) => ({ ...b, tempo }))} /></div>
        <div className="w-32"><Slider label="Swing" value={beat.swing} min={0} max={1} step={0.05} show={(v) => `${Math.round(v * 100)}%`} onChange={(swing) => setBeat((b) => ({ ...b, swing }))} /></div>
        <div role="group" aria-label="Patterns" className="flex flex-wrap gap-1">
          {PATTERN_NAMES.map((n) => <Button key={n} onClick={() => { const { on, ...more } = pattern(n); lay(on, more); }}>{n}</Button>)}
          <Button onClick={() => lay(shuffled(beat.rows.length))}><Dices className="h-4 w-4" aria-hidden />Surprise me</Button>
          <Button tone="quiet" onClick={() => lay(beat.rows.map(() => Array(STEPS).fill(false)))}>Clear</Button>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}

      <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        <div className="relative min-w-[46rem]">
          <div className="pointer-events-none absolute inset-y-0 left-[13.5rem] right-24" aria-hidden><div ref={head} className="absolute inset-y-0 rounded-md bg-[#FFF1D6]/12 opacity-0" style={{ width: `${100 / STEPS}%` }} /></div>
          {beat.rows.map((r, n) => {
            const who = cast[r.actor];
            return (
              <div key={r.id} role="group" aria-label={`${who.name}: ${r.sound.word}`} className={`flex h-14 items-center border-b border-[#FFF1D6]/8 ${r.mute ? "opacity-45" : ""}`}>
                <div className="flex w-[13.5rem] shrink-0 items-center gap-2.5 pl-1.5 pr-3">
                  <button type="button" aria-label={`Hear ${r.sound.word}`} title={`Hear it (${n + 1})`} disabled={!ready} onClick={() => void vocalEngine.unlock().then((ok) => ok && hit(r))} className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFCA58]">
                    <span ref={(el) => { faces.current[r.id] = el; }} className="relative block h-9 w-9 rounded-full" style={{ background: who.color }}>
                      <span className="absolute left-2 top-2.5 h-1.5 w-1.5 rounded-full bg-[#15172B]" /><span className="absolute right-2 top-2.5 h-1.5 w-1.5 rounded-full bg-[#15172B]" /><span className="absolute bottom-2 left-1/2 h-1.5 w-3 -translate-x-1/2 rounded-full bg-[#15172B]" />
                    </span>
                  </button>
                  {editing?.row === r.id ? (
                    <form className="flex min-w-0 flex-1 gap-1" onSubmit={(e) => { e.preventDefault(); if (editing.text.trim()) void say(r, editing.text.trim()); }}>
                      <input autoFocus aria-label={`New word for ${who.name}`} maxLength={30} className={inputClass} value={editing.text} onChange={(e) => setEditing({ row: r.id, text: e.target.value })} onKeyDown={(e) => e.key === "Escape" && setEditing(null)} />
                      <Button type="submit" tone="main" disabled={!live || busy !== "" || !editing.text.trim()} title="One Bulbul request">{busy === r.id ? "…" : "Say it"}</Button>
                    </form>
                  ) : (
                    <button type="button" title={live ? "Change the word (1 Bulbul request)" : "New words need live Sarvam access on the server"} disabled={!live} onClick={() => setEditing({ row: r.id, text: "" })} className="min-w-0 flex-1 rounded text-left enabled:hover:text-[#FFCA58] focus-visible:outline-2 focus-visible:outline-[#FFCA58] disabled:cursor-default">
                      <span className="block truncate font-display text-lg font-bold leading-tight">{r.sound.word}</span>
                      <span className="block truncate text-xs text-[#FFF1D6]/60">{who.name}, {who.object}</span>
                    </button>
                  )}
                </div>
                <div className="grid flex-1" style={{ gridTemplateColumns: `repeat(${STEPS}, 1fr)` }}>
                  {r.on.map((on, i) => (
                    <button
                      key={i} type="button" aria-pressed={on} aria-label={`${r.sound.word}, step ${i + 1}`}
                      onClick={() => { setRow(r.id, (q) => ({ on: q.on.map((v, k) => (k === i ? !v : v)) })); if (!on && !playing && ready) void vocalEngine.unlock().then((ok) => ok && hit(r)); }}
                      className="group/step h-14 px-[3px] py-1.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#FFCA58]"
                    >
                      <span className={`block h-full rounded-md ${on ? "" : i % 8 < 4 ? "bg-[#2A2F57] group-hover/step:bg-[#3b427a]" : "bg-[#212547] group-hover/step:bg-[#3b427a]"}`} style={on ? { background: who.color } : undefined} />
                    </button>
                  ))}
                </div>
                <div className="flex w-24 shrink-0 items-center gap-1 pl-3">
                  <input type="range" aria-label={`${r.sound.word}: pitch`} title="Pitch and speed" className="w-12 accent-[#FFCA58]" min={0.5} max={2} step={0.02} value={r.rate} onChange={(e) => setRow(r.id, () => ({ rate: Number(e.target.value) }))} />
                  <Button tone="quiet" className={`px-1.5 ${r.mute ? "text-[#FF8B92]" : ""}`} aria-pressed={r.mute} aria-label={`Mute ${r.sound.word}`} onClick={() => setRow(r.id, (q) => ({ mute: !q.mute }))}>M</Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={!ready || empty || busy !== ""} onClick={() => void guard("wav", async () => download((await renderProject(project(4), assetBuffers)).wav, "vocalverse-beat.wav"))}><Download className="h-4 w-4" aria-hidden />{busy === "wav" ? "Mixing…" : "Download 4 bars"}</Button>
        <Button disabled={!ready || empty || busy !== ""} onClick={() => void guard("send", async () => router.push(`/studio/${await createProject(project(beat.rows.reduce((n, r) => n + r.on.filter(Boolean).length, 0) * 2 > LIMIT.clips ? 1 : 2))}`))}>Send to Studio</Button>
        <p className="text-xs text-[#FFF1D6]/60 max-sm:hidden">Keys 1 to 8 play the voices. Your beat is saved in this browser.</p>
      </div>
    </section>
  );
}
