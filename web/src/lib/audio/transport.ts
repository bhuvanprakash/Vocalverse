import type { CaptionCue, IntroCue, PlatformZeroScene, ShowAct, TransportSnapshot } from "../types.ts";

export interface TransportOptions {
  introDuration?: number;
  strikeLineDuration?: number;
  /** Real clip lengths by cue id, so spoken lines never overlap. */
  lineDurations?: Record<string, number>;
}

export const INTRO_DURATION = 15;
const DEFAULT_STRIKE_LINE_DURATION = 4.2;

export function buildCaptionTimeline(
  scene: PlatformZeroScene,
  options: TransportOptions = {}
): CaptionCue[] {
  const strikeStart = options.introDuration ?? INTRO_DURATION;
  const lineDur = options.strikeLineDuration ?? DEFAULT_STRIKE_LINE_DURATION;
  const cues: CaptionCue[] = [];
  const nameOf = (id: string) => scene.actors.find((a) => a.id === id)?.name ?? id.toUpperCase();

  const introText: Record<string, string> = {
    rain: "Tip tip, tap tap. (whispered rain)",
    clock: "Tick tock... tick tock...",
    steps: "Tak tok, tak tok — approaching from the left.",
    chai: "गरम चाय!",
    bell: "Tang! Tang! (opera diva bell)",
    pigeon: "Gutur goo!",
    train: "Chhuk chhuk, chhuk chhuk! (moving right to left)",
    announcer: "यात्रीगण कृपया ध्यान दें।",
  };

  for (let i = 0; i < scene.intro.length; i += 1) {
    const cue: IntroCue = scene.intro[i];
    // The breakdown opens on Raghu's failing rhythm, which has its own caption.
    if (cue.action === "strike") continue;
    const dur = cue.action === "loop" ? 2.2 : cue.action === "passLeft" ? 3.5 : 2.0;
    cues.push({
      id: `intro-${i}-${cue.actor}`,
      at: cue.at,
      duration: dur,
      actor: cue.actor,
      label: nameOf(cue.actor),
      text: introText[cue.actor] ?? cue.actor,
      act: "intro",
    });
  }

  let cursor = strikeStart;
  for (let i = 0; i < scene.strike.length; i += 1) {
    const line = scene.strike[i];
    const id = `strike-${i}-${line.actor}`;
    const clip = options.lineDurations?.[id];
    const duration = clip || lineDur;
    cursor += line.pause ?? 0.35;
    cues.push({
      id,
      at: cursor,
      duration,
      actor: line.actor,
      label: nameOf(line.actor),
      text: line.text,
      en: line.en,
      hi: line.hi,
      act: "strike",
    });
    cursor += duration;
  }

  return cues;
}

export function actAtTime(elapsed: number, revealed: boolean, introDuration = INTRO_DURATION, strikeEnd = 33.6): ShowAct {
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
  private readonly introDuration: number;
  private strikeEnd: number;

  constructor(scene: PlatformZeroScene, options: TransportOptions = {}) {
    this.scene = scene;
    this.options = options;
    this.introDuration = options.introDuration ?? INTRO_DURATION;
    this.cues = buildCaptionTimeline(scene, options);
    const last = this.cues[this.cues.length - 1];
    this.strikeEnd = last ? last.at + last.duration : this.introDuration + 16;
  }

  /** Re-time the strike to the loaded clips, at any point in the show. */
  fitDialogue(lineDurations: Record<string, number>): void {
    const past = this.elapsed - this.strikeEnd;
    const speaking = this.cues.findLast((c) => c.act === "strike" && c.at <= this.elapsed);
    this.cues = buildCaptionTimeline(this.scene, { ...this.options, lineDurations });
    const last = this.cues[this.cues.length - 1];
    if (last) this.strikeEnd = last.at + last.duration;
    // Keep the place after the strike, or a reveal already under way would jump.
    if (past >= 0) this.elapsed = this.strikeEnd + past;
    // Mid-strike, the line that was playing silently starts again, now with its voice.
    else if (speaking) this.elapsed = this.cues.find((c) => c.id === speaking.id)!.at - 0.05;
  }

  /** When the rest of the station gives up and the uncomfortable silence begins. */
  get hushAt(): number {
    const falter = this.cues.find((c) => c.act === "strike");
    return falter ? falter.at + falter.duration + 0.5 : this.introDuration;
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
