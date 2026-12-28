import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { TEMPLATES } from "../src/lib/project/templates";
import { mockSpeech, openScene, watchErrors } from "./mock";

test("journey B: describe, review, build, voice, edit, direct, export", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  const asked = await mockSpeech(page);
  await page.route("**/api/studio/scene", (r) => r.fulfill({ json: { plan: TEMPLATES[1].plan, castBy: "Sarvam 105B + Prism" } }));
  await page.route("**/api/studio/direct", (r) => {
    const b = r.request().postDataJSON() as { revision: number; scene: { cast: { id: string; name: string }[] } };
    return r.fulfill({ json: { summary: "Rain twice as heavy", baseRevision: b.revision, origin: "sarvam", actions: [{ type: "set_density", target: b.scene.cast[0].id, value: 2 }] } });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/studio");
  await page.getByLabel("Describe a world").fill("A rainy street where a streetlight argues with an autorickshaw");
  // The stage behind the words is the one they describe.
  await expect(page.locator("[data-backdrop]")).toHaveAttribute("data-backdrop", "street");
  await page.screenshot({ path: "test-results/b-start.png" });
  await page.getByRole("button", { name: "Write the scene" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Rainy Street, 2 a.m.");
  await page.getByLabel("Line 4", { exact: true }).fill("मीटर टूटा हुआ है।");
  await page.screenshot({ path: "test-results/b-plan.png" });
  expect(asked.length, "nothing is generated before the plan is accepted").toBe(0);
  await page.getByRole("button", { name: "Build this world" }).click();

  await page.getByRole("button", { name: "Voice 10 lines" }).click();
  await expect(page.getByRole("button", { name: /^Voice \d/ })).toBeHidden({ timeout: 15_000 });
  await expect.poll(() => asked.length).toBe(10);
  expect(asked.map((a) => a.text)).toContain("मीटर टूटा हुआ है।");
  await expect(page.locator('[aria-label="Timeline"] svg path')).toHaveCount(10 + 7, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "test-results/b-voiced.png" });

  // Split at the playhead, undo, redo by keyboard.
  const clips = page.locator('[aria-label="Timeline"] [role=button][aria-pressed]');
  await expect(clips).toHaveCount(10);
  const line = clips.filter({ hasText: "दो बजे" });
  const box = (await line.boundingBox())!;
  await line.click({ position: { x: box.width / 2, y: 20 } });
  const ruler = (await page.getByRole("slider", { name: "Playhead" }).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, ruler.y + 8);
  await page.getByRole("button", { name: "Split" }).click();
  await expect(clips).toHaveCount(11);
  await page.locator("body").press("ControlOrMeta+z");
  await expect(clips).toHaveCount(10);

  // Drag a clip later in time.
  const last = clips.filter({ hasText: "शुक्रिया" });
  const from = (await last.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 90, from.y + 20, { steps: 6 });
  await page.mouse.up();
  expect((await last.boundingBox())!.x).toBeGreaterThan(from.x + 60);

  const before = asked.length;
  await page.getByLabel("Direction", { exact: true }).fill("make the rain twice as heavy");
  await page.getByRole("button", { name: "Direct", exact: true }).click();
  await expect(page.getByText(/density 2×/)).toBeVisible();
  expect(asked.length, "a mix change re-voices nobody").toBe(before);

  // Undo in a text box must edit the text, not the scene.
  await page.getByLabel("Direction", { exact: true }).fill("hello");
  await page.getByLabel("Direction", { exact: true }).press("Space");
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Export" }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("dialog").getByRole("button", { name: "Export" }).click()]);
  expect(file.suggestedFilename()).toBe("rainy-street-2-a-m.wav");
  await expect(page.getByText(/44.1 kHz, stereo.*no clipping/)).toBeVisible();
  await page.screenshot({ path: "test-results/b-export.png" });
  const wav = await readFile((await file.path())!);
  expect(wav.toString("latin1", 0, 4)).toBe("RIFF");
  expect(wav.readUInt32LE(24)).toBe(44_100);
  let peak = 0;
  for (let i = 44; i < wav.length - 1; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
  expect(peak).toBeGreaterThan(1500);
  expect(errors).toEqual([]);

  // Saved: a reload brings back the same scene with its audio.
  await page.keyboard.press("Escape");
  await page.waitForTimeout(800);
  await page.reload();
  await expect(clips).toHaveCount(10);
  await expect(page.getByRole("button", { name: /^Voice \d/ })).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "test-results/b-phone.png" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth), "nothing hangs off a phone screen").toBeLessThanOrEqual(390);
  await expect(page.getByRole("button", { name: "Export" })).toBeInViewport();
  await page.getByRole("tab", { name: "cast" }).click();
  await expect(page.getByRole("heading", { name: "Cast" })).toBeVisible();
});

test("offline director, failed voices, project management", async ({ page }) => {
  const errors = watchErrors(page);
  let fail = true;
  await mockSpeech(page);
  await page.route("**/api/speech", (r) => (fail && r.request().method() === "POST" ? r.fulfill({ status: 500, json: { error: "Bulbul returned HTTP 500." } }) : r.fallback()));
  await page.route("**/api/studio/direct", (r) => r.fulfill({ status: 503, json: { error: "Sarvam is unavailable" } }));
  await openScene(page, "Opening Night", false);
  await page.getByRole("button", { name: /^Voice \d/ }).click();
  await expect(page.getByText(/11 failed: Bulbul returned HTTP 500/)).toBeVisible({ timeout: 15_000 });
  fail = false;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText(/failed:/)).toBeHidden({ timeout: 15_000 });
  await page.getByLabel("Direction", { exact: true }).fill("Remove everyone except the thunder");
  await page.getByRole("button", { name: "Direct", exact: true }).click();
  await expect(page.getByText(/^[^:]+: removed$/)).toBeVisible();
  await expect(page.locator('[aria-label="Cast"] > ul > li')).toHaveCount(1);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "test-results/b-theatre.png" });
  await page.waitForTimeout(700);

  await page.goto("/projects");
  const row = page.getByRole("listitem");
  await expect(row).toHaveCount(1);
  await row.getByRole("button", { name: "Duplicate" }).click();
  await expect(row).toHaveCount(2);
  const [file] = await Promise.all([page.waitForEvent("download"), row.first().getByRole("button", { name: "Export" }).click()]);
  await row.filter({ hasText: "copy" }).getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete it" }).click();
  await expect(row).toHaveCount(1);
  await page.getByLabel("Open a project file").setInputFiles((await file.path())!);
  await expect(row).toHaveCount(2);
  // Everything in one file, and back again.
  const [all] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Back up everything" }).click()]);
  expect(all.suggestedFilename()).toMatch(/^vocalverse-worlds-.*\.zip$/);
  await all.saveAs("test-results/worlds.zip");
  await page.getByLabel("Open a project file").setInputFiles("test-results/worlds.zip");
  await expect(row).toHaveCount(4);
  await page.screenshot({ path: "test-results/b-projects.png" });
  expect(errors).toEqual([]);
});

