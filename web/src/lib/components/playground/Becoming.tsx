"use client";

import React, { useEffect, useRef, useState } from "react";
import { Bell, Pause, Play, Square } from "lucide-react";
import { BecomeSliders } from "@/lib/components/BecomeSlider";
import { Backdrop, GLASS } from "@/lib/components/studio/Room";
import { Button, Slider } from "@/lib/components/ui";
import { useBecoming } from "@/lib/components/useBecoming";
import { YourVoice } from "@/lib/components/YourVoice";
import { record, recordLoop } from "@/lib/audio/performance";
import { subjectOf, SUBJECTS } from "@/lib/audio/subjects";
import { becomeVideo } from "./becomeVideo";
import { ExportSound, type Way } from "./ExportSound";
import { paintSound } from "./picture";
import { LIVES, Turning } from "./Turning";

/** Every sound here is cut out of a voice. The slider decides how much of the person is left in it. */
export function Becoming() {
  const b = useBecoming(), { subject: s, become, mode, ready, hand, ear } = b;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);
  useEffect(() => { if (mode) setDrawn(true); }, [mode]);
  // Another sound starts on a clean sheet.
  useEffect(() => { const c = canvas.current; c?.getContext("2d")?.clearRect(0, 0, c.width, c.height); setDrawn(false); }, [s.id]);

  useEffect(() => {
    if (!mode) return;
    let raf = 0, bins = new Uint8Array(1024);
    const draw = () => {
      const c = canvas.current, g = c?.getContext("2d"), e = ear.current;
      if (c && g && e) {
        if (bins.length !== e.frequencyBinCount) bins = new Uint8Array(e.frequencyBinCount);
        g.drawImage(c, -2, 0);
        paintSound(g, e, bins, c.width - 2, 2, hand.current.become);
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [mode, hand, ear]);

  const thing = s.name.toLowerCase(), name = `${b.mine ? "my-voice" : "a-voice"}-becomes-${s.id}`;
  const ways: Way[] = [
    { id: "video", label: "Video to post", about: `The whole scene with its moving picture and slider, in 1080p, ${s.scene.seconds} s long. It is recorded while it plays, so keep this tab in front.`, video: async (shape, signal, on) => becomeVideo(s, await b.sound(), b.mine, shape, name, signal, on) },
    { id: "mix", label: "The whole scene, sound only", about: `${s.cast ? "The people turn" : "The person turns"} into the ${thing} from start to end, ${s.scene.seconds} s.`, sound: async () => record(s, await b.sound(), s.scene) },
    { id: "loop", label: "A loop, as the slider is now", about: "Goes round for ever without a seam. For a game, a film or a background.", loops: true, sound: async () => recordLoop(s, await b.sound(), hand.current) },
    s.cast
      ? { id: "people", label: "Each person alone, zipped", about: "One WAV for each person. Played together, they are the whole scene.", parts: async () => { const f = await b.sound(); return Promise.all(s.cast!.map(async (only) => ({ name: subjectOf(only).name, sound: await record(s, f, { ...s.scene, only }) }))); } }
      : { id: "both-sides", label: `Only the person and only the ${thing}, zipped`, about: "Two WAVs of the same scene that line up, so you can cut or fade between them.", parts: async () => { const f = await b.sound(); return Promise.all([0, 1].map(async (become) => ({ name: become ? s.name : "Person", sound: await record(s, f, { ...s.scene, moment: (t) => ({ ...s.scene.moment(t), become }) }) }))); } },
  ];

  const people = s.cast ?? [s.id];
  return (
    <section aria-label="Voice to sound">
      <Backdrop of={LIVES[s.id].place} />
      <div className="flex flex-wrap items-end justify-between gap-x-8">
        <div className="max-w-md pb-6 md:self-center">
          <h2 className="text-balance font-display text-3xl font-extrabold leading-tight sm:text-4xl">{b.mine ? `This ${thing} is you.` : s.title}</h2>
          <p className="mt-3 text-[#FFF1D6]/90">{b.mine ? "Every part of it was cut from what you just said." : s.about}</p>
        </div>
        <div aria-hidden className={`mx-auto flex items-end justify-center sm:h-72 md:mx-0 ${people.length > 1 ? "h-32" : "h-52"}`}>
          {people.map((k) => <Turning key={k} id={k} narrow={people.length > 1} value={b.each?.[k] ?? become} ear={() => b.ears.current[k]} />)}
        </div>
      </div>

      <div className={`${GLASS} !bg-[#0E1020]/85`}>
        <div role="group" aria-label="What they turn into" className="flex gap-2 overflow-x-auto border-b border-[#FFF1D6]/12 p-4 sm:grid sm:grid-cols-5 sm:px-5 lg:grid-cols-9">
          {SUBJECTS.map((k) => (
            <button key={k.id} type="button" aria-pressed={k.id === s.id} onClick={() => b.choose(k.id)} className={`group relative isolate flex h-[5.5rem] items-end max-sm:w-24 max-sm:shrink-0 overflow-hidden rounded-lg p-1.5 text-left text-xs font-bold leading-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFCA58] ${k.id === s.id ? "text-[#FFCA58] ring-[3px] ring-[#FFCA58]" : "hover:ring-2 hover:ring-[#FFF1D6]/40"}`}>
              <img src={`/sets/${LIVES[k.id].place}.jpg`} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover brightness-[.55]" />
              <img src={`/band/${k.id === "storm" ? "thunder" : k.id}.webp`} alt="" className={`absolute left-1/2 top-1.5 -z-10 w-auto max-w-none -translate-x-1/2 transition-transform duration-200 group-hover:scale-110 motion-reduce:transform-none ${/rain|thunder|storm/.test(k.id) ? "h-10" : "h-14"}`} />
              <span aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-1/2 bg-gradient-to-t from-[#0E1020] to-transparent" />{k.name}
            </button>
          ))}
        </div>

        <div className="p-4 sm:p-6">
          <BecomeSliders id={s.id} value={become} each={b.each} disabled={!ready} onChange={(v, who) => b.move({ become: v }, who)} />
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button tone="main" className="!min-h-14 !rounded-full !px-7 !text-lg max-sm:w-full max-sm:!px-3 max-sm:!text-base" disabled={!ready} onClick={() => (mode === "scene" ? b.stop() : void b.start("scene"))}>{mode === "scene" ? <Square className="h-5 w-5 fill-current" aria-hidden /> : <Play className="h-5 w-5 fill-current" aria-hidden />}{mode === "scene" ? "Stop the scene" : s.watch}</Button>
            <Button className="!min-h-11 !px-4 !text-sm" title="Plays on and on, so you can move the slider yourself" disabled={!ready} onClick={() => (mode === "free" ? b.stop() : void b.start("free"))}>{mode === "free" ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}{mode === "free" ? "Stop" : "Play"}</Button>
            {s.call && <Button className="!min-h-11 !px-4 !text-sm" disabled={!mode} onClick={b.call}><Bell className="h-4 w-4" aria-hidden />{s.call}</Button>}
            <ExportSound key={s.id} name={name} ways={ways} disabled={!ready} onOpen={b.stop} />
            <div className="w-full sm:ml-auto sm:w-48"><Slider label={s.pace.label} value={b.speed} min={s.pace.min} max={s.pace.max} step={s.pace.step} show={s.pace.show} onChange={(v) => b.move({ speed: v })} /></div>
          </div>
          {b.error && <p role="alert" className="mt-3 text-sm text-[#FF8B92]">{b.error}</p>}
          <div className="relative mt-5 overflow-hidden rounded-xl bg-[#0E1020] ring-1 ring-[#FFF1D6]/12">
            <canvas ref={canvas} width={1100} height={160} role="img" aria-label="A moving picture of the sound. Stacked lines are a voice, and scattered dust is not." className="block h-32 w-full sm:h-40" />
            {!drawn && <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-[#FFF1D6]/80">Play it and the sound is drawn here. Stacked lines are a voice. Watch them break up into dust.</p>}
          </div>
        </div>
        {s.say && <div className="border-t border-[#FFF1D6]/12 p-4 sm:px-6"><YourVoice subject={s} mine={b.mine} disabled={!ready} onQuiet={b.stop} onVoice={b.recast} /></div>}
      </div>
    </section>
  );
}
