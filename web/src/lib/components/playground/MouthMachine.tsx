"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import auditions from "@content/auditions.json";
import { Button, inputClass, Select, Slider } from "@/lib/components/ui";
import { vocalEngine } from "@/lib/audio/engine";
import { player } from "@/lib/audio/player";
import { addAsset, assetBuffers, loadAssets, requestSpeech } from "@/lib/project/assets";
import { detectLanguage, stationPerformer, voiceRequest } from "@/lib/project/cast";
import { patchClip, patchPerformer } from "@/lib/project/edit";
import { blankProject, EFFECTS, migrateProject, newClip, newId, type Performer, type Project } from "@/lib/project/schema";
import { loadTake } from "@/lib/project/recorded";
import { createProject, useStudio } from "@/lib/project/store";
import { ACTOR_IDS, type ActorId } from "@/lib/types";

const KEY = "vocalverse-mouth-machine-v1";
const LENGTH = 60;
const samples = (id: ActorId) => auditions.filter((a) => a.actor === id && !/zero/.test(a.id)).map((a) => a.text);

function fresh(): Project {
  const performers = ACTOR_IDS.map((id, i) => ({ ...stationPerformer(id), x: Math.round((-6 + i * 1.33) * 10) / 10 }));
  return {
    ...blankProject("Mouth Machine mix"), performers,
    clips: performers.map((p, i) => newClip(p.id, { kind: "foley", loop: true, duration: LENGTH, start: 0, fadeIn: 0.3, text: auditions.find((a) => a.id === `${p.id}-2`)?.text ?? samples(p.id as ActorId)[0], gain: i > 7 ? 0.8 : 1 })),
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
  return next;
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
      for (const [id, el] of Object.entries(meters.current)) if (el) el.style.transform = `scaleX(${(vocalEngine.levels[id] ?? 0).toFixed(3)})`;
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button tone="main" disabled={!ready} onClick={() => (player.playing ? player.pause() : void player.play(p, assetBuffers))}>{playing ? "Stop" : "Play all"}</Button>
        {silent.length > 0 && <Button disabled={!live} onClick={() => void perform(silent)}>Perform {silent.length} {silent.length === 1 ? "sound" : "sounds"} ({silent.length} Bulbul {silent.length === 1 ? "request" : "requests"})</Button>}
        <Button tone="quiet" onClick={() => { try { localStorage.setItem(KEY, JSON.stringify(p)); setStatus("Mix saved in this browser."); } catch { setError("Browser storage is full."); } }}>Save mix</Button>
        <Button tone="quiet" onClick={() => { setStatus("Back to the default mix."); player.pause(); void withApproved(fresh()).then(setP); }}>Reset</Button>
        <Button tone="quiet" disabled={!ready} onClick={() => void createProject({ ...p, id: newId("project"), loop: null, clips: p.clips.map((c) => ({ ...c, duration: 20 })) }).then((id) => router.push(`/studio/${id}`), (e: Error) => setError(e.message))}>Send to Studio</Button>
        <span role="status" className="text-xs text-[#54D6A5]">{status}</span>
      </div>
      {!live && <p className="text-sm text-[#FFCA58]">Performing new sounds needs live Sarvam access on the server.</p>}
      {error && <p role="alert" className="text-sm text-[#FF8B92]">{error}</p>}
      <ul className="grid gap-x-8 sm:grid-cols-2">
        {p.performers.map((a) => {
          const clip = p.clips.find((c) => c.performerId === a.id)!;
          const options = [...new Set([...samples(a.id as ActorId), clip.text])];
          return (
            <li key={a.id} className="space-y-2 border-t border-[#FFF1D6]/12 py-4">
              <div className="flex items-center gap-2">
                <span className="h-8 w-8 shrink-0 rounded-full" style={{ background: a.color }} aria-hidden />
                <span className="min-w-0 flex-1"><b className="block truncate font-display text-lg leading-tight">{a.name}</b><span className="text-xs text-[#FFF1D6]/60">{a.object}</span></span>
                <Button tone="quiet" on={a.solo} aria-label={`Solo ${a.name}`} onClick={() => set(a.id, { solo: !a.solo, mute: false })}>Solo</Button>
                <Button tone="quiet" aria-pressed={a.mute} className={a.mute ? "text-[#FF8B92]" : ""} aria-label={`Mute ${a.name}`} onClick={() => set(a.id, { mute: !a.mute })}>{a.mute ? "Muted" : "Mute"}</Button>
              </div>
              <div className="h-1.5 overflow-hidden bg-[#0E1020]" aria-hidden><span ref={(el) => { meters.current[a.id] = el; }} className="block h-full origin-left bg-[#54D6A5]" style={{ transform: "scaleX(0)" }} /></div>
              <div className="flex gap-2">
                <select aria-label={`${a.name}: sound`} className={inputClass} value={clip.text} onChange={(e) => change((q) => patchClip(q, clip.id, { text: e.target.value, stale: Boolean(clip.assetId) }))}>
                  {options.map((o) => <option key={o}>{o}</option>)}
                </select>
                <Button disabled={!live || busy[a.id]} onClick={() => void perform([a.id], !clip.stale)}>{busy[a.id] ? "…" : clip.assetId && !clip.stale ? "Again" : "Perform"}</Button>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                <Slider label="Volume" value={a.gain} min={0} max={1} step={0.01} show={(v) => `${Math.round(v * 100)}%`} onChange={(gain) => set(a.id, { gain })} />
                <Slider label="Left to right" value={a.x} min={-8} max={8} step={0.1} show={(v) => v.toFixed(1)} onChange={(x) => set(a.id, { x })} />
                <Slider label="Speed and pitch" value={a.rate} min={0.5} max={2} step={0.02} show={(v) => `${v.toFixed(2)}×`} onChange={(rate) => set(a.id, { rate })} />
                <Slider label="Density" value={a.density} min={0.25} max={4} step={0.25} show={(v) => `${v}×`} onChange={(density) => set(a.id, { density })} />
              </div>
              <Select aria-label={`${a.name}: treatment`} value={a.effect} options={EFFECTS.map((e) => ({ value: e, label: e === "none" ? "Raw voice" : `Processed: ${e}` }))} onChange={(effect) => set(a.id, { effect })} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
