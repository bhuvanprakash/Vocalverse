"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import auditions from "@content/auditions.json";
import { Bell, Bird, Clock, CloudLightning, CloudRain, Coffee, Footprints, Megaphone, Play, Shuffle, Square, TrainFront, Wind, type LucideIcon } from "lucide-react";
import { Button, inputClass, Select, Slider } from "@/lib/components/ui";
import { vocalEngine } from "@/lib/audio/engine";
import { master } from "@/lib/audio/loudness";
import { forged, looped, record } from "@/lib/audio/performance";
import { player } from "@/lib/audio/player";
import { encodeWav, renderParts, renderProject } from "@/lib/audio/render";
import { subjectOf, type SubjectId } from "@/lib/audio/subjects";
import { addAsset, assetBuffers, loadAssets, requestSpeech } from "@/lib/project/assets";
import { detectLanguage, stationPerformer, voiceRequest } from "@/lib/project/cast";
import { patchClip, patchPerformer } from "@/lib/project/edit";
import { blankProject, EFFECTS, migrateProject, newClip, newId, type Performer, type Project } from "@/lib/project/schema";
import { loadTake } from "@/lib/project/recorded";
import { createProject, useStudio } from "@/lib/project/store";
import { ACTOR_IDS, type ActorId } from "@/lib/types";
import { ExportSound, type Way } from "./ExportSound";

const KEY = "vocalverse-mouth-machine-v1";
const LENGTH = 60;
const ICON: Record<ActorId, LucideIcon> = { train: TrainFront, rain: CloudRain, bell: Bell, pigeon: Bird, steps: Footprints, thunder: CloudLightning, clock: Clock, wind: Wind, chai: Coffee, announcer: Megaphone };
/** These four can be the real thing, cut from a voice by the engine, with nothing asked of Bulbul. */
const REAL: Partial<Record<ActorId, string>> = { train: "Real train, cut from a voice", rain: "Real rain, cut from a voice", thunder: "Real thunder, cut from a voice", wind: "Real wind, cut from a voice" };
/** Where everybody stands: how loud, and how far left or right. Whoever is not named is muted. */
const MIXES: { name: string; at: Partial<Record<ActorId, [gain: number, x: number]>> }[] = [
  { name: "Last train out", at: { train: [0.9, -1], rain: [0.35, 2], announcer: [0.45, 5], steps: [0.3, 3] } },
  { name: "Storm coming", at: { thunder: [0.95, 3], rain: [0.75, -1], wind: [0.6, -5], bell: [0.3, 6] } },
  { name: "Morning chai", at: { chai: [0.85, -2], pigeon: [0.5, 4], train: [0.25, -7], clock: [0.3, 6], steps: [0.35, 1] } },
  { name: "Empty platform", at: { wind: [0.7, 2], clock: [0.45, -3], pigeon: [0.25, 6] } },
];
const samples = (id: ActorId) => auditions.filter((a) => a.actor === id && !/zero/.test(a.id)).map((a) => a.text);

function fresh(): Project {
  const performers = ACTOR_IDS.map((id, i) => ({ ...stationPerformer(id), x: Math.round((-6 + i * 1.33) * 10) / 10 }));
  return {
    ...blankProject("Mouth Machine mix"), performers,
    clips: performers.map((p, i) => newClip(p.id, { kind: "foley", loop: true, duration: LENGTH, start: 0, fadeIn: 0.3, text: REAL[p.id as ActorId] ?? auditions.find((a) => a.id === `${p.id}-2`)?.text ?? samples(p.id as ActorId)[0], gain: i > 7 ? 0.8 : 1 })),
    loop: { start: 0, end: LENGTH },
  };
}

