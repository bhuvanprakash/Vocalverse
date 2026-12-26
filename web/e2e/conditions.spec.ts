import { expect, test } from "@playwright/test";
import { mockSpeech, openScene, watchErrors } from "./mock";

const clipsOf = (page: import("@playwright/test").Page) => page.locator('[aria-label="Timeline"] [role=button][aria-pressed]');

test("a language version keeps the original, the names, the sounds and their positions", async ({ page }) => {
  const errors = watchErrors(page);
  await mockSpeech(page);
  await page.route("**/api/translate", (r) => r.fulfill({ json: { texts: (r.request().postDataJSON() as { texts: string[] }).texts.map((_, i) => `தமிழ் வரி ${i + 1}`), model: "mayura:v1" } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await openScene(page, "Interview at Platform Zero");
  // Lines close up once the last recording lands, so read them when the scene has settled.
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  const labels = () => clipsOf(page).evaluateAll((l) => l.map((e) => e.getAttribute("aria-label")));
  const before = await labels();
  await page.waitForTimeout(700);
  expect(await labels(), "settled").toEqual(before);
  await page.getByRole("button", { name: /What if/ }).click();
  await page.getByLabel("The same scene in another language").selectOption("ta-IN");
  await expect(page.getByText(/2 configured voices speak Tamil/)).toBeVisible();
  await page.getByRole("button", { name: "Translate into a new version" }).click();
  await expect(page.getByText(/It is a new voice, not the same person/)).toBeVisible();
  await expect(clipsOf(page).filter({ hasText: "தமிழ்" })).toHaveCount(7);
  await expect(clipsOf(page).filter({ hasText: "टिप टिप" })).toHaveCount(1);
  await page.getByRole("tab", { name: "Original" }).click();
  expect(await labels(), "translating touched the original").toEqual(before);
  await page.getByRole("tab", { name: "Tamil" }).click();
  await page.getByRole("button", { name: /^Voice \d+ lines$/ }).click();
  await expect(page.getByRole("button", { name: /^Voice \d+ lines$/ })).toBeHidden();
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await page.getByRole("button", { name: /^Fit these lines/ }).click();
  await page.screenshot({ path: "test-results/x-tamil.png" });
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("tab", { name: "Original" }).click();
  expect(await labels(), "voicing or refitting touched the original").toEqual(before);
  expect(errors).toEqual([]);
});

test("casting: ranked real voices, same line, compare, cast", async ({ page }) => {
  const errors = watchErrors(page);
  const asked = await mockSpeech(page);
  await page.route("**/api/studio/cast", (r) => r.fulfill({ status: 503, json: { error: "Prism is unavailable." } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await openScene(page, "Interview at Platform Zero");
  await page.locator('[aria-label="Cast"]').getByRole("button", { name: /^Pintu/ }).click();
  await page.getByRole("button", { name: "Find a voice for this character" }).click();
  const box = page.getByRole("dialog", { name: "Find a voice for Pintu" });
  await box.getByLabel("Describe the character").fill("A breaking news anchor who is secretly a child");
  await box.getByRole("button", { name: "Suggest voices" }).click();
  await expect(box.getByText(/Prism is unavailable\. Matched by published style instead/)).toBeVisible();
  await expect(box.getByText(/Nobody has listened yet/)).toBeVisible();
  const n = asked.length;
  await box.getByRole("button", { name: "Audition" }).nth(0).click();
  await expect(box.getByRole("button", { name: "Hear again" })).toHaveCount(1);
  await box.getByRole("button", { name: "Audition" }).nth(0).click();
  await expect(box.getByRole("button", { name: "Hear again" })).toHaveCount(2);
  const [a, b] = asked.slice(n);
  expect(a.text).toBe(b.text);
  expect(a.voice?.speaker).not.toBe(b.voice?.speaker);
  await page.screenshot({ path: "test-results/x-casting.png" });
  await box.getByRole("button", { name: "Cast", exact: true }).nth(1).click();
  await expect(page.getByRole("button", { name: /^Voice 3 lines$/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test("refused microphone, missing recording and unusable video are explained", async ({ page }) => {
  const errors = watchErrors(page);
  await mockSpeech(page);
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("no", "NotAllowedError"));
    MediaRecorder.isTypeSupported = () => false;
  });
  await openScene(page, "Opening Night");
  await page.getByRole("button", { name: "Speak a direction" }).click();
  await expect(page.getByText(/microphone/i)).toBeVisible();
  await page.getByRole("button", { name: "Export" }).click();
  await page.getByLabel("What to export").selectOption("reel");
  await page.getByRole("button", { name: "Record video" }).click();
  await expect(page.getByText(/This browser cannot record video\. The sound, subtitles and recipe still work/)).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await page.waitForTimeout(800);
  await page.evaluate(() => new Promise<void>((done) => {
    const open = indexedDB.open("vocalverse");
    open.onsuccess = () => {
      const tx = open.result.transaction("audio", "readwrite");
      tx.objectStore("audio").clear();
      tx.oncomplete = () => { open.result.close(); done(); };
    };
  }));
  await page.reload();
  await expect(page.getByText(/audio clips are missing from this browser/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("full storage and a broken project file are reported, and the open scene survives", async ({ page }) => {
  const errors = watchErrors(page);
  await mockSpeech(page);
  await openScene(page, "Opening Night", false);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === "projects") throw new DOMException("full", "QuotaExceededError");
      return put.apply(this, args as Parameters<typeof put>);
    };
  });
  await page.getByLabel("Project name").fill("Too big");
  await expect(page.getByText("Not saved")).toBeVisible();
  await expect(page.getByText(/Browser storage is full\. Delete a project/)).toBeVisible();
  await expect(clipsOf(page).first()).toBeVisible();
  await page.goto("/projects");
  await page.locator('input[type="file"]').setInputFiles({ name: "x.vocalverse.json", mimeType: "application/json", buffer: Buffer.from('{"half": ') });
  await expect(page.getByRole("alert").filter({ hasText: /./ })).toBeVisible();
  await page.screenshot({ path: "test-results/x-badfile.png" });
  expect(errors).toEqual([]);
});

test("switching versions while voicing never puts a new performance into the original", async ({ page }) => {
  const errors = watchErrors(page);
  await mockSpeech(page);
  await page.route("**/api/studio/direct", (r) => r.fulfill({ status: 503, json: { error: "down" } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await openScene(page, "Interview at Platform Zero");
  const labels = () => clipsOf(page).evaluateAll((l) => l.map((e) => `${e.getAttribute("aria-label")} ${(e as HTMLElement).style.borderStyle}`));
  const before = await labels();
  const slow = async (r: import("@playwright/test").Route) => {
    if (r.request().method() === "POST") await new Promise((ok) => setTimeout(ok, 1200));
    return r.fallback();
  };
  await page.route("**/api/speech", slow);
  await page.getByRole("button", { name: /What if/ }).click();
  await page.getByRole("button", { name: /^Horror/ }).click();
  await expect(page.getByRole("tab", { name: "Horror" })).toBeVisible();
  // More lines than a direction re-voices by itself, so nothing is spent until asked.
  await page.getByRole("button", { name: /^Voice \d+ lines$/ }).click();
  await expect(page.getByText(/^Voicing/).first()).toBeVisible();
  await page.waitForTimeout(300);
  await page.getByRole("tab", { name: "Original" }).click();
  await page.waitForTimeout(3500);
  expect(await labels()).toEqual(before);
  expect(errors).toEqual([]);
});

test("a direction the app understands costs nothing, and only the rest reaches Sarvam", async ({ page }) => {
  const errors = watchErrors(page);
  await mockSpeech(page);
  const asked: string[] = [];
  await page.route("**/api/studio/direct", (r) => {
    asked.push(r.request().postDataJSON().command);
    return r.fulfill({ status: 503, json: { error: "down" } });
  });
  await openScene(page, "Interview at Platform Zero", false);
  const box = page.getByLabel("Direction", { exact: true });
  const say = async (words: string, hint: RegExp) => {
    await box.fill(words);
    await expect(page.getByText(hint)).toBeVisible();
    await box.press("Enter");
    await expect(box).toHaveValue("");
  };
  await say("Make Raghu quieter", /Free and instant/);
  await say("undo that", /Free and instant/);
  expect(asked).toEqual([]);
  await say("Make Raghu quieter, he has a secret", /Will ask Sarvam/);
  expect(asked).toEqual(["Make Raghu quieter, he has a secret"]);
  await expect(page.getByText(/Not understood: “he has a secret”/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("with reduced motion the stage holds still", async ({ page }) => {
  const errors = watchErrors(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockSpeech(page);
  await openScene(page, "Interview at Platform Zero", false);
  const stage = page.locator("canvas").first();
  await expect(stage).toBeVisible();
  await page.waitForTimeout(2500);
  const a = await stage.screenshot();
  await page.waitForTimeout(1200);
  const b = await stage.screenshot({ path: "test-results/x-still.png" });
  const moved = await page.evaluate(async ([x, y]) => {
    const px = async (s: string) => {
      const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob());
      const c = new OffscreenCanvas(i.width, i.height).getContext("2d")!;
      c.drawImage(i, 0, 0);
      return c.getImageData(0, 0, i.width, i.height).data;
    };
    const [p, q] = [await px(x), await px(y)];
    let n = 0;
    for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) > 24) n += 1;
    return n / (p.length / 4);
  }, [a.toString("base64"), b.toString("base64")]);
  expect(moved, "share of pixels that changed").toBeLessThan(0.002);
  expect(errors).toEqual([]);
});

test("an answer that does not fit the scene is sent back once with the reason", async ({ page }) => {
  await mockSpeech(page);
  const asked: { rejected?: { reason: string }; revision: number }[] = [];
  await page.route("**/api/studio/direct", (r) => {
    const body = r.request().postDataJSON();
    asked.push(body);
    const target = asked.length === 1 ? "nobody" : body.scene.cast[0].id;
    return r.fulfill({ json: { summary: "Second try", baseRevision: body.revision, actions: [{ type: "set_volume", target, value: 0.4 }], origin: "sarvam" } });
  });
  await openScene(page, "Interview at Platform Zero", false);
  await page.getByLabel("Direction", { exact: true }).fill("Give this a strange undertone");
  await page.getByRole("button", { name: "Direct", exact: true }).click();
  await expect(page.getByText("Second try").first()).toBeVisible();
  expect(asked.length).toBe(2);
  expect(asked[1].rejected?.reason).toContain("nobody");
});