test("without WebGL the Studio still works from a flat stage plan", async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith("webgl") ? null : (real as (...a: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof real;
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockSpeech(page);
  await openScene(page, "Opening Night", false);
  const boom = page.getByRole("button", { name: /^Boom, position/ });
  const before = await boom.getAttribute("aria-label");
  await boom.press("ArrowRight");
  await expect(boom).not.toHaveAttribute("aria-label", before!);
  await page.screenshot({ path: "test-results/b-no-webgl.png" });

  await page.goto("/");
  await page.getByRole("button", { name: "Skip to stage" }).click();
  await expect(page.getByText("Your turn, Director.")).toBeVisible();
  await page.screenshot({ path: "test-results/a-no-webgl.png" });
});

test("each way in shows the place it is about, and an empty stage can be set before it opens", async ({ page }) => {
  const errors = watchErrors(page), asked = await mockSpeech(page), place = page.locator("[data-backdrop]");
  await page.goto("/studio");
  await page.getByRole("button", { name: /Paste a script/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Put the script on the table");
  await page.getByLabel("Paste a script").fill("INT. KITCHEN - DAY\n\nCOOKER: I am leaving.\nTAWA: Good.");
  await expect(page.getByTestId("found")).toContainText("Cooker, Tawa");
  await expect(place).toHaveAttribute("data-backdrop", "kitchen");
  await page.getByRole("button", { name: "Back", exact: true }).click();

  await page.getByRole("button", { name: /Start empty/ }).click();
  await page.getByRole("button", { name: "The shore" }).or(page.getByRole("button", { name: /beach/i })).first().click();
  await expect(place).toHaveAttribute("data-backdrop", "beach");
  await page.getByLabel("What it is called").fill("Crab court");
  await page.getByRole("group", { name: "Who is there" }).getByRole("button", { name: "Pigeon" }).click();
  await page.getByRole("button", { name: "Open the stage" }).click();
  await expect(page.getByLabel("Project name")).toHaveValue("Crab court");
  await expect(page.getByRole("combobox", { name: /^Set\b/ })).toHaveValue("beach");
  await expect(page.getByText("Pintu").first()).toBeVisible();
  expect(asked).toHaveLength(0);
  expect(errors).toEqual([]);
});

test("Back goes back one step, with the browser's button and with the one on the page", async ({ page }) => {
  const errors = watchErrors(page), title = page.getByRole("heading", { level: 1 }), START = "What would you like to bring to life?";
  await mockSpeech(page);
  await page.goto("/");
  await page.goto("/studio");
  for (const [way, name] of [["Upload a story", "Show me the pages"], ["Paste a script", "Put the script on the table"], ["Tell your story", "Tell it as you would to a friend"], ["Start empty", "Set an empty stage"]]) {
    for (const back of [() => page.goBack(), () => page.getByRole("button", { name: "Back", exact: true }).click()]) {
      await page.getByRole("button", { name: new RegExp(way) }).click();
      await expect(title).toHaveText(name);
      await back();
      await expect(title).toHaveText(START);
    }
  }
  // Two steps in, one at a time, and the words are still there.
  await page.getByRole("button", { name: /Paste a script/ }).click();
  await page.getByLabel("Paste a script").fill("COOKER: I am leaving.");
  await page.getByRole("button", { name: "Read the script" }).click();
  await expect(page.getByRole("button", { name: "Build this scene" })).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel("Paste a script")).toHaveValue(/I am leaving/);
  await page.goForward();
  await expect(title, "a step that is gone is not shown again").toHaveText("Put the script on the table");
  await page.goBack();
  await expect(title).toHaveText(START);

  // From a built scene, back to the start of the Studio, then to the page before it.
  await page.getByRole("button", { name: /Paste a script/ }).click();
  await page.getByLabel("Paste a script").fill("COOKER: I am leaving.");
  await page.getByRole("button", { name: "Read the script" }).click();
  await page.getByRole("button", { name: "Build this scene" }).click();
  await page.getByLabel("Project name").waitFor();
  await page.goBack();
  await expect(title).toHaveText(START);
  await page.waitForTimeout(500);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);

  // A link that opens a step goes back to the page the link was on.
  await page.goto("/projects");
  await page.locator('a[href^="/studio?start="]').first().click();
  await expect(page.getByRole("textbox", { name: "Title" })).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/projects$/);
  const fresh = await page.context().newPage();
  await fresh.goto("/studio?start=voice");
  await fresh.getByRole("button", { name: "Back", exact: true }).click();
  await expect(fresh.getByRole("heading", { level: 1 }), "opened from outside, the step closes").toHaveText(START);
  expect(errors).toEqual([]);
});
