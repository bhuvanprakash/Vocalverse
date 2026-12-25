import type { CaptionCue, IntroCue, PlatformZeroScene, ShowAct, TransportSnapshot } from "../types.ts";

export interface TransportOptions {
  introDuration?: number;
  strikeLineDuration?: number;
}

const DEFAULT_INTRO_DURATION = 15;
const DEFAULT_STRIKE_LINE_DURATION = 4.2;

export function buildCaptionTimeline(
  scene: PlatformZeroScene,
  options: TransportOptions = {}
): CaptionCue[] {
  const strikeStart = options.introDuration ?? DEFAULT_INTRO_DURATION;
  const lineDur = options.strikeLineDuration ?? DEFAULT_STRIKE_LINE_DURATION;
  const cues: CaptionCue[] = [];

  const introText: Record<string, string> = {
    rain: "Tip tip, tap tap. (whispered rain)",
    clock: "Tick tock... tick tock...",
    steps: "Tak tok, tak tok — approaching from the left.",
    chai: "गरम चाय! गरमा गरम चाय!",
    bell: "Tang! Tang! (opera diva bell)",
    pigeon: "Gutur goo!",
    train: "Chhuk chhuk, chhuk chhuk! (moving right to left)",
    announcer: "कृपया ध्यान दें।",
    strike: "— Silence. A comic beat. —",
  };

  for (let i = 0; i < scene.intro.length; i += 1) {
    const cue: IntroCue = scene.intro[i];
    const key = cue.action === "strike" ? "strike" : cue.actor;
    const dur = cue.action === "loop" ? 2.2 : cue.action === "passLeft" ? 3.5 : cue.action === "strike" ? 1.8 : 2.0;
    cues.push({
      id: `intro-${i}-${cue.actor}`,
      at: cue.at,
      duration: dur,
      actor: cue.actor,
      label: cue.action === "strike" ? "STAGE" : cue.actor.toUpperCase(),
      text: introText[key] ?? cue.actor,
      act: cue.action === "strike" ? "strike" : "intro",
    });
  }

  let cursor = strikeStart + 1.8;
  for (let i = 0; i < scene.strike.length; i += 1) {
    const line = scene.strike[i];
    cues.push({
      id: `strike-${i}-${line.actor}`,
      at: cursor,
      duration: lineDur,
      actor: line.actor,
      label: line.actor.toUpperCase(),
      text: line.text,
      act: "strike",
    });
    cursor += lineDur;
  }

  return cues;
}

export function actAtTime(elapsed: number, revealed: boolean, introDuration = DEFAULT_INTRO_DURATION, strikeEnd = 33.6): ShowAct {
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
  private readonly cues: CaptionCue[];
  private readonly introDuration: number;
  private readonly strikeEnd: number;

  constructor(scene: PlatformZeroScene, options: TransportOptions = {}) {
    this.introDuration = options.introDuration ?? DEFAULT_INTRO_DURATION;
    this.cues = buildCaptionTimeline(scene, options);
    const last = this.cues[this.cues.length - 1];
    this.strikeEnd = last ? last.at + last.duration : this.introDuration + 16;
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
    this.act = "intro";
  }

  tick(dtSeconds: number): TransportSnapshot {
    if (this.playing && !this.paused && Number.isFinite(dtSeconds) && dtSeconds > 0) {
      this.elapsed = Math.min(this.elapsed + dtSeconds, this.strikeEnd + 600);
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