/** Puts approved recordings on the faders that have none, so there is something to play before anything is spent. */
async function withApproved(p: Project): Promise<Project> {
  let next = p;
  for (const id of ["pigeon", "chai", "announcer"]) {
    const clip = next.clips.find((c) => c.performerId === id && !c.assetId);
    if (!clip) continue;
    try {
      const { take, asset } = await loadTake(`${id}-2`);
      if (clip.text === take.text) next = patchClip({ ...next, assets: { ...next.assets, [asset.id]: asset } }, clip.id, { assetId: asset.id, stale: false });
    } catch {
      // That fader stays silent until it is performed.
    }
  }
  for (const id of Object.keys(REAL) as (ActorId & SubjectId)[]) {
    const clip = next.clips.find((c) => c.performerId === id && !c.assetId && c.text === REAL[id]);
    if (clip) next = await makeReal(next, id).catch(() => next);
  }
  return next;
}

/** The thing itself on somebody's fader, going round without a seam. */
async function makeReal(p: Project, id: ActorId & SubjectId): Promise<Project> {
  const s = subjectOf(id), clip = p.clips.find((c) => c.performerId === id)!;
  const speed = { train: 3.2, rain: 4.2, thunder: 0.17, wind: 0.45 }[id as "train" | "rain" | "thunder" | "wind"];
  const audio = looped(await record(s, await forged(s), { seconds: id === "rain" ? 9 : 15, moment: () => ({ become: 1, speed, side: 0, away: 0 }) }), 1.5);
  const one = { sampleRate: audio.sampleRate, channels: [audio.channels[0].map((x, i) => (x + audio.channels[1][i]) / 2)] };
  master(one, -20);
  // One recording under one name, however many times the page is opened.
  const { asset } = await addAsset(new Blob([encodeWav(one)], { type: "audio/wav" }), { text: REAL[id]!, speaker: "recorded voice", model: `bulbul, turned into ${s.name.toLowerCase()} here`, language: "hi-IN", latencyMs: null, source: "bulbul" }, `mouth-real-${id}`);
  return patchClip({ ...p, assets: { ...p.assets, [asset.id]: asset } }, clip.id, { text: REAL[id]!, assetId: asset.id, stale: false });
}

