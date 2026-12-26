import { bake, skyPixels, wear, type SurfaceName } from "./paint";

export type Job = { key: string } & ({ kind: "surface"; name: SurfaceName } | { kind: "sky" } | { kind: "wear"; w: number; h: number; amount: number });

const post = self as unknown as { postMessage: (m: unknown, move: Transferable[]) => void };
self.onmessage = (e: MessageEvent<Job>) => {
  const job = e.data;
  if (job.kind === "surface") {
    const result = bake(job.name);
    post.postMessage({ key: job.key, result }, [result.map.buffer, result.normal.buffer, result.rough.buffer]);
  } else {
    const result = job.kind === "sky" ? skyPixels() : wear(job.w, job.h, job.amount);
    post.postMessage({ key: job.key, result }, [result.buffer]);
  }
};
