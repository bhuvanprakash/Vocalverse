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
  await expect(page.getByText(/इस कबूतर को किसने रखा/)).toBeVisible({ timeout: 45_000 });
  await page.screenshot({ path: "test-results/a-breakdown.png" });

  await page.getByRole("button", { name: "Reveal the cast" }).click();
  await expect(page.getByText("Your turn, Director.")).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: "test-results/a-revealed.png" });
  await expect(page.getByRole("link", { name: "Now make your own" })).toHaveAttribute("href", "/studio");

  await page.getByRole("button", { name: "Mixer" }).click();
  await page.getByRole("button", { name: "Mute Raghu" }).click();
  await page.getByRole("button", { name: "Solo The Tip-Tip Department" }).click();
  await expect(page.getByRole("button", { name: "Solo The Tip-Tip Department" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Close mixer" }).click();
  await page.getByLabel("Tell the stage what to do").fill("Make it horror but keep the train cheerful");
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

test("the director changes the station itself, straight away and without a request", async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page), asked = await mockSpeech(page);
  let direct = 0;
  await page.route("**/api/direct", (r) => { direct += 1; return r.fulfill({ json: { revision: r.request().postDataJSON().revision + 1, genre: "default", changes: [], origin: "server-sarvam", scene: [{ op: "add", guest: { name: "Samosa", of: "custom", kind: "custom", count: 1, size: 1, color: null, motion: "stand", spot: "front", says: "गरम हूँ, हाथ मत लगाना।", en: "I am hot, hands off.", plan: { type: "cutout", emoji: "🥟" } } }] } }); });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "Skip to stage" }).click();
  await page.getByRole("button", { name: "Skip the reveal" }).click();
  const box = page.getByLabel("Tell the stage what to do"), status = page.getByRole("status").first();
  const say = async (text: string) => { await box.fill(text); await box.press("Enter"); };
  await say("add bbutterfly ");
  await expect(status).toHaveText("On stage: butterfly.");
  await expect(page.getByText("मैं ज़रा सा नाचूँ क्या")).toBeVisible();
  await expect.poll(() => asked.filter((a) => a.text.includes("नाचूँ")).length).toBe(1);
  await page.getByRole("button", { name: "Make it snow" }).click();
  await expect(status).toHaveText("In the air: snow.");
  await say("take us to the moon");
  await expect(status).toHaveText("Place: moon.");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "test-results/scene-moon.png" });
  await page.getByRole("button", { name: "Undo" }).click();
  await say("remove the butterfly");
  await expect(status).toHaveText("Gone: butterfly.");
  expect(direct).toBe(0);
  // Something nobody has modelled is the only thing worth asking for.
  await say("add a samosa");
  await expect(status).toHaveText("On stage: samosa.");
  expect(direct).toBe(1);
  await expect(page.getByText("गरम हूँ, हाथ मत लगाना।")).toBeVisible();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Edit in Studio" }).click();
  await expect(page.getByLabel("Project name")).toHaveValue("My Platform Zero", { timeout: 20_000 });
  await expect(page.getByText("Samosa").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("the panels on the stage can be moved, resized, remembered and put back", async ({ page }) => {
  await mockSpeech(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  const enter = async () => { await page.goto("/"); await page.getByRole("button", { name: "Skip to stage" }).click(); await page.getByRole("button", { name: "Skip the reveal" }).click(); };
  await enter();
  const panel = page.getByRole("group", { name: "Director panel", exact: true }), at = async () => (await panel.boundingBox())!;
  const drag = async (name: string, dx: number, dy: number) => {
    const b = (await page.getByRole("button", { name }).boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 6 }); await page.mouse.up();
  };
  await expect(panel).toBeVisible({ timeout: 20_000 });
  const home = await at();
  await drag("Move Director panel", 300, 180);
  const moved = await at();
  expect([Math.round(moved.x - home.x), Math.round(moved.y - home.y)]).toEqual([300, 180]);
  await drag("Resize Director panel", 120, -60);
  const sized = await at();
  expect([Math.round(sized.width - home.width), Math.round(sized.x)]).toEqual([120, Math.round(moved.x)]);
  expect(sized.height).toBeLessThan(home.height);
  await page.screenshot({ path: "test-results/s-panels.png" });
  await drag("Move Director panel", 3000, 3000);
  const corner = await at();
  expect(corner.x + corner.width).toBeLessThanOrEqual(1280);
  expect(corner.y + corner.height).toBeLessThanOrEqual(720);
  await enter();
  await expect(panel).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => panel.boundingBox(), { message: "remembered" }).toEqual(corner);
  await page.getByRole("button", { name: "Move Director panel" }).press("ArrowLeft");
  expect((await at()).x).toBe(corner.x - 16);
  await page.getByRole("button", { name: "Move Director panel" }).dblclick();
  expect(await at(), "put back").toEqual(home);
});

test("the front page lets a visitor turn a voice into a sound, then starts the show without it", async ({ page }) => {
  const errors = watchErrors(page);
  const asked = await mockSpeech(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Turn a voice into a sound yourself" }).click();
  const box = page.getByRole("region", { name: "Turn a voice into a sound" });
  await box.getByRole("button", { name: "Horse" }).click();
  await expect(box.getByRole("heading", { name: "Now drag a person into the horse." })).toBeVisible();
  await expect(box.locator("[data-turning]")).toHaveAttribute("data-turning", "horse");
  const slider = box.getByRole("slider");
  await expect(slider).toBeEnabled({ timeout: 20_000 });
  await box.getByRole("button", { name: /^Watch/ }).click();
  await expect.poll(async () => Number(await slider.inputValue()), { timeout: 20_000 }).toBeGreaterThan(0);
  expect(asked, "nothing is sent").toHaveLength(0);
  await expect(page.getByRole("link", { name: "Open the Studio" })).toHaveAttribute("href", "/studio");
  await expect(page.getByRole("navigation", { name: "Make your own" }).getByRole("link")).toHaveCount(4);
  await page.getByRole("button", { name: "Start the show" }).click();
  await expect(page.getByText("Act I")).toBeVisible();
  await expect(box).toBeHidden();
  expect(errors).toEqual([]);
});
