import type { ActorId, CaptionCue, IntroCue, PlatformZeroScene, ShowAct, StrikeLine, TransportSnapshot } from "../types.ts";

export interface TransportOptions {
  /** Real clip lengths by cue id, so spoken lines never overlap. */
  lineDurations?: Record<string, number>;
}

const LINE_SECONDS = 4.2;
const INTRO_SECONDS = 2;
/** The camera leaves early, so it has arrived when the voice starts. */
const LEAD = 0.8;

/** One voice at a time: every line waits for the one before it, in the opening as in the breakdown. */
export function buildCaptionTimeline(scene: PlatformZeroScene, options: TransportOptions = {}): CaptionCue[] {
  const nameOf = (id: string) => scene.actors.find((a) => a.id === id)?.name ?? id.toUpperCase();
  let cursor = 0;
  const line = (act: "intro" | "strike", usual: number) => (l: IntroCue | StrikeLine, i: number): CaptionCue => {
    const id = `${act}-${i}-${l.actor}`;
    const at = cursor + (l.pause ?? 0.35), duration = options.lineDurations?.[id] || usual;
    cursor = at + duration;
    return { id, at, duration, actor: l.actor, label: nameOf(l.actor), text: l.text, en: l.en, hi: l.hi, act };
  };
  return [...scene.intro.map(line("intro", INTRO_SECONDS)), ...scene.strike.map(line("strike", LINE_SECONDS))];
}

export function actAtTime(elapsed: number, revealed: boolean, introDuration: number, strikeEnd: number): ShowAct {
  if (revealed && elapsed >= strikeEnd - 0.1) return "direct";
  if (elapsed < introDuration) return "intro";
  if (elapsed < strikeEnd) return "strike";
  return revealed ? "direct" : "reveal";
}

export class TransportMachine {
  private act: ShowAct = "blackout";
  private playing = false;
  private paused = false;
  private elapsed = 0;
  private revealed = false;
  private splitProgress = 0;
  private enterCount = 0;
  private readonly scene: PlatformZeroScene;
  private readonly options: TransportOptions;
  private cues: CaptionCue[];
  private introDuration = 0;
  private strikeEnd = 0;

  constructor(scene: PlatformZeroScene, options: TransportOptions = {}) {
    this.scene = scene;
    this.options = options;
    this.cues = buildCaptionTimeline(scene, options);
    this.measure();
  }

  private measure(): void {
    const end = (act: ShowAct) => { const c = this.cues.findLast((k) => k.act === act); return c ? c.at + c.duration : 0; };
    this.introDuration = end("intro");
    this.strikeEnd = end("strike");
  }

  /** Re-time the show to the loaded clips, at any point in the show. */
  fitDialogue(lineDurations: Record<string, number>): void {
    const past = this.elapsed - this.strikeEnd;
    const speaking = this.cues.findLast((c) => c.at <= this.elapsed);
    this.cues = buildCaptionTimeline(this.scene, { ...this.options, lineDurations });
    this.measure();
    // Keep the place after the strike, or a reveal already under way would jump.
    if (past >= 0) this.elapsed = this.strikeEnd + past;
    // Mid-show, the line that was playing silently starts again, now with its voice.
    else if (speaking) this.elapsed = this.cues.find((c) => c.id === speaking.id)!.at - 0.05;
  }

  /** Whose moment it is: who speaks now, is about to, or spoke last. Nobody before the first voice and after the last. */
  speaker(): ActorId | null {
    if (this.act !== "intro" && this.act !== "strike") return null;
    return this.cues.findLast((c) => c.at - LEAD <= this.elapsed)?.actor ?? null;
  }

  get totalDuration(): number {
    return this.strikeEnd;
  }

  enter(): boolean {
    if (this.enterCount > 0 && (this.playing || this.act !== "blackout")) {
      return false;
    }
    this.enterCount += 1;
    this.playing = true;
    this.paused = false;
    this.elapsed = 0;
    this.act = "intro";
    return true;
  }

  skipToStrike(): void {
    this.playing = true;
    this.paused = false;
    this.elapsed = this.introDuration;
    this.act = "strike";
  }

  skipToReveal(): void {
    this.playing = true;
    this.paused = false;
    this.elapsed = this.strikeEnd;
    this.act = "reveal";
  }

  reveal(): void {
    this.revealed = true;
    this.splitProgress = 1;
    if (this.elapsed < this.strikeEnd) {
      this.elapsed = this.strikeEnd;
    }
    this.act = "direct";
  }

  setSplitProgress(progress: number): void {
    this.splitProgress = Math.max(0, Math.min(1, progress));
    if (this.splitProgress > 0.05) {
      this.revealed = true;
    }
  }

  pause(): void {
    if (!this.playing) return;
    this.playing = false;
    this.paused = true;
  }

  resume(): void {
    if (this.act === "blackout") return;
    this.playing = true;
    this.paused = false;
  }

  replay(): void {
    this.playing = true;
    this.paused = false;
    this.elapsed = 0;
    // The set closes again, so the reveal can be performed again.
    this.revealed = false;
    this.splitProgress = 0;
    this.act = "intro";
  }

  tick(dtSeconds: number): TransportSnapshot {
    if (this.playing && !this.paused && Number.isFinite(dtSeconds) && dtSeconds > 0) {
      this.elapsed = this.elapsed + dtSeconds;
      this.act = actAtTime(this.elapsed, this.revealed, this.introDuration, this.strikeEnd);
    }
    return this.snapshot();
  }

  activeCaption(): CaptionCue | null {
    for (let i = this.cues.length - 1; i >= 0; i -= 1) {
      const cue = this.cues[i];
      if (this.elapsed >= cue.at && this.elapsed <= cue.at + cue.duration) {
        return cue;
      }
    }
    return null;
  }

  getCues(): readonly CaptionCue[] {
    return this.cues;
  }

  snapshot(): TransportSnapshot {
    return {
      act: this.act,
      playing: this.playing,
      paused: this.paused,
      elapsed: this.elapsed,
      revealed: this.revealed,
      splitProgress: this.splitProgress,
      enterCount: this.enterCount,
      activeCaption: this.act === "blackout" ? null : this.activeCaption(),
    };
  }
}
