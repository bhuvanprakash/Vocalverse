import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { countStarts, mockSpeech, openScene, starts, watchErrors } from "./mock";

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
  const machine = page.getByRole("group", { name: "The platform" });
  // Seven can be heard before anything is spent; the other three wait to be performed.
  await expect(machine.getByRole("button", { name: /not performed yet/ })).toHaveCount(3, { timeout: 20_000 });
  await page.getByRole("button", { name: /^Perform the 3 silent mouths/ }).click();
  await expect(machine.getByRole("button", { name: /not performed yet/ })).toHaveCount(0, { timeout: 15_000 });
  await page.getByRole("button", { name: "Play all" }).click();
  await expect(page.getByRole("button", { name: "Stop", exact: true })).toBeVisible();
  // The rings show real signal.
  await expect.poll(() => page.evaluate(() => Math.max(...[...document.querySelectorAll<HTMLElement>("[data-level]")].map((e) => Number(e.dataset.level))))).toBeGreaterThan(0.02);
  await page.getByRole("button", { name: "Storm coming" }).click();
  await expect(machine.getByRole("button", { name: /muted/ })).toHaveCount(6);
  const mouth = machine.getByRole("button", { name: /^Raghu/ }), from = (await mouth.boundingBox())!;
  await page.mouse.move(from.x + 30, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + 180, from.y + 120, { steps: 6 });
  await page.mouse.up();
  expect((await mouth.boundingBox())!.x).toBeGreaterThan(from.x + 100);
  await expect(mouth).not.toHaveAccessibleName(/muted/);
  const said = await mouth.getAttribute("aria-label");
  await page.getByRole("button", { name: "Save mix" }).click();
  await page.screenshot({ path: "test-results/c-machine.png" });
  await page.reload();
  await page.getByRole("tab", { name: "Mouth Machine" }).click();
  await expect(mouth).toHaveAttribute("aria-label", said!);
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
  await expect(page.locator("[data-step][data-now]"), "one column is lit").toHaveCount(8);
  await expect(page.locator("[data-backdrop]")).toHaveAttribute("data-backdrop", "station");
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(page.locator("[data-step][data-now]")).toHaveCount(0);

  // Pulling along a row fills it, and pressing one pad still changes only that one.
  const pad = (n: number) => page.getByRole("button", { name: `Sorry, step ${n}`, exact: true });
  await pad(9).hover();
  await page.mouse.down();
  await pad(12).hover();
  await pad(13).hover();
  await page.mouse.up();
  for (const n of [9, 12, 13]) await expect(pad(n)).toHaveAttribute("aria-pressed", "true");
  await pad(12).click();
  await expect(pad(12)).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("[data-backdrop]"), "a beat of your own is a concert").toHaveAttribute("data-backdrop", "concert");
  await page.getByRole("button", { name: "Export" }).click();
  const exporting = page.getByRole("dialog", { name: "Export" });
  const [wav] = await Promise.all([page.waitForEvent("download"), exporting.getByRole("button", { name: "Export", exact: true }).click()]);
  await exporting.getByRole("button", { name: "Close" }).click();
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
  await page.waitForTimeout(3500);
  await page.getByRole("button", { name: "Fit" }).click();
  const last = (await page.locator('[aria-label="Timeline"] [role=button][aria-pressed]').first().boundingBox())!;
  expect(last.x + last.width).toBeLessThanOrEqual(1440);

  await page.keyboard.press("?");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.goto("/projects");
  await expect(page.locator("[data-glimpse]"), "the card shows the stage as it was left").toHaveCount(1);
  await page.getByRole("button", { name: /^Play Platform Zero/ }).click();
  await expect(page.getByRole("button", { name: /^Pause Platform Zero/ })).toBeVisible();
  // Pressing the map goes to that moment, and the card says who is speaking.
  await page.getByRole("slider", { name: /^Position in Platform Zero/ }).fill("9.5");
  await expect(page.getByText("बस। आज से मैं छुक छुक नहीं करूँगा।")).toBeVisible();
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

test("a voice becomes a sound: the scene moves the slider, and a hand on it takes over", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/playground#become");
  for (const [name, watch] of [["Train", "Watch him become a train"], ["Rain", "Watch her become the rain"], ["Thunder", "Watch him become thunder"]]) {
    await page.getByRole("button", { name, exact: true }).click();
    const slider = page.getByRole("slider", { name: `From person to ${name.toLowerCase()}` });
    await expect(slider).toBeEnabled();
    await page.getByRole("button", { name: watch }).click();
    await expect.poll(async () => Number(await slider.inputValue()), { timeout: 20_000 }).toBeGreaterThan(5);
    await slider.fill("80");
    await expect(page.getByRole("button", { name: "Stop", exact: true })).toBeVisible();
    await expect(slider).toHaveValue("80");
    await page.getByRole("button", { name: "Stop", exact: true }).click();
    await page.getByRole("button", { name: "Export" }).click();
    const box = page.getByRole("dialog", { name: "Export" });
    await box.getByLabel("What to export").selectOption("mix");
    const [file] = await Promise.all([page.waitForEvent("download"), box.getByRole("button", { name: "Export", exact: true }).click()]);
    await box.getByRole("button", { name: "Close" }).click();
    expect(file.suggestedFilename()).toBe(`a-voice-becomes-${name.toLowerCase()}.wav`);
  }
  expect(errors).toEqual([]);
});

