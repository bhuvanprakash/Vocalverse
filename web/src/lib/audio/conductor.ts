import type { ActorId, ActorState, CaptionCue, TransportSnapshot } from "@/lib/types";
import { vocalEngine } from "@/lib/audio/engine";
import { BEATS, beatInterval } from "@/lib/audio/beats";
import { PLATFORM_ZERO, SHOW_TAKES } from "@/lib/store/show";

/** Fire a one-shot only if this tick actually crossed `at`, not if we skipped a big gap. */
export function crossed(prev: number, elapsed: number, at: number, slop = 0.55): boolean {
  return prev < at && elapsed >= at && elapsed - at <= slop;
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

/** Everything this performer has that a person approved, shortest first. Without any, or with a private import, just the take they were given. */
function linesOf(id: ActorId): string[] {
  const take = vocalEngine.takeFor(id);
  if (!take) return [];
  const kept = SHOW_TAKES.filter((t) => t.actor === id && t.kind !== "miscast" && vocalEngine.hasBuffer(t.id)).map((t) => t.id);
  return kept.includes(take) ? kept.sort((a, b) => vocalEngine.durationOf(a) - vocalEngine.durationOf(b)) : [take];
}

class ShowConductor {
  private nextBeat = new Map<ActorId, number>();
  private turns = new Map<ActorId, number>();
  private halted = true;
  private lastElapsed = -1;
  /** When the last voice of the directed ensemble has finished. */
  private quietAt = 0;
  private fired = new Set<string>();

  reset(): void {
    this.lastElapsed = -1;
    this.fired.clear();
    this.quietAt = 0;
    this.nextBeat.clear();
    this.turns.clear();
    vocalEngine.stopAll();
  }

  follow(snap: TransportSnapshot, actors: readonly ActorState[], cues: readonly CaptionCue[]): void {
    if (snap.paused || !snap.playing) {
      if (!this.halted) {
        vocalEngine.stopAll();
        this.quietAt = 0;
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
      if (this.fired.size > 0) {
        vocalEngine.stopAll();
        this.fired.clear();
      }
      if (snap.act === "direct") this.perform(elapsed, actors);
      vocalEngine.syncMix(actors, snap.activeCaption?.actor ?? null);
      return;
    }

    for (const cue of cues) {
      if (this.fired.has(cue.id) || !crossed(prev, elapsed, cue.at)) continue;
      this.fired.add(cue.id);
      vocalEngine.playActor(cue.actor, cue.act === "intro" ? vocalEngine.takeFor(cue.actor) ?? "" : cue.id, false, rateFor(actors, cue.actor));
    }
    vocalEngine.syncMix(actors, snap.activeCaption?.actor ?? null);
  }

  /** Everybody stops while a guest speaks, then carries on. */
  interrupt(seconds: number): void {
    vocalEngine.stopAll();
    this.quietAt = this.lastElapsed + seconds + 0.4;
  }

  /**
   * The directed ensemble. Everybody has their own rhythm, so density, solo, mute and genre are heard, but they take turns:
   * whoever has waited longest speaks next, and nobody talks over anybody.
   */
  private perform(elapsed: number, actors: readonly ActorState[]): void {
    const anySolo = actors.some((a) => a.solo);
    let next: { actor: ActorState; key: string; due: number } | null = null;
    for (const actor of actors) {
      const lines = linesOf(actor.id);
      if (!lines.length) continue;
      const turn = this.turns.get(actor.id) ?? 0;
      const key = (turn % 3 === 0 && miscastKey(actor)) || lines[turn % lines.length];
      const wait = beatInterval(actor, vocalEngine.durationOf(key) / actor.rate);
      let due = this.nextBeat.get(actor.id) ?? elapsed + BEATS[actor.id].phase;
      if (actor.solo) due = Math.min(due, elapsed + wait);
      if (elapsed >= due && (actor.mute || (anySolo && !actor.solo))) due = elapsed + wait;
      this.nextBeat.set(actor.id, due);
      if (elapsed >= due && (!next || due < next.due)) next = { actor, key, due };
    }
    if (!next || elapsed < this.quietAt) return;
    const { actor, key } = next, spoken = vocalEngine.durationOf(key) / actor.rate;
    vocalEngine.playActor(actor.id, key, false, actor.rate);
    this.turns.set(actor.id, (this.turns.get(actor.id) ?? 0) + 1);
    this.nextBeat.set(actor.id, elapsed + beatInterval(actor, spoken));
    this.quietAt = elapsed + spoken + 0.25;
  }
}

export const showConductor = new ShowConductor();
