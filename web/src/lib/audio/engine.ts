import { playAloud } from "./session.ts";
import { resolveMix } from "./mix.ts";
import { ACTOR_IDS, type ActorId, type ActorState } from "../types.ts";

export interface ActorAudioNode {
  gain: GainNode;
  pan: StereoPannerNode;
  analyser: AnalyserNode;
  filter: BiquadFilterNode;
  data: Uint8Array<ArrayBuffer>;
  source: AudioBufferSourceNode | null;
  fade: GainNode | null;
  startedAt: number;
  offset: number;
}

/** How loud a voice is right now, 0 to 1. */
function loudness(analyser: AnalyserNode, data: Uint8Array<ArrayBuffer>): number {
  analyser.getByteTimeDomainData(data);
  let sum = 0;
  for (let i = 0; i < data.length; i += 1) sum += ((data[i] - 128) / 128) ** 2;
  return Math.min(1, Math.sqrt(sum / data.length) * 4.5);
}

/**
 * The compressor lets the first few milliseconds of a loud hit through, which went past full scale and crackled.
 * Everything up to 0.7 passes untouched; above that it bends, and never reaches 1.
 */
export const roundOff = (x: number) => { const a = Math.abs(x); return a <= 0.7 ? x : Math.sign(x) * (0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); };
function guard(ctx: BaseAudioContext, input: AudioNode): AudioNode {
  // A shaper only reads -1 to 1, so the sound goes in at a quarter and the curve is drawn four times as wide.
  const quarter = ctx.createGain(), shape = ctx.createWaveShaper(), n = 8193;
  quarter.gain.value = 0.25;
  shape.curve = Float32Array.from({ length: n }, (_, i) => roundOff(((2 * i) / (n - 1) - 1) * 4));
  input.connect(quarter).connect(shape);
  return shape;
}

/** Cutting a voice off mid-wave clicks, so it is let down over a few milliseconds first. */
export function hush(source: AudioBufferSourceNode, fade: GainNode | null): void {
  const t = source.context.currentTime;
  fade?.gain.setTargetAtTime(0, t, 0.005);
  source.onended = () => fade?.disconnect();
  try { source.stop(t + 0.04); } catch { /* It never started. */ }
}

/**
 * Imperative Web Audio engine kept completely outside React's render cycle.
 * Exposes post-mute mouth levels (0..1) via a flat mutable map read inside
 * React Three Fiber's useFrame without triggering setState.
 */
