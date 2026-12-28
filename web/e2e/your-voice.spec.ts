import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { watchErrors } from "./mock";

// The browser's microphone hears a real recording of somebody saying छुक छुक.
const voice = fileURLToPath(new URL("../public/takes/train-2.wav", import.meta.url));
test.use({ permissions: ["microphone"], launchOptions: { args: ["--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${voice}`, ...(process.platform === "darwin" ? ["--use-angle=metal"] : [])] } });

test("a visitor's own voice becomes the train, stays on the page, and can be given back", async ({ page }) => {
  const errors = watchErrors(page), sent: string[] = [];
  page.on("request", (r) => { if (r.method() !== "GET") sent.push(r.url()); });
  await page.addInitScript(() => {
    const w = window as unknown as { mics: MediaStreamTrack[] }, ask = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    w.mics = [];
    navigator.mediaDevices.getUserMedia = async (c) => { const s = await ask(c); w.mics.push(...s.getTracks()); return s; };
  });
  const mics = () => page.evaluate(() => (window as unknown as { mics: MediaStreamTrack[] }).mics.map((t) => t.readyState));
  await page.goto("/playground#become");
  await expect(page.getByRole("button", { name: "Use my voice" })).toBeEnabled();
  // Nothing listens until it is asked to.
  expect(await mics()).toEqual([]);
  await page.getByRole("button", { name: "Use my voice" }).click();
  await expect(page.getByText(/Say it now/)).toBeVisible();
  expect(await mics()).toEqual(["live"]);
  // It closes by itself.
  await expect(page.getByRole("heading", { name: "This train is you." })).toBeVisible({ timeout: 20_000 });
  expect(await mics()).toEqual(["ended"]);
  await expect.poll(async () => Number(await page.getByRole("slider", { name: "From person to train" }).inputValue()), { timeout: 20_000 }).toBeGreaterThan(5);
  await page.getByRole("button", { name: "Give the part back" }).click();
  await expect(page.getByRole("heading", { name: /This train is a man/ })).toBeVisible();
  // Picking something else while it listens closes the microphone too.
  await page.getByRole("button", { name: "Use my voice" }).click();
  await expect(page.getByText(/Say it now/)).toBeVisible();
  await page.getByRole("button", { name: "Sea", exact: true }).click();
  await expect.poll(mics).toEqual(["ended", "ended"]);
  expect(sent).toEqual([]);
  expect(errors).toEqual([]);
});
