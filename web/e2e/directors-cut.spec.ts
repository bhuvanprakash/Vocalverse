import { expect, test } from "@playwright/test";
import { mockSpeech, openScene, watchErrors } from "./mock";

const noDirector = (page: import("@playwright/test").Page) => page.route("**/api/studio/direct", (r) => r.fulfill({ status: 503, json: { error: "Sarvam is unavailable" } }));

test("retake: alternatives, A/B, accept, restore; other tracks never move", async ({ page }) => {
  const errors = watchErrors(page);
  const asked = await mockSpeech(page, (t) => (t.length > 40 ? 3 : 1.2));
  await page.setViewportSize({ width: 1440, height: 900 });
  await openScene(page, "Opening Night");
  const clips = page.locator('[aria-label="Timeline"] [role=button][aria-pressed]');
  const mine = clips.filter({ hasText: "I arrive" });
  const others = () => clips.evaluateAll((l) => l.map((e) => e.getAttribute("aria-label")).filter((s) => !s!.includes("arrive")));
  await mine.click();
  const before = await others();
  const n = asked.length;
  await page.getByRole("button", { name: "Retake", exact: true }).click();
  const box = page.getByRole("dialog", { name: "Retake: Ghanti" });
  await box.getByRole("slider", { name: /How many takes/ }).fill("2");
  await box.getByRole("button", { name: "Generate 2 alternatives (2 requests)" }).click();
  await expect(box.getByRole("listitem")).toHaveCount(3);
  // Each one is a new request, never the cached first take again.
  expect(asked.slice(n).map((a) => a.trial)).toEqual([1, 2]);
  await expect(box.getByRole("listitem").first()).toContainText("original, in the scene");
  expect(await others()).toEqual(before);
  await box.getByLabel("Dialogue").fill("I do not ring. I arrive, and the whole world waits for me to do it.");
  await box.getByRole("slider", { name: /How many takes/ }).fill("1");
  await box.getByRole("button", { name: "Retake (1 Bulbul request)" }).click();
  await expect(box.getByRole("listitem")).toHaveCount(4);
  await expect(box.getByText(/s longer\. A:/)).toBeVisible();
  await box.getByRole("button", { name: /^Play B/ }).click();
  await expect(box.getByRole("button", { name: /^Play B/ })).toHaveAttribute("aria-pressed", "true");
  await box.getByLabel("If you accept B").selectOption("keep");
  await expect(box.getByText(/faster to stay in its/)).toBeVisible();
  await page.screenshot({ path: "test-results/d-retake.png" });
  await box.getByLabel("If you accept B").selectOption("fit");
  await box.getByRole("button", { name: "Accept take" }).click();
  await expect(box.getByText(/Accepted\./)).toBeVisible();
  expect(await others(), "fit moves nobody else").toEqual(before);
  await box.getByRole("button", { name: "Restore original" }).click();
  await expect(box.getByRole("listitem").first()).toContainText("in the scene");
  await box.getByRole("button", { name: "Close" }).click();
  await page.waitForTimeout(800);
  await page.reload();
  await mine.click();
  await expect(page.getByRole("button", { name: "Retake (4 takes)" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("alternate realities stay separate, and locks hold until overridden", async ({ page }) => {
  const errors = watchErrors(page);
  await mockSpeech(page);
  await noDirector(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openScene(page, "Interview at Platform Zero");
  const cast = page.locator('[aria-label="Cast"]');
  await cast.getByRole("button", { name: /^Pintu/ }).click();
  await page.getByRole("button", { name: "All controls" }).click();
  await page.getByRole("button", { name: "Personality and delivery" }).click();
  await page.getByRole("button", { name: "Voice", exact: true }).click();
  await page.getByRole("button", { name: /What if/ }).click();
  await page.screenshot({ path: "test-results/d-realities.png" });
  await page.getByRole("button", { name: /^Horror/ }).click();
  await expect(page.getByText(/You locked Pintu's personality and delivery/)).toBeVisible();
  await page.getByRole("button", { name: "Do the rest" }).click();
  await expect(cast.getByRole("button", { name: /^Raghu/ })).toContainText("whispering");
  await expect(cast.getByRole("button", { name: /^Pintu/ })).toContainText("proud");
  await page.getByRole("tab", { name: "Original" }).click();
  await expect(cast.getByRole("button", { name: /^Raghu/ })).toContainText("tired");
  await page.getByRole("tab", { name: "Horror" }).click();
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  const box = page.getByRole("dialog", { name: "Compare versions" });
  await expect(box.getByRole("button", { name: "Play Original" })).toBeEnabled();
  await page.screenshot({ path: "test-results/d-compare.png" });
  await box.getByRole("button", { name: "Delete this version" }).click();
  await expect(page.getByRole("tab", { name: "Horror" })).toBeHidden();
  expect(errors).toEqual([]);
});

test("timing in words: preview, question, undo, events and curves", async ({ page }) => {
  const errors = watchErrors(page);
  let asks = 0;
  await mockSpeech(page);
  await page.route("**/api/studio/direct", (r) => { asks += 1; return r.fulfill({ status: 503, json: { error: "down" } }); });
  await page.setViewportSize({ width: 1440, height: 900 });
  await openScene(page, "Interview at Platform Zero");
  const direct = async (t: string) => {
    await page.getByLabel("Direction", { exact: true }).fill(t);
    await page.getByRole("button", { name: "Direct", exact: true }).click();
  };
  const clips = page.locator('[aria-label="Timeline"] [role=button][aria-pressed]');
  await direct("Remove all environmental sounds");
  await expect(page.getByText(/^Removes Tip-Tip Department/)).toBeVisible();
  await expect(clips).toHaveCount(10);
  await page.getByRole("button", { name: "Do it" }).click();
  await expect(clips).toHaveCount(9);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(clips).toHaveCount(10);
  await direct("Fade out the announcement over 1 second");
  await expect(page.getByText("Which line do you mean?")).toBeVisible();
  await page.screenshot({ path: "test-results/d-question.png" });
  await page.getByRole("alert").getByRole("button", { name: /Can you go chhuk/ }).click();
  await expect(page.getByText(/fades out over 0.9 s/)).toBeVisible();
  await direct("When the train arrives, stop the rain and make the pigeon panic");
  await expect(clips).toHaveCount(11);
  expect(asks, "arithmetic asks no model").toBe(0);
  await page.keyboard.press("Escape");
  await page.locator("body").press("Escape");
  await expect(page.getByText(/s, with Raghu/)).toBeVisible();

  await page.getByRole("button", { name: "All controls" }).click();
  await page.getByRole("button", { name: "Curves" }).click();
  const lane = page.getByRole("group", { name: /Volume curve/ });
  await expect(lane).toBeInViewport({ ratio: 0.9 });
  await lane.click({ position: { x: 60, y: 70 } });
  await lane.click({ position: { x: 160, y: 20 } });
  const point = lane.getByRole("slider").nth(1);
  await expect(lane.getByRole("slider")).toHaveCount(2);
  const was = Number(await point.getAttribute("aria-valuenow"));
  await point.press("ArrowDown");
  expect(Number(await point.getAttribute("aria-valuenow"))).toBeLessThan(was);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "test-results/d-curves.png" });
  expect(errors).toEqual([]);
});

test("a pasted script becomes a scene, without generating anything", async ({ page }) => {
  const errors = watchErrors(page);
  const asked = await mockSpeech(page);
  await page.goto("/studio");
  await page.screenshot({ path: "test-results/d-start.png" });
  await page.getByRole("button", { name: /Paste a script/ }).click();
  await page.getByRole("button", { name: "Use the example" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Railway Station, Midnight");
  await expect(page.getByText(/takes 5 Bulbul requests/)).toBeVisible();
  await page.screenshot({ path: "test-results/d-script.png", fullPage: true });
  await page.getByRole("button", { name: "Build this scene" }).click();
  await expect(page.getByLabel("Project name")).toHaveValue("Railway Station, Midnight");
  await expect(page.getByRole("button", { name: "Voice 5 lines" })).toBeVisible();
  expect(asked).toHaveLength(0);
  expect(errors).toEqual([]);
});

test("limits, damaged projects and failed takes never lose work", async ({ page }) => {
  await mockSpeech(page);
  await openScene(page, "Opening Night");
  await page.locator('[aria-label="Timeline"] [role=button][aria-pressed]').filter({ hasText: "I arrive" }).click();
  for (let i = 0; i < 200; i += 1) await page.keyboard.press("ControlOrMeta+d");
  await expect(page.getByText("A scene can hold 200 clips.")).toBeVisible();
  await page.waitForTimeout(900);
  await page.reload();
  await expect(page.locator('[aria-label="Timeline"] [role=button][aria-pressed]')).toHaveCount(200);
  await page.route("**/api/speech", (r) => (r.request().method() === "POST" ? r.fulfill({ status: 429, json: { error: "Daily Sarvam call budget reached (SARVAM_MAX_CALLS_PER_DAY)." } }) : r.fallback()));
  await page.locator('[aria-label="Timeline"] [role=button][aria-pressed]').filter({ hasText: "He is with me" }).click();
  await page.getByRole("button", { name: "Retake", exact: true }).click();
  await page.getByRole("button", { name: "Retake (1 Bulbul request)" }).click();
  await expect(page.getByText(/budget reached.*Your current take is unchanged/)).toBeVisible();

  await page.goto("/projects");
  await page.evaluate(() => new Promise<void>((done) => {
    const open = indexedDB.open("vocalverse");
    open.onsuccess = () => {
      const tx = open.result.transaction("projects", "readwrite");
      tx.objectStore("projects").put({ id: "project_hurt", name: "Hurt", version: 2, clips: "nope" });
      tx.oncomplete = () => { open.result.close(); done(); };
    };
  }));
  await page.reload();
  await expect(page.getByRole("heading", { name: "These did not open" })).toBeVisible();
  await expect(page.getByText("Hurt")).toBeVisible();
});
