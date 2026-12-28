import { setClean, useCurtain, useShot } from "./curtain";
import { db, glimpseKey } from "@/lib/project/db";
import { stageCanvas } from "./tap";

/** A 1920 × 1080 picture of the stage as it is now, with the scene's name on it. */
export async function poster(title: string): Promise<Blob> {
  const stage = stageCanvas();
  if (!stage) throw new Error("The 3D stage is not running, so there is no picture to save.");
  const { addAfterEffect } = await import("@react-three/fiber");
  const c = document.createElement("canvas");
  [c.width, c.height] = [1920, 1080];
  const g = c.getContext("2d")!;
  const before = useShot.getState().clean;
  setClean(true);
  let drawn = 0;
  await new Promise<void>((done, fail) => {
    const late = setTimeout(() => { off(); fail(new Error("The stage did not draw. Keep this tab in front and try again.")); }, 5000);
    // Straight after the stage has rendered, while its pixels are still there to copy.
    const off = addAfterEffect(() => {
      if (drawn++ < 2) return;
      const k = Math.max(c.width / stage.width, c.height / stage.height), w = c.width / k, h = c.height / k;
      g.imageSmoothingQuality = "high";
      g.drawImage(stage, (stage.width - w) / 2, (stage.height - h) / 2, w, h, 0, 0, c.width, c.height);
      clearTimeout(late);
      off();
      done();
    });
  }).finally(() => setClean(before));
  const shade = g.createLinearGradient(0, 700, 0, 1080);
  shade.addColorStop(0, "#0E102000");
  shade.addColorStop(1, "#0E1020e6");
  g.fillStyle = shade;
  g.fillRect(0, 700, 1920, 380);
  const font = getComputedStyle(document.querySelector(".font-display") ?? document.body).fontFamily;
  g.fillStyle = "#FFF1D6";
  let size = 104;
  do g.font = `800 ${size}px ${font}`; while (g.measureText(title).width > 1760 && (size -= 4) > 30);
  g.fillText(title, 80, 990);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The picture could not be saved."))), "image/png"));
}

/** Keeps a small picture of the stage once it has settled. Returns how to call it off. */
export function keepGlimpse(projectId: string): () => void {
  let timer: ReturnType<typeof setTimeout>, off = () => {}, gone = false;
  const take = async () => {
    const stage = stageCanvas();
    // Still being built, or the people are out: the card shows the things, like the curtain does.
    if (!stage?.dataset.quality || useCurtain.getState().open) { timer = setTimeout(take, 1000); return; }
    const { addAfterEffect } = await import("@react-three/fiber");
    if (gone) return;
    off = addAfterEffect(() => {
      off();
      const c = document.createElement("canvas"), k = Math.max(960 / stage.width, 600 / stage.height);
      [c.width, c.height] = [960, 600];
      c.getContext("2d")!.drawImage(stage, (960 - stage.width * k) / 2, (600 - stage.height * k) / 2, stage.width * k, stage.height * k);
      // A full disk costs the picture, never the project.
      c.toBlob((b) => { if (b) void db.put("audio", b, glimpseKey(projectId)).catch(() => {}); }, "image/jpeg", 0.82);
    });
  };
  timer = setTimeout(take, 2500);
  return () => { gone = true; clearTimeout(timer); off(); };
}
