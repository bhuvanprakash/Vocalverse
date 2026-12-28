"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { vocalEngine } from "@/lib/audio/engine";
import { drive, type Moment, type Playing } from "@/lib/audio/perform";
import { forged, forgeFrom } from "@/lib/audio/performance";
import { subjectOf, type SubjectId } from "@/lib/audio/subjects";

const AHEAD = 0.15;
const still = (id: SubjectId): Moment => { const s = subjectOf(id); return { become: 0, speed: s.pace.start, side: 0, away: 0, each: s.cast && Object.fromEntries(s.cast.map((c) => [c, 0])) }; };
/** Voices recorded on this page. They are never sent or saved, so they are gone when the page is. */
const own = new Map<SubjectId, unknown>();

/** Plays one subject at a time. `hand` is always where the slider is, for whoever draws it. */
export function useBecoming(first: SubjectId = "train") {
  const [id, setId] = useState<SubjectId>(first);
  const subject = subjectOf(id);
  const [shown, setShown] = useState<Moment>(() => still(first));
  const [mode, setMode] = useState<"" | "free" | "scene">("");
  const [ready, setReady] = useState(false);
  const [mine, setMine] = useState(() => own.has(first));
  const [error, setError] = useState("");
  const hand = useRef<Moment>(shown);
  const running = useRef<{ playing: Playing; stop: () => void } | null>(null);
  const ear = useRef<AnalyserNode | null>(null);
  /** One for each person, when there are several. */
  const ears = useRef<Partial<Record<SubjectId, AnalyserNode>>>({});
  const turn = useRef(0);

  useEffect(() => {
    let gone = false;
    setReady(false);
    forged(subjectOf(id)).then(() => { if (!gone) { setReady(true); setError(""); } }, (e: unknown) => { if (!gone) setError(e instanceof Error ? e.message : "The recording did not load."); });
    return () => { gone = true; };
  }, [id]);

  const stop = useCallback(() => { turn.current += 1; running.current?.stop(); }, []);
  useEffect(() => stop, [stop]);

  const start = useCallback(async (kind: "free" | "scene", who: SubjectId) => {
    stop();
    const mineNow = turn.current, s = subjectOf(who);
    try {
      const f = own.get(who) ?? (await forged(s));
      const unlocked = await vocalEngine.unlock(), out = vocalEngine.output;
      // Something else was pressed while this was getting ready.
      if (mineNow !== turn.current) return;
      if (!unlocked || !out) return setError("Your browser blocked sound. Press play again.");
      setError("");
      const ctx = out.context, analyser = () => { const a = ctx.createAnalyser(); a.fftSize = 2048; a.smoothingTimeConstant = 0.2; return a; }, listen = analyser();
      listen.connect(out);
      ear.current = listen;
      const playing = s.on(ctx, listen, f), zero = ctx.currentTime + 0.15, next = { t: 0, n: 0 };
      ears.current = playing.voices ? Object.fromEntries(Object.entries(playing.voices).map(([k, node]) => { const a = analyser(); node.connect(a); return [k, a]; })) : { [who]: listen };
      const calls = kind === "scene" ? [...s.scene.calls] : [], moment = kind === "scene" ? s.scene.moment : () => hand.current;
      const show = (m: Moment) => { hand.current = { ...hand.current, become: m.become, speed: m.speed, each: m.each }; setShown(hand.current); };
      const halt = () => {
        clearInterval(timer);
        playing.stop();
        setTimeout(() => listen.disconnect(), 500);
        ear.current = null;
        ears.current = {};
        running.current = null;
        setMode("");
      };
      const pump = () => {
        const t = ctx.currentTime - zero;
        if (kind === "scene" && t > s.scene.seconds) return halt();
        while (calls.length && calls[0] < t + AHEAD) { const at = calls.shift()!; playing.call?.(zero + at, moment(at)); }
        const m = moment(Math.max(0, t));
        if (kind === "scene") show(m);
        playing.set(ctx.currentTime, m);
        drive(playing, zero, next, t + AHEAD, moment);
      };
      const timer = setInterval(pump, 30);
      running.current = { playing, stop: halt };
      if (kind === "scene") show(moment(0));
      setMode(kind);
      pump();
    } catch (e) {
      if (mineNow === turn.current) setError(e instanceof Error ? e.message : "It could not be played.");
    }
  }, [stop]);

  /** Moves a slider: everybody, or only `who` in a scene with several. */
  const move = (patch: Partial<Pick<Moment, "become" | "speed">>, who?: SubjectId) => {
    const was = hand.current, cast = subject.cast;
    let next: Moment = { ...was, ...patch };
    if (cast && patch.become !== undefined) {
      const each = who ? { ...was.each, [who]: patch.become } : Object.fromEntries(cast.map((c) => [c, patch.become!]));
      next = { ...next, each, become: cast.reduce((n, c) => n + (each[c] ?? 0), 0) / cast.length };
    }
    hand.current = next;
    setShown(next);
    // Taking the slider takes over from the scene, from wherever it had got to.
    if (mode === "scene") void start("free", id);
  };
  const choose = (who: SubjectId) => {
    stop();
    hand.current = still(who);
    setShown(hand.current);
    // Not ready from this very moment, or a quick press on play would land on a button that is about to switch off.
    if (who !== id) setReady(false);
    setId(who);
    setMine(own.has(who));
    setError("");
  };
  /** Puts a visitor's voice in the part, or gives it back to the actor. */
  const recast = (voice: Float32Array | null) => {
    if (voice) own.set(id, forgeFrom(subject, voice)); else own.delete(id);
    setMine(Boolean(voice));
    void start("scene", id);
  };
  const call = () => { const ctx = vocalEngine.output?.context; if (ctx) running.current?.playing.call?.(ctx.currentTime + 0.02, hand.current); };
  return {
    subject, become: shown.become, speed: shown.speed, each: shown.each, mode, ready, mine, error, setError, hand, ear, ears, choose, move, recast, call, stop,
    sound: () => (own.has(id) ? Promise.resolve(own.get(id)) : forged(subject)),
    start: (kind: "free" | "scene", who: SubjectId = id) => start(kind, who),
  };
}
