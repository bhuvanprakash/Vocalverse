import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { mockSpeech, watchErrors } from "./mock";

test("camera shots, film looks, several clips at once, the clip menu, the scene check and a poster", async ({ page }) => {
  const errors = watchErrors(page), asked = await mockSpeech(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/projects");
  await page.getByRole("button", { name: /The Night Shift/ }).click();
  await page.getByLabel("Project name").waitFor();
  const clips = page.locator('[aria-label="Timeline"] [role=button][aria-pressed]');
  const places = () => clips.evaluateAll((l) => l.map((e) => (e as HTMLElement).style.left));

  // Every line gets a shot in one press, and any of them can be changed.
  await page.getByRole("button", { name: "Plan camera" }).click();
  await expect(page.getByRole("button", { name: /^Camera for .*: Whole stage/ }).first()).toBeVisible();
  await page.getByRole("button", { name: /^Camera for Meera at 1\.\d seconds/ }).click();
  await page.getByRole("menuitemradio", { name: "From below" }).click();
  await expect(page.getByRole("button", { name: /^Camera for Meera at 1\.\d seconds: From below/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "From below", exact: true })).toHaveAttribute("aria-pressed", "true");

  // Two clips move together.
  const [one, two] = [clips.filter({ hasText: "तो आज रात" }), clips.filter({ hasText: "गरम चाय" })];
  const was = await places();
  await one.click();
  await two.click({ modifiers: ["Shift"] });
  await expect(page.getByRole("heading", { name: "2 clips" })).toBeVisible();
  const b = (await two.boundingBox())!;
  await page.mouse.move(b.x + 30, b.y + 20);
  await page.mouse.down();
  await page.mouse.move(b.x + 130, b.y + 20, { steps: 5 });
  await page.mouse.up();
  const now = await places();
  expect(now.filter((l, i) => l !== was[i])).toHaveLength(2);
  const n = await clips.count();
  await page.keyboard.press("Delete");
  await expect(clips).toHaveCount(n - 2);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(clips).toHaveCount(n);
  await page.keyboard.press("ControlOrMeta+z");
  expect(await places()).toEqual(was);

  // The menu works from the mouse and from the keyboard.
  await one.click({ button: "right" });
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await one.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Duplicate" }).click();
  await expect(clips).toHaveCount(n + 1);
  await page.keyboard.press("ControlOrMeta+z");

  // A look is chosen by picture or by asking for it.
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Golden hour" }).click();
  await expect(page.getByLabel("Strength of the look")).toBeVisible();
  await page.getByPlaceholder(/Direct the scene/).fill("make it black and white");
  await page.getByRole("button", { name: "Direct", exact: true }).click();
  await expect(page.getByRole("button", { name: "Black and white" })).toHaveAttribute("aria-pressed", "true");

  // The check says what is wrong and mends it.
  await page.getByRole("button", { name: "Solo Pintu" }).click();
  await page.getByRole("button", { name: /^Check/ }).click();
  const check = page.getByRole("dialog", { name: "Scene check" });
  await expect(check.getByText(/2 lines have no voice yet/)).toBeVisible();
  await check.getByRole("button", { name: "Turn solo off" }).click();
  await expect(check.getByText(/solo is on/)).toBeHidden();
  await check.getByRole("button", { name: "Close" }).click();

  const [png] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save picture" }).click()]);
  const bytes = await readFile((await png.path())!);
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1920, 1080]);
  expect(bytes.length).toBeGreaterThan(100_000);

  await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /^Camera for Meera at 1\.\d seconds: From below/ })).toBeVisible();
  expect(asked).toHaveLength(0);
  expect(errors).toEqual([]);
});
