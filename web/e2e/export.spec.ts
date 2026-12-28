import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { watchErrors } from "./mock";

const box = (page: Page) => page.getByRole("dialog", { name: "Export" });
async function save(page: Page, what: string, file?: string) {
  await box(page).getByLabel("What to export").selectOption(what);
  if (file) await box(page).locator("select", { has: page.locator("option[value=aac]") }).selectOption(file);
  const [d] = await Promise.all([page.waitForEvent("download"), box(page).getByRole("button", { name: "Export", exact: true }).click()]);
  await expect(box(page).getByRole("status")).toContainText("Downloaded");
  return { name: d.suggestedFilename(), data: await readFile((await d.path())!) };
}
/** Left channel of a 16-bit stereo WAV. */
const left = (b: Buffer) => Float32Array.from({ length: (b.length - 44) >> 2 }, (_, i) => b.readInt16LE(44 + i * 4) / 32768);
const rms = (d: Float32Array) => Math.sqrt(d.reduce((n, x) => n + x * x, 0) / d.length);
function unzip(b: Buffer) {
  const files: { name: string; data: Buffer }[] = [];
  for (let at = 0; b.readUInt32LE(at) === 0x04034b50;) {
    const size = b.readUInt32LE(at + 18), n = b.readUInt16LE(at + 26), from = at + 30 + n;
    files.push({ name: b.toString("utf8", at + 30, from), data: b.subarray(from, from + size) });
    at = from + size;
  }
  return files;
}
/** No jump where the end meets the beginning: no bigger than the steps the sound takes anyway. */
function joins(d: Float32Array) {
  let step = 0;
  for (let i = 1; i < d.length; i += 1) step = Math.max(step, Math.abs(d[i] - d[i - 1]));
  expect(Math.abs(d[0] - d[d.length - 1])).toBeLessThan(step * 0.6);
}

test("Voice to sound exports a scene, a small file, a loop and separate people", async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await page.goto("/playground#become");
  await page.getByRole("button", { name: "Export" }).click();
  const whole = await save(page, "mix");
  expect(whole.name).toBe("a-voice-becomes-train.wav");
  expect(rms(left(whole.data))).toBeGreaterThan(0.02);
  const small = await save(page, "mix", "aac");
  expect(small.name).toBe("a-voice-becomes-train.aac");
  expect(small.data.length).toBeLessThan(whole.data.length / 4);
  const seconds = await page.evaluate(async (b64) => (await new OfflineAudioContext(2, 1, 44100).decodeAudioData(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer)).duration, small.data.toString("base64"));
  expect(Math.abs(seconds - left(whole.data).length / 44100)).toBeLessThan(0.2);
  const loop = left((await save(page, "loop")).data);
  // Whole groups of four beats, at the speed on the slider.
  const beats = (loop.length / 44100) * 2.4;
  expect(Math.abs(beats / 4 - Math.round(beats / 4))).toBeLessThan(0.01);
  joins(loop);
  expect(unzip((await save(page, "both-sides")).data).map((f) => f.name)).toEqual(["01-person.wav", "02-train.wav"]);
  await box(page).getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Storm", exact: true }).click();
  await page.getByRole("button", { name: "Export" }).click();
  const people = unzip((await save(page, "people")).data);
  expect(people.map((f) => f.name)).toEqual(["01-train.wav", "02-rain.wav", "03-thunder.wav"]);
  for (const f of people) expect(rms(left(f.data))).toBeGreaterThan(0.005);
  expect(errors).toEqual([]);
});

test("the Mouth Machine and the Beat Machine export mixes, loops and separate voices", async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await page.goto("/playground#machine");
  await expect(page.getByRole("group", { name: "The platform" }).getByRole("button", { name: /not performed yet/ })).toHaveCount(3, { timeout: 20_000 });
  await page.getByRole("button", { name: "Storm coming" }).click();
  await page.getByRole("button", { name: "Export" }).click();
  expect(left((await save(page, "minute")).data).length / 44100).toBeCloseTo(60, 1);
  const loop = left((await save(page, "loop")).data);
  expect(loop.length / 44100).toBeCloseTo(20, 1);
  joins(loop);
  // Bell is in this mix but has no recording yet, and the muted ones stay out.
  expect(unzip((await save(page, "mouths")).data)).toHaveLength(3);
  await box(page).getByRole("button", { name: "Close" }).click();
  await page.getByRole("tab", { name: "Beat Machine" }).click();
  await page.getByRole("button", { name: "Export" }).click();
  const bars = left((await save(page, "loop")).data);
  const tempo = Number(await page.getByRole("slider", { name: "Tempo", includeHidden: true }).inputValue());
  expect(bars.length / 44100).toBeCloseTo((60 / tempo) * 16, 2);
  expect(unzip((await save(page, "voices")).data).length).toBeGreaterThan(2);
  expect(errors).toEqual([]);
});

test("a voice turning into a heartbeat is recorded as a video that plays", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.goto("/playground#become");
  await page.getByRole("button", { name: "Heartbeat", exact: true }).click();
  await page.getByRole("button", { name: "Export" }).click();
  await box(page).getByRole("button", { name: "Record the video" }).click();
  await page.waitForTimeout(1500);
  await box(page).getByRole("button", { name: "Cancel" }).click();
  await expect(box(page).getByText("Export cancelled.")).toBeVisible();
  await box(page).getByRole("button", { name: "Record the video" }).click();
  await expect(box(page).getByText(/1080 × 1080.*it plays and has sound/)).toBeVisible({ timeout: 60_000 });
  const [d] = await Promise.all([page.waitForEvent("download"), box(page).getByRole("link", { name: /^Download/ }).click()]);
  expect(d.suggestedFilename()).toMatch(/^a-voice-becomes-heart-square\.(mp4|webm)$/);
  await d.saveAs(`test-results/export/${d.suggestedFilename()}`);
  await page.screenshot({ path: "test-results/export/dialog.png" });
  expect(errors).toEqual([]);
});
