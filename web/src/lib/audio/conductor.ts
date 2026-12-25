import type { ActorId, ActorState, CaptionCue, TransportSnapshot } from "@/lib/types";
import { vocalEngine } from "@/lib/audio/engine";
import { INTRO_DURATION } from "@/lib/audio/transport";
import { BEATS, beatInterval, introPan } from "@/lib/audio/beats";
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

const NERVES = new Set(["shy", "stage fright", "strike", "reluctant"]);

/** A miscast line this actor's current role has earned, if its clip is loaded. */
function miscastKey(actor: ActorState): string | null {
  const i = PLATFORM_ZERO.miscast.findIndex(
    (m) => m.actor === actor.id && (m.role === actor.role || (NERVES.has(m.role) && NERVES.has(actor.role)))
  );
  const key = `miscast-${i}-${actor.id}`;
  return i >= 0 && vocalEngine.hasBuffer(key) ? key : null;
}

class ShowConductor {
  private nextBeat = new Map<ActorId, number>();
  private turns = new Map<ActorId, number>();
  private halted = true;
  private lastElapsed = -1;
  private loops = new Set<ActorId>();
  private fired = new Set<string>();

  reset(): void {
    this.lastElapsed = -1;
    this.fired.clear();
    this.loops.clear();
    this.nextBeat.clear();
    this.turns.clear();
    vocalEngine.stopAll();
  }

  follow(snap: TransportSnapshot, actors: readonly ActorState[], cues: readonly CaptionCue[], hushAt = INTRO_DURATION): void {
    if (snap.paused || !snap.playing) {
      if (!this.halted) {
        vocalEngine.stopAll();
        this.loops.clear();
        this.nextBeat.clear();
        this.halted = true;
      }
      return;
    }
    this.halted = false;

    if (snap.elapsed + 0.2 < this.lastElapsed) {
      this.reset();
    }

    const prev = this.lastElapsed < 0 ? snap.elapsed : this.lastElapsed;
    const elapsed = snap.elapsed;
    this.lastElapsed = elapsed;

    if (snap.act === "reveal" || snap.act === "direct" || snap.act === "blackout") {
      if (this.loops.size > 0) {
        vocalEngine.stopAll();
        this.loops.clear();
      }
      if (snap.act === "direct") this.perform(elapsed, actors);
      vocalEngine.syncMix(actors, snap.activeCaption?.actor ?? null);
      return;
    }

    for (const cue of PLATFORM_ZERO.intro) {
      if (cue.action === "strike") {
        // Raghu stops. Rain and clock carry on alone until the hush.
        continue;
      }

      if (cue.action === "loop") {
        const hold = shouldHoldLoop(elapsed, cue.at, hushAt);
        if (hold && !this.loops.has(cue.actor)) {
          vocalEngine.playActor(cue.actor, vocalEngine.takeFor(cue.actor) ?? "", true, rateFor(actors, cue.actor));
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
      vocalEngine.playActor(cue.actor, vocalEngine.takeFor(cue.actor) ?? "", false, rateFor(actors, cue.actor));
    }

    for (const cue of cues) {
      if (cue.act !== "strike") continue;
      if (this.fired.has(cue.id)) continue;
      if (!crossed(prev, elapsed, cue.at)) continue;
      this.fired.add(cue.id);
      vocalEngine.playActor(cue.actor, cue.id, false, rateFor(actors, cue.actor));
    }

    // "Who hired this pigeon?" is answered by one awkward tick.
    const jab = cues.filter((c) => c.act === "strike" && c.actor === "announcer").pop();
    if (jab && !this.fired.has("awkward-tick") && crossed(prev, elapsed, jab.at + jab.duration + 0.4)) {
      this.fired.add("awkward-tick");
      vocalEngine.playActor("clock", vocalEngine.takeFor("clock") ?? "", false, 0.85);
    }

    vocalEngine.syncMix(
      actors.map((a) => ({ ...a, pan: introPan(a.id, elapsed, a.pan) })),
      snap.activeCaption?.actor ?? null
    );
  }

  /** The directed ensemble: keeps performing so solo, mute, genre and density are heard. */
  private perform(elapsed: number, actors: readonly ActorState[]): void {
    const anySolo = actors.some((a) => a.solo);
    for (const actor of actors) {
      const audible = !actor.mute && (!anySolo || actor.solo);
      const interval = (key?: string) => beatInterval(actor, vocalEngine.durationOf(key) / actor.rate);
      const take = vocalEngine.takeFor(actor.id);
      let due = this.nextBeat.get(actor.id) ?? elapsed + BEATS[actor.id].phase;
      due = Math.min(due, elapsed + (actor.solo ? interval(take) : BEATS[actor.id].phase + interval(take)));
      if (elapsed >= due && take) {
        const turn = this.turns.get(actor.id) ?? 0;
        const key = (turn % 3 === 0 && miscastKey(actor)) || take;
        if (audible) {
          vocalEngine.playActor(actor.id, key, false, actor.rate);
          this.turns.set(actor.id, turn + 1);
        }
        due = elapsed + interval(key);
      }
      this.nextBeat.set(actor.id, due);
    }
  }
}

export const showConductor = new ShowConductor();
