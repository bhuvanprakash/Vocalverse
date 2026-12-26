import { expect, test } from "@playwright/test";
import { countStarts, mockSpeech, starts, watchErrors } from "./mock";

test("journey A: dark, breakdown, reveal, direct, replay, edit in Studio", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await countStarts(page);
  await mockSpeech(page, () => 0.7);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "Enter" }).click();
  await expect(page.getByText("Act I")).toBeVisible();
  await expect.poll(() => starts(page)).toBeGreaterThan(0);

  await page.getByRole("button", { name: "Skip to the breakdown" }).click();
  await expect(page.getByText(/forgotten how to make train noises/)).toBeVisible({ timeout: 15_000 });
  await page.getByLabel("Caption language").selectOption("hi");
  await expect(page.getByText(/मेरी भी कोई ज़िंदगी है/)).toBeVisible({ timeout: 15_000 });

  // Pause freezes the scene and its sound.
  await page.getByRole("button", { name: "Pause show" }).click();
  const quiet = await starts(page);
  await page.waitForTimeout(1500);
  expect(await starts(page)).toBe(quiet);
  await page.getByRole("button", { name: "Resume show" }).click();
  await expect(page.getByText(/इस कबूतर को किसने रखा/)).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: "test-results/a-breakdown.png" });

  await page.getByRole("button", { name: "Reveal the cast" }).click();
  await expect(page.getByText("Your turn, Director.")).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: "test-results/a-revealed.png" });

  await page.getByRole("button", { name: "Mixer" }).click();
  await page.getByRole("button", { name: "Mute Raghu" }).click();
  await page.getByRole("button", { name: "Solo The Tip-Tip Department" }).click();
  await expect(page.getByRole("button", { name: "Solo The Tip-Tip Department" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Close mixer" }).click();
  await page.getByPlaceholder(/Make it horror/).fill("Make it horror but keep the train cheerful");
  await page.getByRole("button", { name: "Send direction" }).click();
  await expect(page.getByRole("button", { name: "Horror" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Edit in Studio" }).click();
  await expect(page.getByLabel("Project name")).toHaveValue("My Platform Zero", { timeout: 20_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "test-results/a-in-studio.png" });
  const before = await starts(page);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect.poll(() => starts(page)).toBeGreaterThan(before);
  expect(errors).toEqual([]);
});

test("replay closes the set again; phone layout works", async ({ page }) => {
  const errors = watchErrors(page);
  await mockSpeech(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.screenshot({ path: "test-results/a-phone-door.png" });
  await page.getByRole("button", { name: "Skip to stage" }).click();
  await page.getByRole("button", { name: "Skip the reveal" }).click();
  await expect(page.getByText("Your turn, Director.")).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: "test-results/a-phone-stage.png" });
  await page.getByRole("button", { name: "Replay" }).click();
  await expect(page.getByText("Act I")).toBeVisible();
  await expect(page.getByText("Your turn, Director.")).toBeHidden();
  expect(errors).toEqual([]);
});

test("without live voices the show still runs, and says so", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByText(/Silent rehearsal mode|no approved recording yet/)).toBeVisible();
  expect((await request.post("/api/speech", { data: { text: "Chhuk", actor: "train", language: "hi-IN" } })).status()).toBe(503);
  expect((await request.post("/api/speech", { data: { text: "", actor: "train", language: "hi-IN" } })).status()).toBe(400);
  expect((await request.post("/api/studio/direct", { data: { command: "" } })).status()).toBe(400);
  const local = await request.post("/api/direct", { data: { command: "Make it horror but keep the train cheerful", revision: 1 } });
  expect((await local.json()).changes.find((c: { id: string }) => c.id === "train").role).toBe("cheerful");
});
