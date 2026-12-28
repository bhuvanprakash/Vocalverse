import { showConductor } from "@/lib/audio/conductor";
import { REVEAL_SECONDS } from "@/lib/stage/staging";
import { transport, useShowStore } from "@/lib/store/show";
import type { ActorId } from "@/lib/types";

/** One place that moves transport, UI state and sound together, for every surface. */
function sync(snap = transport.snapshot()): void {
  useShowStore.getState().syncTransport(snap);
  showConductor.follow(snap, useShowStore.getState().actors, transport.getCues());
}

export const controls = {
  /** Somebody turning back into their object, and how far they have got: 0 is the person, 1 is the thing. */
  becoming: null as { who: ActorId; amount: () => number; /** The weather, when it is somebody too. */ sky?: () => { rain: number; thunder: number } } | null,
  tick: (dt: number) => sync(transport.tick(dt)),
  enter: () => {
    showConductor.reset();
    transport.enter();
    sync();
  },
  openStage: () => {
    showConductor.reset();
    transport.enter();
    transport.resume();
    transport.reveal();
    sync();
  },
  reveal: () => {
    transport.reveal();
    sync();
  },
  /** Seconds since the reveal began; the 3D set follows this, so pause and replay just work. */
  revealSeconds: () => {
    const s = transport.snapshot();
    return s.revealed ? Math.max(0, s.elapsed - transport.totalDuration) : 0;
  },
  /** What the camera should look at before the reveal: the thing that is speaking, the doorway view, or everything. */
  focus: (): ActorId | "door" | null => (transport.snapshot().act === "blackout" ? "door" : transport.speaker()),
  finishReveal: () => sync(transport.tick(Math.max(0, REVEAL_SECONDS - controls.revealSeconds()))),
  skipToStrike: () => {
    transport.skipToStrike();
    sync();
  },
  togglePause: () => {
    const { paused, playing } = transport.snapshot();
    if (paused || !playing) transport.resume();
    else transport.pause();
    sync();
  },
  replay: () => {
    showConductor.reset();
    transport.replay();
    sync();
  },
  leave: () => showConductor.reset(),
};
