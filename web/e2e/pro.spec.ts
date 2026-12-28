import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { mockSpeech, watchErrors } from "./mock";

test("sound finishing, fades by hand, keyboard editing and a file at the right loudness", async ({ page }) => {
  const errors = watchErrors(page), asked = await mockSpeech(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/projects");
  await page.getByRole("button", { name: /The Night Shift/ }).click();
  await page.getByLabel("Project name").waitFor();
  const clips = page.locator('[aria-label="Timeline"] [role=button][aria-pressed]');
  const left = (t: string) => clips.filter({ hasText: t }).first().evaluate((e) => parseFloat((e as HTMLElement).style.left));

  await page.getByRole("combobox", { name: "Finish" }).selectOption("clear");
  await page.getByPlaceholder(/Direct the scene/).fill("make it sound like a cave");
  await page.getByRole("button", { name: "Direct", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Heard in" })).toHaveValue("cave");

  // A fade is pulled out of the corner of a clip.
  await page.getByRole("button", { name: "Polish" }).click();
  await expect(page.getByText(/^Polished: .*graded the picture, planned the camera/)).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Heard in" })).toHaveValue("cave");
  await page.getByRole("button", { name: "Polish" }).click();
  await expect(page.getByText(/Already polished/)).toBeVisible();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByRole("button", { name: "Natural", exact: true })).toHaveAttribute("aria-pressed", "true");

  const line = clips.filter({ hasText: "मैं एक आवाज़" }).first();
  await line.click();
  const grip = (await line.locator('[data-fade="fadeIn"]').boundingBox())!;
  await page.mouse.move(grip.x + 6, grip.y + 6);
  await page.mouse.down();
  await page.mouse.move(grip.x + 46, grip.y + 6, { steps: 4 });
  await page.mouse.up();
  const after = (await line.locator('[data-fade="fadeIn"]').boundingBox())!;
  expect(after.x - grip.x).toBeGreaterThan(20);

  // Deleting with Shift pulls the rest of the scene back.
  const was = await left("तो आज रात"), n = await clips.count();
  await page.keyboard.press("Shift+Delete");
  await expect(clips).toHaveCount(n - 1);
  expect(await left("तो आज रात")).toBeLessThan(was - 50);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(clips).toHaveCount(n);

  // The keys walk from edit to edit and mark a loop.
  await page.keyboard.press("Escape");
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("i");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("o");
  await page.getByRole("button", { name: "Export" }).click();
  await expect(page.getByLabel("What to export").locator("option", { hasText: "Loop region" })).toHaveCount(1);

  await page.getByLabel("Loudness").selectOption("podcast");
  const [wav] = await Promise.all([page.waitForEvent("download"), page.getByRole("dialog", { name: "Export" }).getByRole("button", { name: "Export", exact: true }).click()]);
  expect((await readFile((await wav.path())!)).subarray(0, 4).toString()).toBe("RIFF");
  await expect(page.getByText(/loudness -1[56]\.\d LUFS/)).toBeVisible();
  expect(asked).toHaveLength(0);
  expect(errors).toEqual([]);
});
