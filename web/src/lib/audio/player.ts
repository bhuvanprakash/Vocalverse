import { projectEnd, type Project } from "@/lib/project/schema";
import { buildGraph, type Buffers, type Graph } from "./graph";
import { vocalEngine } from "./engine";

/** Parts of a project that need rescheduling; mix and position changes do not. */
const shape = (p: Project) => JSON.stringify([p.clips, p.performers.map((a) => [a.id, a.rate, a.density, a.effect, a.mute, a.solo])]);

/** Studio transport. The audio clock is the only clock: position is always derived from it. */
class ProjectPlayer {
  private graph: Graph | null = null;
  private project: Project | null = null;
  private buffers: Buffers = new Map();
  private at = 0;
  private startedAt = 0;
  private built = "";
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly bins = new Uint8Array(128);
  onStateChange: (() => void) | null = null;

  get playing(): boolean {
    return this.graph !== null;
  }

  get position(): number {
    if (!this.graph) return this.at;
    return this.at + Math.max(0, vocalEngine.now - this.startedAt);
  }

  async play(p: Project, buffers: Buffers): Promise<boolean> {
    if (!(await vocalEngine.unlock())) return false;
    this.project = p;
    this.buffers = buffers;
    const end = p.loop?.end ?? projectEnd(p);
    if (this.at >= end - 0.02 || (p.loop && this.at < p.loop.start)) this.at = p.loop?.start ?? 0;
    this.start(this.at);
    this.onStateChange?.();
    return true;
  }

  private start(from: number): void {
    const p = this.project;
    const out = vocalEngine.output;
    if (!p || !out) return;
    this.graph?.stop();
    this.at = from;
    this.startedAt = vocalEngine.now + 0.06;
    this.built = shape(p);
    this.graph = buildGraph(out.context, p, this.buffers, { from, to: p.loop?.end, at: this.startedAt, destination: out, analyse: true });
    this.timer ??= setInterval(() => this.watch(), 40);
  }

  private watch(): void {
    const p = this.project;
    if (!this.graph || !p) return;
    if (this.position < (p.loop?.end ?? projectEnd(p))) return;
    if (p.loop) this.start(p.loop.start);
    else {
      this.pause();
      this.at = 0;
      this.onStateChange?.();
    }
  }

  pause(): void {
    if (!this.graph) return;
    const at = this.position;
    this.graph.stop();
    this.graph = null;
    this.at = at;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.onStateChange?.();
  }

  seek(t: number): void {
    const to = Math.max(0, t);
    if (this.graph) this.start(to);
    else this.at = to;
  }

  /** Call after every project edit. */
  sync(p: Project): void {
    this.project = p;
    if (!this.graph) return;
    if (shape(p) !== this.built) this.start(this.position);
    else this.graph.update(p);
  }

  /** Post-mute energy per performer, for mouths and meters. */
  sampleLevels(into: Record<string, number>): void {
    for (const id of Object.keys(into)) into[id] *= 0.8;
    this.graph?.analysers.forEach((node, id) => {
      node.getByteTimeDomainData(this.bins);
      let sum = 0;
      for (const b of this.bins) sum += ((b - 128) / 128) ** 2;
      into[id] = Math.min(1, Math.sqrt(sum / this.bins.length) * 5);
    });
  }
}

export const player = new ProjectPlayer();
