"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Dices, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { Button, inputClass, Slider } from "@/lib/components/ui";
import { barSeconds, beatProject, pattern, PATTERN_NAMES, shuffled, stepAt, STEPS, WORDS, type Beat, type Row, type Sound } from "@/lib/audio/beatbox";
import { hush, vocalEngine } from "@/lib/audio/engine";
import { renderParts, renderProject } from "@/lib/audio/render";
import { addAsset, assetBuffers, levelOf, loadAsset, requestSpeech } from "@/lib/project/assets";
import { detectLanguage, stationPerformer, voiceRequest } from "@/lib/project/cast";
import { loadTake } from "@/lib/project/recorded";
import { LIMIT, type Asset } from "@/lib/project/schema";
import { createProject, useStudio } from "@/lib/project/store";
import type { ActorId } from "@/lib/types";
import { Backdrop, GLASS } from "@/lib/components/studio/Room";
import { ExportSound, type Way } from "./ExportSound";

const KEY = "vocalverse-beat-v1";
const AHEAD = 0.12;
const cast = Object.fromEntries(WORDS.map((w) => [w.actor, stationPerformer(w.actor)]));
const firstRows = (): Row[] => {
  const { on } = pattern(PATTERN_NAMES[0]);
  return WORDS.map((w, i) => ({ id: w.id, actor: w.actor, on: on[i], rate: w.rate, mute: false, sound: { word: w.word, assetId: `take-${w.take}`, from: w.from, to: w.to, gain: w.gain } }));
};
/** Where each ready-made beat is played. Anything else is a concert. */
const PLACE: Record<string, string> = { "Chai break": "market", "Night train": "station", "Pigeon solo": "rooftop", "Late announcement": "airport" };
/** The band, left to right, and how tall each stands. Pictures of this show's own 3D models. */
const BAND: [ActorId, string][] = [["announcer", "h-[92%]"], ["chai", "h-[88%]"], ["train", "h-[84%]"], ["pigeon", "h-[78%]"], ["thunder", "h-[48%]"]];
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
  const band = useRef<Partial<Record<ActorId, HTMLElement | null>>>({}), words = useRef<Partial<Record<ActorId, HTMLElement | null>>>({});
  const grid = useRef<HTMLDivElement>(null);
  const paint = useRef<{ row: string; step: number; on: boolean; moved: boolean } | null>(null);
  const sounding = useRef<Record<string, { src: AudioBufferSourceNode; gain: GainNode } | undefined>>({});
  const stop = useRef<(() => void) | null>(null);
  const struck = useRef(false);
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
    setTimeout(() => {
      const word = words.current[row.actor], still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (word) { word.textContent = row.sound.word; word.animate([{ opacity: 1, transform: still ? "none" : "translateY(10px) scale(.8)" }, { opacity: 1, transform: "none", offset: 0.2 }, { opacity: 0, transform: "none" }], { duration: 650, easing: "ease-out" }); }
      if (!still) band.current[row.actor]?.animate([{ transform: "none" }, { transform: "translateY(-9%) scale(.97, 1.07)", offset: 0.3 }, { transform: "scale(1.05, .95)", offset: 0.75 }, { transform: "none" }], { duration: 260, easing: "ease-out" });
    }, (when - ctx.currentTime) * 1000);
  }, []);

  /** A drum sounds when it is touched, not when it is let go. The first touch only counts once it is let go, because browsers keep sound locked until then. */
  const drum = (row: Row) => ({
    onPointerDown: (e: React.PointerEvent) => { struck.current = e.button === 0 && vocalEngine.unlocked; if (struck.current) hit(row); },
    onClick: (e: React.MouseEvent) => { if (!(struck.current && e.detail)) void vocalEngine.unlock().then((ok) => ok && hit(row)); struck.current = false; },
  });

  const toggle = useCallback(async () => {
    if (stop.current) return stop.current();
    if (!(await vocalEngine.unlock()) || !vocalEngine.output) return setError("Your browser blocked sound. Press play again.");
    const ctx = vocalEngine.output.context;
    let step = 0, bar = ctx.currentTime + 0.08, raf = 0, lit = -1;
    // The lit column is marked on the page itself, so playing never redraws the grid.
    const light = (n: number) => { lit = n; grid.current?.querySelectorAll<HTMLElement>("[data-step]").forEach((el) => el.toggleAttribute("data-now", Number(el.dataset.step) === n)); };
    const queue: { step: number; at: number }[] = [];
    const pump = () => {
      for (;;) {
        const b = now.current, at = bar + stepAt(step, b.tempo, b.swing);
        // A tab in the background only gets a turn once a second.
        if (at > ctx.currentTime + (document.hidden ? 1.6 : AHEAD)) return;
        for (const r of b.rows) if (r.on[step] && !r.mute) hit(r, at);
        queue.push({ step, at });
        step += 1;
        if (step === STEPS) { step = 0; bar += barSeconds(b.tempo); }
      }
    };
    const draw = () => {
      while (queue[1] && queue[1].at <= ctx.currentTime) queue.shift();
      if (queue[0] && queue[0].at <= ctx.currentTime && queue[0].step !== lit) light(queue[0].step);
      raf = requestAnimationFrame(draw);
    };
    pump();
    draw();
    const timer = setInterval(pump, 25);
    document.addEventListener("visibilitychange", pump);
    stop.current = () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", pump);
      cancelAnimationFrame(raf);
      for (const s of Object.values(sounding.current)) if (s) hush(s.src, s.gain);
      light(-1);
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

  useEffect(() => {
    const up = () => setTimeout(() => { paint.current = null; });
    addEventListener("pointerup", up);
    return () => removeEventListener("pointerup", up);
  }, []);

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
  const ways: Way[] = [
    { id: "mix", label: "4 bars", about: "The beat with its last echo.", sound: async (signal, onProgress) => (await renderProject(project(4), assetBuffers, { signal, onProgress })).audio },
    { id: "loop", label: "A loop of 4 bars", about: `Exactly 4 bars at ${beat.tempo} bpm. It goes round without a seam and fits on a music timeline.`, loops: true, sound: async (signal, onProgress) => {
      // The first of five bars is dropped, so the loop starts with the echo of the bar before it.
      const bar = barSeconds(beat.tempo), { audio } = await renderProject(project(5), assetBuffers, { to: bar * 5, signal, onProgress }), at = Math.round(bar * audio.sampleRate);
      return { ...audio, channels: audio.channels.map((c) => c.slice(at, at + Math.round(bar * 4 * audio.sampleRate))) };
    } },
    { id: "voices", label: "One file per voice, zipped", about: "4 bars of each person alone, to mix somewhere else.", parts: async (signal, onProgress) => (await renderParts(project(4), assetBuffers, { signal, onProgress })).parts.map((k) => ({ name: k.name, sound: k.result.audio })) },
  ];
  const setStep = (id: string, step: number, on: boolean) => setRow(id, (q) => ({ on: q.on.map((v, k) => (k === step ? on : v)) }));
  const chosen = PATTERN_NAMES.find((n) => { const { on } = pattern(n); return beat.rows.every((r, i) => r.on.every((v, k) => v === on[i][k])); });
  const empty = !beat.rows.some((r) => !r.mute && r.on.some(Boolean));

  return (
    <section aria-label="Beat Machine">
      <Backdrop of={chosen ? PLACE[chosen] : "concert"} />
      <div className="flex flex-wrap items-end justify-between gap-x-6">
        <div className="max-w-xs pb-6 md:self-center">
          <h2 className="text-balance font-display text-3xl font-extrabold leading-tight">Every drum is a word somebody said.</h2>
          <p className="mt-2 text-[#FFF1D6]/90">No samples. Five voices, cut from this show&rsquo;s own Sarvam Bulbul recordings. Tap anybody to hear them, or press Play. It costs nothing.</p>
        </div>
        {/* The band stands on the machine, and whoever is heard jumps. */}
        <div role="group" aria-label="The band" className="flex h-24 w-full items-end justify-between sm:h-52 md:w-auto md:justify-end md:gap-3 lg:gap-6">
          {BAND.map(([id, tall]) => {
            const mine = beat.rows.filter((r) => r.actor === id), off = mine.every((r) => r.mute), name = cast[id].name;
            return (
              <button key={id} type="button" disabled={!ready} aria-label={`Hear ${name}, ${cast[id].object}`} {...drum(mine.find((r) => !r.mute) ?? mine[0])}
                className={`relative flex h-full items-end justify-center rounded-lg transition-opacity focus-visible:outline-2 focus-visible:outline-[#FFCA58] ${id === "thunder" ? "pb-10 sm:pb-20" : ""} ${off ? "opacity-35" : ""}`}>
                <span ref={(el) => { words.current[id] = el; }} aria-hidden className="pointer-events-none absolute -top-5 z-10 whitespace-nowrap rounded-full px-3 py-0.5 font-display text-lg font-bold text-[#15172B] opacity-0 sm:text-xl" style={{ background: cast[id].color }} />
                <span ref={(el) => { band.current[id] = el; }} className={`flex ${tall} origin-bottom items-end`}><img src={`/band/${id}.webp`} alt="" draggable={false} className="h-full w-auto max-w-none drop-shadow-[0_6px_10px_rgba(0,0,0,.55)]" /></span>
              </button>
            );
          })}
        </div>
      </div>

      <div className={`${GLASS} !bg-[#0E1020]/85`}>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4 border-b border-[#FFF1D6]/12 p-4 sm:px-5">
          <Button tone="main" className="min-h-14 min-w-36 !rounded-full max-sm:w-full px-7 !text-lg" disabled={!ready} onClick={() => void toggle()}>{playing ? <Pause className="h-5 w-5 fill-current" aria-hidden /> : <Play className="h-5 w-5 fill-current" aria-hidden />}{!ready && !error ? "Loading…" : playing ? "Pause" : "Play"}</Button>
          <div className="w-36 max-sm:flex-1"><Slider label="Tempo" value={beat.tempo} min={60} max={160} step={1} show={(v) => `${v} bpm`} onChange={(tempo) => setBeat((b) => ({ ...b, tempo }))} /></div>
          <div className="w-28 max-sm:flex-1"><Slider label="Swing" value={beat.swing} min={0} max={1} step={0.05} show={(v) => `${Math.round(v * 100)}%`} onChange={(swing) => setBeat((b) => ({ ...b, swing }))} /></div>
          <div role="group" aria-label="Patterns" className="flex flex-wrap items-center gap-2 max-sm:w-full lg:ml-auto">
            {PATTERN_NAMES.map((n) => (
              <button key={n} type="button" aria-pressed={chosen === n} onClick={() => { const { on, ...more } = pattern(n); lay(on, more); }} className={`relative isolate flex h-14 w-[6.75rem] items-end max-sm:w-[calc(50%-0.25rem)] overflow-hidden rounded-lg p-1.5 text-left text-xs font-bold leading-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFCA58] ${chosen === n ? "ring-2 ring-[#FFCA58]" : "hover:ring-2 hover:ring-[#FFF1D6]/40"}`}>
                <img src={`/sets/${PLACE[n]}.jpg`} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" /><span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-[#0E1020] to-[#0E1020]/10" />{n}
              </button>
            ))}
          </div>
        </div>
        {error && <p role="alert" className="px-5 pt-4 text-sm text-[#FF8B92]">{error}</p>}

        <div ref={grid} className="px-3 py-3 sm:px-5">
          <div aria-hidden className="hidden grid-cols-[13rem_1fr_7.5rem] md:grid"><span /><div className="grid grid-cols-4">{[0, 1, 2, 3].map((k) => <span key={k} className="pl-1.5 font-display text-sm font-bold text-[#FFF1D6]/60">{k + 1}</span>)}</div></div>
          {beat.rows.map((r, n) => {
            const who = cast[r.actor];
            return (
              <div key={r.id} role="group" aria-label={`${who.name}: ${r.sound.word}`} className={`grid grid-cols-[1fr_7.5rem] items-center gap-y-1 py-1.5 md:grid-cols-[13rem_1fr_7.5rem] md:py-0 ${r.mute ? "opacity-45" : ""}`}>
                <div className="flex min-w-0 items-center gap-2.5 pr-3">
                  <button type="button" aria-label={`Hear ${r.sound.word}`} title={`Hear it (${n + 1})`} disabled={!ready} {...drum(r)} className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFCA58] motion-reduce:transform-none" style={{ background: `color-mix(in oklab, ${who.color} 55%, #0E1020)` }}>
                    <img src={`/band/${r.actor}.webp`} alt="" draggable={false} className="h-full w-full object-cover object-top" />
                  </button>
                  {editing?.row === r.id ? (
                    <form className="flex min-w-0 flex-1 gap-1" onSubmit={(e) => { e.preventDefault(); if (editing.text.trim()) void say(r, editing.text.trim()); }}>
                      <input autoFocus aria-label={`New word for ${who.name}`} maxLength={30} className={inputClass} value={editing.text} onChange={(e) => setEditing({ row: r.id, text: e.target.value })} onKeyDown={(e) => e.key === "Escape" && setEditing(null)} />
                      <Button type="submit" tone="main" disabled={!live || busy !== "" || !editing.text.trim()} title="One Bulbul request">{busy === r.id ? "…" : "Say it"}</Button>
                    </form>
                  ) : (
                    <button type="button" title={live ? "Change the word (1 Bulbul request)" : "New words need live Sarvam access on the server"} disabled={!live} onClick={() => setEditing({ row: r.id, text: "" })} className="min-w-0 flex-1 rounded text-left enabled:hover:text-[#FFCA58] focus-visible:outline-2 focus-visible:outline-[#FFCA58] disabled:cursor-default">
                      <span className="block truncate font-display text-lg font-bold leading-tight">{r.sound.word}</span>
                      <span className="block truncate text-xs text-[#FFF1D6]/70">{who.name}, {who.object}</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-8 max-md:order-last max-md:col-span-2 md:grid-cols-[repeat(16,minmax(0,1fr))]">
                  {r.on.map((on, i) => (
                    <button
                      key={i} type="button" data-step={i} aria-pressed={on} aria-label={`${r.sound.word}, step ${i + 1}`}
                      // With a mouse, pressing and pulling along a row fills it, or empties it.
                      onPointerDown={(e) => { if (e.pointerType === "mouse" && e.button === 0) paint.current = { row: r.id, step: i, on: !on, moved: false }; }}
                      onPointerEnter={() => { const p = paint.current; if (!p || (p.row === r.id && p.step === i && !p.moved)) return; if (!p.moved) { p.moved = true; setStep(p.row, p.step, p.on); } setStep(r.id, i, p.on); }}
                      onClick={() => { if (paint.current?.moved) return; setStep(r.id, i, !on); if (!on && !playing && ready) void vocalEngine.unlock().then((ok) => ok && hit(r)); }}
                      className="group/step h-11 select-none py-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#FFCA58] md:h-12"
                      // Every pad is equally wide, with 4px between them and 12px between beats.
                      style={{ paddingLeft: 6 - (i % 4) * 2, paddingRight: (i % 4) * 2 }}
                    >
                      <span className={`block h-full rounded-md transition-[background-color,box-shadow,scale] duration-150 motion-reduce:transition-none ${on ? "shadow-[inset_0_2px_0_#ffffff55,0_0_14px_-2px_var(--ink)] [background:var(--ink)] group-data-[now]/step:scale-110 group-data-[now]/step:[background:#FFF1D6] group-data-[now]/step:shadow-[0_0_22px_2px_var(--ink)]" : "bg-[#2A2F57] group-hover/step:bg-[#434a86] group-data-[now]/step:bg-[#4b5290]"}`} style={{ "--ink": who.color } as React.CSSProperties} />
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1 pl-3">
                  <input type="range" aria-label={`${r.sound.word}: pitch`} title="Pitch and speed" className="w-16 accent-[#FFCA58]" min={0.5} max={2} step={0.02} value={r.rate} onChange={(e) => setRow(r.id, () => ({ rate: Number(e.target.value) }))} />
                  <Button tone="quiet" className={`!min-h-10 px-2 ${r.mute ? "text-[#FF8B92]" : ""}`} aria-pressed={r.mute} aria-label={`Mute ${r.sound.word}`} title={r.mute ? "Let them play" : "Mute"} onClick={() => setRow(r.id, (q) => ({ mute: !q.mute }))}>{r.mute ? <VolumeX className="h-4 w-4" aria-hidden /> : <Volume2 className="h-4 w-4" aria-hidden />}</Button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[#FFF1D6]/12 p-4 sm:px-5">
          <Button className="!min-h-11 !px-4" onClick={() => lay(shuffled(beat.rows.length))}><Dices className="h-4 w-4" aria-hidden />Surprise me</Button>
          <Button tone="quiet" className="!min-h-11" onClick={() => lay(beat.rows.map(() => Array(STEPS).fill(false)))}>Clear</Button>
          <p className="text-xs text-[#FFF1D6]/75 max-lg:hidden">Drag along a row to fill it. Keys 1 to 8 play the voices, space starts and stops.</p>
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <ExportSound name="vocalverse-beat" ways={ways} disabled={!ready || empty || busy !== ""} onOpen={() => { if (playing) void toggle(); }} />
            <Button className="!min-h-11 !px-4" disabled={!ready || empty || busy !== ""} onClick={() => void guard("send", async () => router.push(`/studio/${await createProject(project(beat.rows.reduce((n, r) => n + r.on.filter(Boolean).length, 0) * 2 > LIMIT.clips ? 1 : 2))}`))}>Send to Studio</Button>
          </div>
        </div>
      </div>
    </section>
  );
}
