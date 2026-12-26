import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { mockSpeech, watchErrors } from "./mock";

test("journey C: miscast, perform, send to Studio, saved", async ({ page }) => {
  const errors = watchErrors(page);
  const asked = await mockSpeech(page);
  await page.route("**/api/studio/line", (r) => r.fulfill({ json: { text: "मैं प्रेशर कुकर हूँ, और यह मेरी आखिरी सीटी है!", emotion: "dramatic" } }));
  await page.goto("/playground");
  await page.getByRole("button", { name: "Write the line" }).click();
  await expect(page.getByLabel(/The line/)).toHaveValue(/आखिरी सीटी/);
  await page.getByRole("button", { name: "Perform it" }).click();
  await expect(page.getByText(/Take 1/)).toBeVisible();
  expect(asked).toHaveLength(1);
  await page.screenshot({ path: "test-results/c-miscast.png" });
  await page.getByLabel("Send to Studio").selectOption("new");
  await expect(page.getByLabel("Project name")).toHaveValue("pressure cooker, miscast", { timeout: 15_000 });
  await expect(page.getByLabel("Timeline").getByText(/आखिरी सीटी/)).toBeVisible();

  await page.goto("/playground");
  await page.getByRole("tab", { name: "Mouth Machine" }).click();
  await page.getByRole("button", { name: /^Perform 10 sounds/ }).click();
  await expect(page.getByRole("button", { name: "Again" })).toHaveCount(10, { timeout: 15_000 });
  await page.getByRole("button", { name: "Play all" }).click();
  await expect(page.getByRole("button", { name: "Stop", exact: true })).toBeVisible();
  // The meter shows real signal.
  await expect.poll(() => page.evaluate(() => Math.max(...[...document.querySelectorAll<HTMLElement>("span.origin-left")].map((e) => Number(e.style.transform.slice(7, -1)))))).toBeGreaterThan(0.02);
  await page.getByRole("button", { name: "Save mix" }).click();
  await page.screenshot({ path: "test-results/c-machine.png" });
  await page.reload();
  await page.getByRole("tab", { name: "Mouth Machine" }).click();
  await expect(page.getByRole("button", { name: "Again" })).toHaveCount(10);
  expect(errors).toEqual([]);
});

test("journey D: experiment, rate, blind challenge, matrix, report", async ({ page }) => {
  const errors = watchErrors(page);
  const asked = await mockSpeech(page);
  await page.goto("/lab");
  await expect(page.getByText("No runs yet.")).toBeVisible();
  await page.getByRole("slider", { name: /Trials/ }).fill("2");
  await expect(page.getByRole("button", { name: "Run 2 requests" })).toBeDisabled();
  await page.getByLabel(/Yes, spend 2/).check();
  await page.getByRole("button", { name: "Run 2 requests" }).click();
  await expect(page.getByRole("heading", { name: "Runs (2)" })).toBeVisible({ timeout: 15_000 });
  expect(asked).toHaveLength(2);
  await page.getByRole("button", { name: "4 out of 5" }).first().click();
  await page.getByLabel("What went wrong").first().selectOption("missing syllables");
  await expect(page.getByRole("button", { name: "4 out of 5" }).first()).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Compare" }).first().click();
  await page.getByRole("button", { name: "Compare" }).last().click();
  await expect(page.getByRole("heading", { name: "Side by side" })).toBeVisible();
  await page.screenshot({ path: "test-results/d-experiments.png", fullPage: true });

  await page.getByRole("tab", { name: "Blind challenge" }).click();
  await page.getByRole("button", { name: /^Start/ }).click();
  for (let i = 0; i < 3; i += 1) {
    await page.getByRole("button", { name: "Listen" }).click();
    await page.locator("button.rounded-lg.border-2").first().click();
    await expect(page.getByText(/They were asked to say/)).toBeVisible();
    await page.getByRole("button", { name: "Next sound" }).click();
  }
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByText(/Too few to draw a conclusion/)).toBeVisible();
  await page.screenshot({ path: "test-results/d-challenge.png", fullPage: true });

  await page.getByRole("tab", { name: "Beta report" }).click();
  await expect(page.getByText("Answers: 3.")).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export Markdown" }).click()]);
  const md = await readFile((await file.path())!, "utf8");
  expect(md).toContain("**missing syllables** (onomatopoeia");
  expect(md).toContain("321 ms");
  expect(md).toContain("4.0 (n=1)");
  await page.screenshot({ path: "test-results/d-report.png" });
  expect(errors).toEqual([]);
});

test("every page fits a phone and works from the keyboard", async ({ page }) => {
  const errors = watchErrors(page);
  await mockSpeech(page);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/studio", "/playground", "/lab", "/projects"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(390);
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("A");
    await page.screenshot({ path: `test-results/phone${path.replace("/", "-")}.png` });
  }
  await page.goto("/research");
  await expect(page).toHaveURL(/\/lab$/);
  await page.goto("/experience/platform-zero");
  await expect(page.getByRole("button", { name: "Enter" })).toBeVisible();
  expect(errors).toEqual([]);
});