/** Ten mouths on ten faders. Same engine as the Studio. */
export function MouthMachine() {
  const router = useRouter();
  const live = useStudio((s) => s.live);
  const [p, setP] = useState<Project | null>(null);
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [chosen, setChosen] = useState<ActorId>("train");
  const pad = useRef<HTMLDivElement>(null);
  const meters = useRef<Record<string, HTMLSpanElement | null>>({});
  const latest = useRef<Project | null>(null);
  latest.current = p;

  useEffect(() => {
    let start = fresh();
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) start = migrateProject(JSON.parse(raw));
    } catch {
      // An unreadable save starts fresh.
    }
    setP(start);
    void loadAssets(start.clips.flatMap((c) => c.assetId ?? [])).then((gone) => {
      const whole = { ...start, clips: start.clips.map((c) => (c.assetId && gone.includes(c.assetId) ? { ...c, assetId: null } : c)) };
      return withApproved(whole).then((q) => setP((now) => (now === start ? q : now)));
    });
    player.onStateChange = () => setPlaying(player.playing);
    let raf = 0;
    const draw = () => {
      player.sampleLevels(vocalEngine.levels);
      for (const [id, el] of Object.entries(meters.current)) if (el) { const v = vocalEngine.levels[id] ?? 0; el.dataset.level = v.toFixed(3); el.style.transform = `scale(${(1 + Math.min(1, v) * 0.9).toFixed(3)})`; };
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(raf);
      player.pause();
      player.seek(0);
      player.onStateChange = () => useStudio.setState({ playing: player.playing });
    };
  }, []);

  if (!p) return null;
  const change = (f: (q: Project) => Project) => setP((q) => {
    if (!q) return q;
    const next = f(q);
    player.sync(next);
    return next;
  });
  const set = (id: string, c: Partial<Performer>) => change((q) => patchPerformer(q, id, c));

  const perform = async (ids: string[], again = false) => {
    setError("");
    setBusy((b) => ({ ...b, ...Object.fromEntries(ids.map((i) => [i, true])) }));
    const queue = [...ids];
    const work = async () => {
      for (let id = queue.shift(); id; id = queue.shift()) {
        const cast = latest.current!.performers.find((a) => a.id === id)!;
        const clip = latest.current!.clips.find((c) => c.performerId === id)!;
        try {
          const language = detectLanguage(clip.text, "hi-IN");
          const said = await requestSpeech({ text: clip.text, language, voice: voiceRequest(cast), trial: again && clip.assetId ? 1 + Math.floor(Math.random() * 99) : 0 });
          const { asset } = await addAsset(said.blob, { text: clip.text, speaker: said.speaker, model: said.model, language, latencyMs: said.latencyMs, source: "bulbul" });
          change((q) => patchClip({ ...q, assets: { ...q.assets, [asset.id]: asset } }, clip.id, { assetId: asset.id, stale: false }));
        } catch (err) {
          setError(`${cast.name}: ${err instanceof Error ? err.message : "failed"}`);
        }
        setBusy((b) => ({ ...b, [id]: false }));
      }
    };
    await Promise.all([work(), work(), work()]);
  };
  const silent = p.clips.filter((c) => !c.assetId || c.stale).map((c) => c.performerId);
  const ready = p.clips.some((c) => c.assetId);

  const a = p.performers.find((k) => k.id === chosen)!, clip = p.clips.find((c) => c.performerId === chosen)!, real = clip.text === REAL[chosen];
  const soloing = p.performers.some((k) => k.solo), hushed = (k: Performer) => k.mute || (soloing && !k.solo);
  const place = (id: string, e: React.PointerEvent) => {
    const box = pad.current!.getBoundingClientRect(), x = (e.clientX - box.left) / box.width, y = (e.clientY - box.top) / box.height;
    set(id, { x: Math.round((Math.max(0.03, Math.min(0.97, x)) * 16 - 8) * 10) / 10, gain: Math.round(Math.max(0, Math.min(1, 1 - (y - 0.1) / 0.8)) * 100) / 100, mute: false });
  };
  const nudge = (k: Performer, e: React.KeyboardEvent) => {
    const by = { ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[e.key];
    if (!by) return;
    e.preventDefault();
    set(k.id, { x: Math.max(-8, Math.min(8, k.x + by[0])), gain: Math.max(0, Math.min(1, Math.round((k.gain + by[1]) * 100) / 100)) });
  };
  const mix = (at: (typeof MIXES)[number]["at"], name: string) => {
    change((q) => q.performers.reduce((n, k) => { const to = at[k.id as ActorId]; return patchPerformer(n, k.id, to ? { gain: to[0], x: to[1], mute: false, solo: false } : { mute: true, solo: false }); }, q));
    setStatus(`${name} is on the platform.`);
  };
  const shuffle = () => mix(Object.fromEntries(p.performers.filter((k) => p.clips.some((c) => c.performerId === k.id && c.assetId)).filter(() => Math.random() < 0.65).map((k) => [k.id, [0.25 + Math.random() * 0.7, Math.round(Math.random() * 140 - 70) / 10]])), "A new mix");
  const swap = async (text: string) => {
    if (text !== REAL[chosen]) return change((q) => patchClip(q, clip.id, { text, assetId: null, stale: false }));
    try { const next = await makeReal(latest.current!, chosen as ActorId & SubjectId); change(() => next); } catch (e) { setError(e instanceof Error ? e.message : "That sound could not be made."); }
  };
  // Whoever is muted is not in the mix, so not in the files either.
  const heard = (seconds: number): Project => ({ ...p, loop: null, clips: p.clips.filter((c) => !hushed(p.performers.find((k) => k.id === c.performerId)!)).map((c) => ({ ...c, duration: seconds })) });
  const ways: Way[] = [
    ...[20, 60].map((n) => ({ id: n === 20 ? "mix" : "minute", label: `The mix, ${n === 20 ? "20 seconds" : "one minute"}`, about: "Everybody you can hear on the platform, as they stand now.", sound: async (signal: AbortSignal, onProgress: (v: number) => void) => (await renderProject(heard(n), assetBuffers, { to: n, signal, onProgress })).audio })),
    { id: "loop", label: "A loop, 20 seconds", about: "Goes round for ever without a seam. For a game, a film or a background.", loops: true, sound: async (signal, onProgress) => {
      const { audio } = await renderProject(heard(30), assetBuffers, { to: 23, signal, onProgress }), skip = audio.sampleRate;
      return looped({ ...audio, channels: audio.channels.map((c) => c.subarray(skip)) }, 2);
    } },
    { id: "mouths", label: "One file per mouth, zipped", about: "20 seconds of each person alone, to mix somewhere else.", parts: async (signal, onProgress) => (await renderParts(heard(20), assetBuffers, { to: 20, signal, onProgress })).parts.map((k) => ({ name: k.name, sound: k.result.audio })) },
  ];
  const options = [...new Set([...(REAL[chosen] ? [REAL[chosen]!] : []), ...samples(chosen), clip.text])];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl font-extrabold leading-tight sm:text-4xl">Put ten mouths on a platform.</h2>
        <p className="mt-2 max-w-xl text-[#FFF1D6]/80">Drag anybody. Up is louder, and left and right are left and right in your ears.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button tone="main" className="!min-h-11 !px-5 !text-base" disabled={!ready} onClick={() => (player.playing ? player.pause() : void player.play(p, assetBuffers))}>{playing ? <Square className="h-4 w-4 fill-current" aria-hidden /> : <Play className="h-4 w-4 fill-current" aria-hidden />}{playing ? "Stop" : "Play all"}</Button>
        <div role="group" aria-label="Ready-made mixes" className="flex flex-wrap gap-2">{MIXES.map((m) => <Button key={m.name} className="!min-h-11" onClick={() => mix(m.at, m.name)}>{m.name}</Button>)}</div>
        <Button tone="quiet" className="!min-h-11" disabled={!ready} onClick={shuffle}><Shuffle className="h-4 w-4" aria-hidden />Shuffle</Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div ref={pad} role="group" aria-label="The platform" className="relative isolate h-[26rem] touch-none select-none overflow-hidden rounded-2xl sm:h-[30rem]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/sets/station.jpg" alt="" draggable={false} className="absolute inset-0 -z-20 h-full w-full object-cover" />
          <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,#0E1020f2,#0E1020a6)]" />
          <span aria-hidden className="absolute left-3 top-3 text-xs text-[#FFF1D6]/80">Louder</span><span aria-hidden className="absolute bottom-3 left-3 text-xs text-[#FFF1D6]/80">Quieter, on the left</span><span aria-hidden className="absolute bottom-3 right-3 text-xs text-[#FFF1D6]/80">On the right</span>
          {p.performers.map((k) => {
            const Icon = ICON[k.id as ActorId], voiced = p.clips.some((c) => c.performerId === k.id && c.assetId), off = hushed(k) || !voiced;
            return (
              <button key={k.id} type="button" aria-pressed={chosen === k.id} aria-label={`${k.name}, ${k.object}: volume ${Math.round(k.gain * 100)}%, ${k.x < -0.5 ? `${-k.x} left` : k.x > 0.5 ? `${k.x} right` : "centre"}${!voiced ? ", not performed yet" : hushed(k) ? ", muted" : ""}`}
                onClick={() => setChosen(k.id as ActorId)} onKeyDown={(e) => nudge(k, e)}
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setChosen(k.id as ActorId); }}
                onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId) && (Math.abs(e.movementX) + Math.abs(e.movementY) > 0)) place(k.id, e); }}
                className={`absolute grid w-16 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none justify-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFCA58] active:cursor-grabbing ${chosen === k.id ? "z-10" : ""}`}
                style={{ left: `clamp(2rem, ${((k.x + 8) / 16) * 100}%, calc(100% - 2rem))`, top: `${10 + (1 - k.gain) * 80}%`, opacity: off ? 0.45 : 1 }}>
                <span className="relative grid h-12 w-12 place-items-center">
                  <span ref={(el) => { meters.current[k.id] = el; }} aria-hidden className="absolute inset-0 rounded-full opacity-35" style={{ background: k.color }} />
                  <span className={`relative grid h-12 w-12 place-items-center rounded-full text-[#15172B] ${chosen === k.id ? "outline outline-[3px] outline-[#FFF1D6]" : ""}`} style={{ background: k.color }}><Icon className="h-6 w-6" aria-hidden /></span>
                </span>
                <span className="mt-1 max-w-20 truncate rounded bg-[#0E1020]/80 px-1.5 text-xs font-bold">{k.name.replace(/^(The|Mr\.?|Mrs\.?) /, "").split(" ")[0]}</span>
              </button>
            );
          })}
        </div>
        <section aria-label="Who you picked" className="space-y-3 rounded-2xl bg-[#1C2040] p-4">
          <div><h3 className="font-display text-xl font-bold leading-tight">{a.name}</h3><p className="text-xs text-[#FFF1D6]/75">{a.object}</p></div>
          <div className="flex gap-2">
            <Button on={a.solo} aria-label={`Solo ${a.name}`} onClick={() => set(a.id, { solo: !a.solo, mute: false })}>Solo</Button>
            <Button aria-pressed={a.mute} className={a.mute ? "text-[#FF8B92]" : ""} aria-label={`Mute ${a.name}`} onClick={() => set(a.id, { mute: !a.mute })}>{a.mute ? "Muted" : "Mute"}</Button>
          </div>
          <label className="block text-xs text-[#FFF1D6]/75">What they say
            <select aria-label={`${a.name}: sound`} className={`${inputClass} mt-1`} value={clip.text} onChange={(e) => void swap(e.target.value)}>{options.map((o) => <option key={o}>{o}</option>)}</select>
          </label>
          {!real && <Button className="w-full" disabled={!live || busy[a.id]} onClick={() => void perform([a.id], !clip.stale)}>{busy[a.id] ? "Performing…" : clip.assetId ? "Another take (1 request)" : "Perform it (1 request)"}</Button>}
          <Slider label="Volume" value={a.gain} min={0} max={1} step={0.01} show={(v) => `${Math.round(v * 100)}%`} onChange={(gain) => set(a.id, { gain })} />
          <Slider label="Left to right" value={a.x} min={-8} max={8} step={0.1} show={(v) => v.toFixed(1)} onChange={(x) => set(a.id, { x })} />
          <Slider label="Speed and pitch" value={a.rate} min={0.5} max={2} step={0.02} show={(v) => `${v.toFixed(2)}×`} onChange={(rate) => set(a.id, { rate })} />
          <Slider label="Density" value={a.density} min={0.25} max={4} step={0.25} show={(v) => `${v}×`} onChange={(density) => set(a.id, { density })} />
          <Select aria-label={`${a.name}: treatment`} value={a.effect} options={EFFECTS.map((e) => ({ value: e, label: e === "none" ? "No treatment" : `Treatment: ${e}` }))} onChange={(effect) => set(a.id, { effect })} />
        </section>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {silent.length > 0 && <Button disabled={!live} onClick={() => void perform(silent)}>Perform the {silent.length} silent {silent.length === 1 ? "mouth" : "mouths"} ({silent.length} {silent.length === 1 ? "request" : "requests"})</Button>}
        <ExportSound name="mouth-machine" ways={ways} disabled={!ready} onOpen={() => player.pause()} />
        <Button disabled={!ready} onClick={() => void createProject({ ...p, id: newId("project"), loop: null, clips: p.clips.map((c) => ({ ...c, duration: 20 })) }).then((id) => router.push(`/studio/${id}`), (e: Error) => setError(e.message))}>Send to Studio</Button>
        <Button tone="quiet" onClick={() => { try { localStorage.setItem(KEY, JSON.stringify(p)); setStatus("Mix saved in this browser."); } catch { setError("Browser storage is full."); } }}>Save mix</Button>
        <Button tone="quiet" onClick={() => { setStatus("Back to the default mix."); player.pause(); void withApproved(fresh()).then(setP); }}>Reset</Button>
        <span role="status" className="text-xs text-[#54D6A5]">{status}</span>
      </div>
      {!live && silent.length > 0 && <p className="text-sm text-[#FFCA58]">The faded ones have no recording yet. Performing them needs live Sarvam access on the server.</p>}
      {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
    </div>
  );
}
