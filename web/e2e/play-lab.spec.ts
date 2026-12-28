import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { countStarts, mockSpeech, starts, watchErrors } from "./mock";

test("journey C: miscast, perform, send to Studio, saved", async ({ page }) => {
  const errors = watchErrors(page);
  const asked = await mockSpeech(page);
  await page.route("**/api/studio/line", (r) => r.fulfill({ json: { text: "मैं प्रेशर कुकर हूँ, और यह मेरी आखिरी सीटी है!", emotion: "dramatic" } }));
  await page.goto("/playground#miscast");
  // A ready-made line is there before anything is asked of a model.
  await expect(page.getByLabel(/The line/)).toHaveValue(/दाल गलती है/);
  await page.getByRole("button", { name: "Write a new line" }).click();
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
  await page.getByRole("button", { name: /^Perform 7 sounds/ }).click();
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
  await expect(page.getByRole("heading", { name: /acts far better than it imitates/ })).toBeVisible();
  await page.getByRole("button", { name: "Run your own test" }).click();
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

test("the beat machine plays, downloads and opens in the Studio without a single request", async ({ page }) => {
  const errors = watchErrors(page);
  const asked = await mockSpeech(page);
  await countStarts(page);
  await page.goto("/playground");
  await page.getByRole("button", { name: "Night train" }).click();
  await expect(page.getByRole("button", { name: "बस, step 5" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect.poll(() => starts(page)).toBeGreaterThan(12);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  const [wav] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download 4 bars" }).click()]);
  expect((await readFile((await wav.path())!)).length).toBeGreaterThan(1_000_000);
  expect(asked).toHaveLength(0);

  // Any word can be swapped for a new one, for one request.
  await page.getByRole("group", { name: /Sorry/ }).getByRole("button", { name: /Boom, thunder/ }).click();
  await page.getByLabel("New word for Boom").fill("धड़ाम!");
  await page.getByRole("button", { name: "Say it" }).click();
  await expect(page.getByRole("group", { name: /धड़ाम/ })).toBeVisible();
  expect(asked).toHaveLength(1);
  await page.reload();
  await expect(page.getByRole("group", { name: /धड़ाम/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "बस, step 5" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Send to Studio" }).click();
  await expect(page.getByLabel("Project name")).toHaveValue("My beat", { timeout: 15_000 });
  await expect(page.locator('[aria-label="Timeline"] [role=button][aria-pressed]').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("a world can be started, heard, found and watched from Projects", async ({ page }) => {
  const errors = watchErrors(page);
  const asked = await mockSpeech(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/projects");
  await page.getByRole("button", { name: /The Night Shift/ }).click();
  await page.getByLabel("Project name").waitFor();

  // The timeline can be given more room, and shows the whole scene at once.
  const line = page.getByRole("separator", { name: "Timeline height" }), box = (await line.boundingBox())!;
  const tall = () => page.getByLabel("Timeline", { exact: true }).evaluate((e) => e.clientHeight);
  const was = await tall();
  await page.mouse.move(700, box.y + 6);
  await page.mouse.down();
  await page.mouse.move(700, box.y - 94, { steps: 4 });
  await page.mouse.up();
  expect(await tall()).toBeGreaterThan(was + 80);
  await page.getByRole("button", { name: "Fit" }).click();
  const last = (await page.locator('[aria-label="Timeline"] [role=button][aria-pressed]').first().boundingBox())!;
  expect(last.x + last.width).toBeLessThanOrEqual(1440);

  await page.keyboard.press("?");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.goto("/projects");
  await page.getByRole("button", { name: /^Play Platform Zero/ }).click();
  await expect(page.getByRole("button", { name: /^Pause Platform Zero/ })).toBeVisible();
  await page.getByRole("link", { name: "Watch" }).click();
  const show = page.getByRole("region", { name: "Watching" });
  await expect(show.getByRole("heading", { name: /Night Shift/ })).toBeVisible({ timeout: 15_000 });
  await show.getByRole("button", { name: "Play the show" }).click();
  await expect(show.getByRole("button", { name: "Pause the show" })).toBeVisible();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: "test-results/watch.png" });
  await page.keyboard.press("Escape");
  await expect(show).toBeHidden();
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  expect(asked).toHaveLength(0);
  expect(errors).toEqual([]);
});