export class VocalAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private mediaDest: MediaStreamAudioDestinationNode | null = null;
  private readonly nodes = new Map<ActorId, ActorAudioNode>();
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly takes = new Map<ActorId, string>();
  private readonly encoded = new Map<string, Blob>();
  private readonly mouthLevels: Record<string, number>;
  private readonly rehearsalActive = new Set<ActorId>();
  private masterVolume = 0.85;
  private generation = 0;
  /** One more channel, for whoever the director has just brought on. */
  private guest: { id: string; source: AudioBufferSourceNode; fade: GainNode; analyser: AnalyserNode; data: Uint8Array<ArrayBuffer> } | null = null;

  private lent: { id: ActorId; analyser: AnalyserNode; data: Uint8Array<ArrayBuffer> }[] = [];

  constructor() {
    this.mouthLevels = Object.fromEntries(ACTOR_IDS.map((id) => [id, 0])) as Record<ActorId, number>;
  }

  get unlocked(): boolean {
    return this.ctx !== null && this.ctx.state === "running";
  }

  get levels(): Record<string, number> {
    return this.mouthLevels;
  }

  /** Audio clock and master bus, shared with the Studio player so there is only ever one context. */
  get now(): number {
    return this.ctx?.currentTime ?? 0;
  }

  get output(): GainNode | null {
    return this.masterGain;
  }

  /** Original encoded clip, so a performance can be copied into a project. */
  sourceOf(key: string): Blob | undefined {
    return this.encoded.get(key);
  }

  async unlock(): Promise<boolean> {
    if (typeof window === "undefined") return false;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();
        // A phone call or a locked screen stops the sound; it comes back when the page does.
        document.addEventListener("visibilitychange", () => { if (!document.hidden && this.ctx && this.ctx.state !== "running") void this.ctx.resume().catch(() => {}); });
        this.limiter = this.ctx.createDynamicsCompressor();
        this.limiter.threshold.value = -6;
        this.limiter.knee.value = 12;
        this.limiter.ratio.value = 8;
        this.limiter.attack.value = 0.005;
        this.limiter.release.value = 0.12;

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.masterVolume;

        this.mediaDest = this.ctx.createMediaStreamDestination();
        this.masterGain.connect(this.limiter);
        const safe = guard(this.ctx, this.limiter);
        safe.connect(this.ctx.destination);
        safe.connect(this.mediaDest);

        for (const id of ACTOR_IDS) {
          const gain = this.ctx.createGain();
          const pan = this.ctx.createStereoPanner();
          const filter = this.ctx.createBiquadFilter();
          filter.type = "allpass";
          const analyser = this.ctx.createAnalyser();
          analyser.fftSize = 256;
          gain.gain.value = 0;
          gain.connect(filter);
          filter.connect(pan);
          pan.connect(analyser);
          analyser.connect(this.masterGain);
          this.nodes.set(id, {
            gain,
            pan,
            analyser,
            filter,
            data: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)),
            source: null,
            fade: null,
            startedAt: 0,
            offset: 0,
          });
        }
      }
      playAloud();
      // Safari also has "interrupted", after a call.
      if (this.ctx.state !== "running") {
        await this.ctx.resume();
      }
      return this.ctx.state === "running";
    } catch {
      return false;
    }
  }

  setMasterVolume(vol: number): void {
    this.masterVolume = Number.isFinite(vol) ? Math.max(0, Math.min(1, vol)) : 0.85;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.03);
    }
  }

  async loadBufferFromBase64(key: string, audioBase64: string): Promise<AudioBuffer | null> {
    if (this.buffers.has(key)) return this.buffers.get(key) ?? null;
    if (!this.ctx) return null;
    try {
      const binary = atob(audioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      this.encoded.set(key, new Blob([bytes], { type: "audio/wav" }));
      const buf = await this.ctx.decodeAudioData(bytes.buffer.slice(0));
      this.buffers.set(key, buf);
      return buf;
    } catch {
      return null;
    }
  }

  async loadBufferFrom(key: string, blob: Blob): Promise<void> {
    if (!this.ctx || this.buffers.has(key)) return;
    this.encoded.set(key, blob);
    this.buffers.set(key, await this.ctx.decodeAudioData(await blob.arrayBuffer()));
  }

  playGuest(id: string, key: string): void {
    const buffer = this.buffers.get(key);
    if (!this.ctx || !this.masterGain || !buffer) return;
    this.stopGuest();
    const source = this.ctx.createBufferSource(), analyser = this.ctx.createAnalyser();
    source.buffer = buffer;
    analyser.fftSize = 256;
    const fade = this.ctx.createGain();
    source.connect(analyser).connect(fade).connect(this.masterGain);
    source.onended = () => { if (this.guest?.source === source) this.stopGuest(); };
    source.start();
    this.guest = { id, source, fade, analyser, data: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)) };
  }

  private stopGuest(): void {
    if (!this.guest) return;
    const { id, source, fade } = this.guest;
    this.guest = null;
    this.mouthLevels[id] = 0;
    hush(source, fade);
  }

  async loadBuffer(key: string, url: string): Promise<AudioBuffer | null> {
    if (this.buffers.has(key)) return this.buffers.get(key) ?? null;
    if (!this.ctx) return null;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      this.encoded.set(key, new Blob([arr.slice(0)]));
      const buf = await this.ctx.decodeAudioData(arr);
      this.buffers.set(key, buf);
      return buf;
    } catch {
      return null;
    }
  }

  async importLocalFile(actor: ActorId, file: File): Promise<{ key: string; url: string } | null> {
    if (!this.ctx) {
      const ok = await this.unlock();
      if (!ok || !this.ctx) return null;
    }
    try {
      const arr = await file.arrayBuffer();
      this.encoded.set(`local:${actor}:${file.name}`, file);
      const buf = await this.ctx.decodeAudioData(arr);
      const key = `local:${actor}:${file.name}`;
      this.buffers.set(key, buf);
      this.setTake(actor, key);
      const url = URL.createObjectURL(file);
      return { key, url };
    } catch {
      return null;
    }
  }

  /** The buffer this actor performs with: private import, approved take, or live line. */
  setTake(actor: ActorId, key: string): void {
    this.takes.set(actor, key);
  }

  takeFor(actor: ActorId): string | undefined {
    return this.takes.get(actor);
  }

  hasBuffer(key: string): boolean {
    return this.buffers.has(key);
  }

  bufferOf(key: string): AudioBuffer | undefined {
    return this.buffers.get(key);
  }

  durationOf(key: string | undefined): number {
    return (key && this.buffers.get(key)?.duration) || 0;
  }

  playActor(actor: ActorId, bufferKey: string, loop = true, rate = 1): void {
    if (!this.ctx) return;
    const node = this.nodes.get(actor);
    const buffer = this.buffers.get(bufferKey);
    if (!node || !buffer) return;
    this.stopActor(actor);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = loop;
    src.playbackRate.value = Math.max(0.5, Math.min(2, rate));
    const fade = this.ctx.createGain();
    src.connect(fade).connect(node.gain);
    node.source = src;
    node.fade = fade;
    node.startedAt = this.ctx.currentTime;
    node.offset = 0;
    src.start(0);
  }

  stopActor(actor: ActorId): void {
    const node = this.nodes.get(actor);
    if (!node || !node.source) return;
    hush(node.source, node.fade);
    node.source = null;
    node.fade = null;
  }

  stopAll(): void {
    this.generation += 1;
    this.stopGuest();
    for (const id of ACTOR_IDS) {
      this.stopActor(id);
      this.mouthLevels[id] = 0;
    }
    this.rehearsalActive.clear();
  }

  syncMix(actors: readonly ActorState[], duckForActor?: ActorId | null): void {
    const resolved = resolveMix(
      actors.map((a) => ({
        id: a.id,
        gain: a.gain,
        pan: a.pan,
        mute: a.mute,
        solo: a.solo,
      }))
    );
    const now = this.ctx?.currentTime ?? 0;
    for (const entry of resolved) {
      const id = entry.id as ActorId;
      const actor = actors.find((a) => a.id === id);
      const node = this.nodes.get(id);
      if (!actor || !node || !this.ctx) continue;

      const ducked = duckForActor && duckForActor !== id && !actor.solo ? 0.35 : 1;
      const targetGain = entry.gain * ducked;
      node.gain.gain.setTargetAtTime(targetGain, now, 0.045);
      node.pan.pan.setTargetAtTime(entry.pan, now, 0.045);

      if (actor.processed) {
        node.filter.type = id === "thunder" || id === "train" ? "lowpass" : "bandpass";
        node.filter.frequency.setTargetAtTime(id === "rain" ? 1800 : id === "bell" ? 1200 : 620, now, 0.05);
        node.filter.Q.setTargetAtTime(id === "rain" ? 0.8 : 1.4, now, 0.05);
      } else {
        node.filter.type = "allpass";
      }

      if (node.source) {
        node.source.playbackRate.setTargetAtTime(Math.max(0.5, Math.min(2, actor.rate)), now, 0.06);
      }
    }
  }

  /**
   * Called inside useFrame (no React setState).
   * In rehearsal mode (no loaded audio clip), synthesizes silent visual mouth
   * envelopes strictly honoring mute/solo so the stage reacts honestly.
   */
  sampleMouthLevels(actors: readonly ActorState[], activeCaptionActor: ActorId | null, timeSec: number): Record<string, number> {
    const resolved = resolveMix(
      actors.map((a) => ({ id: a.id, gain: a.gain, pan: a.pan, mute: a.mute, solo: a.solo }))
    );
    if (this.guest) this.mouthLevels[this.guest.id] = loudness(this.guest.analyser, this.guest.data);
    for (const entry of resolved) {
      const id = entry.id as ActorId;
      const actor = actors.find((a) => a.id === id);
      if (!actor || entry.gain <= 0) {
        this.mouthLevels[id] = 0;
        continue;
      }
      const node = this.nodes.get(id);
      if (node && node.source && this.ctx && this.ctx.state === "running") {
        this.mouthLevels[id] = loudness(node.analyser, node.data);
      } else if (activeCaptionActor === id) {
        const pulse = 0.5 + 0.5 * Math.sin(timeSec * 12 * actor.rate);
        this.mouthLevels[id] = Math.min(1, (0.28 + 0.62 * pulse) * entry.gain);
      } else {
        this.mouthLevels[id] *= 0.85;
      }
    }
    for (const l of this.lent) this.mouthLevels[l.id] = loudness(l.analyser, l.data);
    return this.mouthLevels;
  }

  /** Lets sounds made elsewhere move people on stage. */
  borrow(sounds: { id: ActorId; analyser: AnalyserNode }[]): void {
    this.lent = sounds.map((s) => ({ ...s, data: new Uint8Array(s.analyser.fftSize) }));
  }

  getRecordingStream(): MediaStream | null {
    return this.mediaDest?.stream ?? null;
  }

  get hasRealAudioLoaded(): boolean {
    return this.buffers.size > 0;
  }

  get currentGeneration(): number {
    return this.generation;
  }

  dispose(): void {
    this.stopAll();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.nodes.clear();
    this.buffers.clear();
    this.encoded.clear();
    this.takes.clear();
  }
}

export const vocalEngine = new VocalAudioEngine();
