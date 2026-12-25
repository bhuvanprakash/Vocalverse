import type { ActorId, ActorState, CaptionCue, TransportSnapshot } from "@/lib/types";
import { vocalEngine } from "@/lib/audio/engine";
import { INTRO_DURATION } from "@/lib/audio/transport";
import { PLATFORM_ZERO } from "@/lib/store/show";

/** Fire a one-shot only if this tick actually crossed `at`, not if we skipped a big gap. */
export function crossed(prev: number, elapsed: number, at: number, slop = 0.55): boolean {
  return prev < at && elapsed >= at && elapsed - at <= slop;
}

export function shouldHoldLoop(elapsed: number, at: number, introEnd = INTRO_DURATION): boolean {
  return elapsed >= at && elapsed < introEnd;
}

function rateFor(actors: readonly ActorState[], id: ActorId): number {
  return actors.find((a) => a.id === id)?.rate ?? 1;
}

class ShowConductor {
  private lastElapsed = -1;
  private loops = new Set<ActorId>();
  private fired = new Set<string>();

  reset(): void {
    this.lastElapsed = -1;
    this.fired.clear();
    this.loops.clear();
    vocalEngine.stopAll();
  }

  follow(snap: TransportSnapshot, actors: readonly ActorState[], cues: readonly CaptionCue[]): void {
    if (snap.paused || !snap.playing) {
      if (this.loops.size > 0) {
        vocalEngine.stopAll();
        this.loops.clear();
      }
      return;
    }

    if (snap.elapsed + 0.2 < this.lastElapsed) {
      this.fired.clear();
      this.loops.clear();
      vocalEngine.stopAll();
    }

    const prev = this.lastElapsed < 0 ? snap.elapsed : this.lastElapsed;
    const elapsed = snap.elapsed;
    this.lastElapsed = elapsed;

    if (snap.act === "reveal" || snap.act === "direct" || snap.act === "blackout") {
      if (this.loops.size > 0) {
        vocalEngine.stopAll();
        this.loops.clear();
      }
      vocalEngine.syncMix(actors, snap.activeCaption?.actor ?? null);
      return;
    }

    for (const cue of PLATFORM_ZERO.intro) {
      if (cue.action === "strike") {
        if (elapsed >= cue.at && this.loops.size > 0) {
          for (const id of this.loops) vocalEngine.stopActor(id);
          this.loops.clear();
        }
        continue;
      }

      if (cue.action === "loop") {
        const hold = shouldHoldLoop(elapsed, cue.at);
        if (hold && !this.loops.has(cue.actor)) {
          vocalEngine.playActor(cue.actor, `${cue.actor}-1`, true, rateFor(actors, cue.actor));
          this.loops.add(cue.actor);
        } else if (!hold && this.loops.has(cue.actor)) {
          vocalEngine.stopActor(cue.actor);
          this.loops.delete(cue.actor);
        }
        continue;
      }

      const id = `intro-${cue.at}-${cue.actor}-${cue.action}`;
      if (this.fired.has(id)) continue;
      if (!crossed(prev, elapsed, cue.at)) continue;
      this.fired.add(id);
      vocalEngine.playActor(cue.actor, `${cue.actor}-1`, false, rateFor(actors, cue.actor));
    }

    for (const cue of cues) {
      if (cue.act !== "strike") continue;
      if (this.fired.has(cue.id)) continue;
      if (!crossed(prev, elapsed, cue.at)) continue;
      this.fired.add(cue.id);
      vocalEngine.playActor(cue.actor, cue.id, false, rateFor(actors, cue.actor));
    }

    vocalEngine.syncMix(actors, snap.activeCaption?.actor ?? null);
  }
}

export const showConductor = new ShowConductor();