test("on the show, a voice turns into a train and back, and the show goes on", async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Skip to stage" }).click();
  await page.getByRole("button", { name: "Skip the reveal" }).click();
  await page.getByRole("button", { name: "Turn a voice into a train" }).click();
  await expect(page.getByText("Your turn, Director.")).toBeHidden();
  await expect.poll(async () => Number(await page.getByRole("slider", { name: "From person to train" }).inputValue()), { timeout: 30_000 }).toBeGreaterThan(5);
  await page.getByRole("button", { name: "Whistle" }).click();
  await page.getByRole("button", { name: "Rain", exact: true }).click();
  await expect(page.getByText("This rain is a woman saying टिप टिप.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Your turn, Director.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pause show" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the storm has a slider for each of its three people", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/playground#become");
  await page.getByRole("button", { name: "Storm", exact: true }).click();
  await expect(page.getByRole("slider", { name: "From person to rain" })).toBeEnabled({ timeout: 15_000 });
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("slider", { name: "From person to rain" }).fill("90");
  await expect(page.getByRole("slider", { name: "From person to train" })).toHaveValue("0");
  await expect(page.locator("[data-turning]"), "three people stand there").toHaveCount(3);
  await page.getByRole("button", { name: "Whistle" }).click();
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  for (const name of ["Wind", "Sea", "Horse", "Heartbeat", "Pressure cooker"]) {
    await page.getByRole("button", { name, exact: true }).click();
    const slider = page.getByRole("slider", { name: `From person to ${name.toLowerCase()}` });
    await expect(slider).toBeEnabled({ timeout: 15_000 });
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await slider.fill("100");
    await expect.poll(() => page.locator("[data-turning] img").evaluateAll((l) => l.length === 2 && l.every((i) => (i as HTMLImageElement).naturalWidth > 0)), { message: "the person and the thing" }).toBe(true);
    await expect(page.getByRole("button", { name: "Stop", exact: true })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("the listening test hides what it is until it is answered", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/lab#challenge");
  const box = page.getByRole("region", { name: "Listening test" });
  await box.getByRole("button", { name: "Take the sound test" }).click();
  await box.getByRole("button", { name: "Play the sound" }).click({ timeout: 40_000 });
  await box.getByRole("group", { name: "What is it?" }).getByRole("button").first().click();
  await expect(box.getByRole("button", { name: "Hear the engine" })).toHaveCount(0);
  await expect(box.locator("[data-lit]"), "no picture gives it away").toHaveCount(0);
  await box.getByRole("group", { name: "How real?" }).getByRole("button").nth(3).click();
  await expect(box.getByText(/^That was the/)).toBeVisible();
  await expect(box.locator("[data-lit]")).toHaveCount(1);
  await expect(box.getByText("4.0")).toBeVisible();
  await box.getByRole("button", { name: "Next" }).click();
  await expect(box.getByText("Listen 2 of 8")).toBeVisible();
  await page.reload();
  await expect(box.getByText("4.0")).toBeVisible();
  expect(errors).toEqual([]);
});

test("in the Studio, a line turns into the real sound and the old take is kept", async ({ page }) => {
  const errors = watchErrors(page);
  await mockSpeech(page);
  await openScene(page, "The Night Shift", false);
  await page.locator('[aria-label="Timeline"] [role=button][aria-pressed]').nth(1).click();
  await page.getByRole("button", { name: "Turn it into the real sound" }).click();
  const box = page.getByRole("dialog", { name: "Turn it into the real sound" });
  await box.getByRole("button", { name: "Rain", exact: true }).click();
  await box.getByRole("radio", { name: /Our recording/ }).check();
  await box.getByRole("slider", { name: "Length" }).fill("5");
  // Stop works even while the preview is still being made, and nothing starts to play afterwards.
  await box.getByRole("button", { name: "Hear it first" }).click();
  await box.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(box.getByRole("button", { name: "Hear it first" })).toBeVisible();
  await box.getByRole("button", { name: "Hear it first" }).click();
  await box.getByRole("button", { name: "Put it in the scene" }).click();
  await expect(page.getByText(/turns into rain/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: /Retake \(2 takes\)/ })).toBeVisible();
  expect(errors).toEqual([]);
});
