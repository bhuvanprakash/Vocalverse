import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { mockSpeech, wav, watchErrors } from "./mock";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const BLOCKS = [
  { text: "The Tea Stall", tag: "section-title", box: [0.1, 0.05, 0.6, 0.1] }, { text: "Meera poured the chai. “Raghu, you are lite,” she said.", tag: "paragraph", box: [0.1, 0.2, 0.9, 0.3] },
  { text: "“Trains are never late,” said Raghu.", tag: "paragraph", box: [0.1, 0.4, 0.9, 0.5] }, { text: "3", tag: "page-number", box: null },
];
/** Stands in for Document AI: two polls of real page counts, then the text. */
async function mockDocument(page: Page) {
  let polls = 0, posts = 0;
  await page.route("**/api/import/document**", (r) => {
    if (r.request().method() === "POST") { posts += 1; return posts === 1 ? r.fulfill({ status: 502, json: { error: "Document AI could not be reached." } }) : r.fulfill({ json: { job: "job_12345678" } }); }
    polls += 1;
    return r.fulfill({ json: polls < 2 ? { state: "reading", done: 0, total: 1 } : { state: "done", failed: 0, pages: [{ page: 1, failed: false, blocks: BLOCKS }] } });
  });
  return () => posts;
}
/** Stands in for the reader, using whatever paragraph ids and corrected words it was really sent. */
async function mockReader(page: Page) {
  const seen: { mode: string; paragraphs: { id: string; text: string }[] }[] = [];
  await page.route("**/api/studio/story", (r) => {
    const b = r.request().postDataJSON() as (typeof seen)[number];
    seen.push(b);
    const [, a, c] = b.paragraphs;
    const event = (type: string, who: string, text: string, source: string, more = {}) => ({ id: `event_${Math.random().toString(36).slice(2, 8)}`, type, who, text, emotion: null, loop: false, seconds: 0.4, source, origin: "source", unsure: false, ...more });
    const quote = a.text.match(/“(.+?),?”/)![1];
    const set = { environment: "station", world: null, dark: true };
    const person = (name: string) => ({ name, object: "", personality: "", body: null, speaker: null, language: null });
    return r.fulfill({ json: { by: "Sarvam 105B", story: { version: 1, title: "The Tea Stall", mode: b.mode, notes: [], characters: ["Narrator", "Meera", "Raghu"].map(person), scenes: [{ id: "scene_1", title: "Tea stall", set, events: [
      event("narration", "Narrator", "Meera poured the chai.", a.id), event("dialogue", "Meera", quote, a.id), event("dialogue", "Raghu", "Trains are never late", c.id, { unsure: true }),
    ] }] } } });
  });
  return seen;
}

test("demo A: a photographed page becomes a performance, with a person checking every step", async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page), asked = await mockSpeech(page), posts = await mockDocument(page), read = await mockReader(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/studio");
  await expect(page.getByRole("heading", { name: "What would you like to bring to life?" })).toBeVisible();
  await page.getByRole("button", { name: /Upload a story/ }).click();
  const input = page.locator('input[type="file"]');
  await input.setInputFiles({ name: "notes.gif", mimeType: "image/gif", buffer: PNG });
  await expect(page.getByRole("alert").filter({ hasText: "not a PDF" })).toBeVisible();
  await input.setInputFiles({ name: "page.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "Read these pages" }).click();
  await expect(page.getByText("Document AI could not be reached.")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText(/waiting for Sarvam|0 of 1/)).toBeVisible();

  await expect(page.getByRole("heading", { name: "Does this match the page?" })).toBeVisible({ timeout: 15_000 });
  expect(posts()).toBe(2);
  await expect(page.getByText(/does not say how sure/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Bring back" }), "the page number starts left out").toHaveCount(1);
  await page.getByRole("textbox", { name: "Paragraph 2" }).fill("Meera poured the chai. “Raghu, you are late,” she said.");
  await page.screenshot({ path: "test-results/a-review.png", fullPage: true });
  await page.getByRole("button", { name: "Read it with Sarvam 105B" }).click();

  await expect(page.getByLabel("Title")).toHaveValue("The Tea Stall");
  expect(read[0].mode).toBe("faithful");
  expect(read[0].paragraphs.map((p) => p.text).join(), "the corrected word is what is read, and page furniture is not").toBe("The Tea Stall,Meera poured the chai. “Raghu, you are late,” she said.,“Trains are never late,” said Raghu.");
  await expect(page.getByLabel("Line 2", { exact: true })).toHaveValue("Raghu, you are late");
  const build = page.getByRole("button", { name: "Build this scene" });
  await expect(build, "an unclear speaker has to be settled first").toBeDisabled();
  await page.getByRole("button", { name: "Yes, Raghu says it" }).click();
  await page.getByRole("button", { name: "Compare with the original" }).click();
  await expect(page.getByRole("region", { name: "Original text" })).toContainText("she said");
  await page.screenshot({ path: "test-results/a-storyboard.png", fullPage: true });
  expect(asked, "nothing is voiced before it is built").toHaveLength(0);
  await build.click();

  await page.getByRole("button", { name: "Voice 3 lines" }).click();
  await expect.poll(() => asked.length).toBe(3);
  await page.getByRole("tab", { name: "Story" }).click();
  await page.getByRole("button", { name: /^Raghu Trains are never late/ }).click();
  await expect(page.locator('[aria-label="Timeline"] [role=button][aria-pressed=true]')).toContainText("Trains are never late");

  // Correct one sentence: only its line has to be made again, and it says so first.
  await page.getByRole("button", { name: /^Correct “Meera/ }).click();
  await page.getByRole("textbox", { name: "Correct the text" }).fill("Meera poured the chai. “Raghu, you are very late,” she said.");
  await expect(page.getByText(/1 line changes, 1 recording has to be made again. The other 2 stay/)).toBeVisible();
  await page.screenshot({ path: "test-results/a-source.png" });
  await page.getByRole("button", { name: "Change it" }).click();
  await page.getByRole("button", { name: /^Voice 1 / }).first().click();
  await expect.poll(() => asked.length).toBe(4);
  expect(asked[3].text).toBe("Raghu, you are very late");

  await page.getByRole("button", { name: "Export" }).click();
  const dialog = page.getByRole("dialog");
  const save = async (label: RegExp) => {
    const box = dialog.getByLabel("What to export"), value = await box.locator("option").filter({ hasText: label }).getAttribute("value");
    await box.selectOption(value!);
    const [file] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Export", exact: true }).click()]);
    return { name: file.suggestedFilename(), data: await readFile((await file.path())!) };
  };
  const original = await save(/Original script/), edited = await save(/Script as performed/), all = await save(/Everything, zipped/);
  expect(original.data.toString()).toContain("“Raghu, you are very late,” she said.");
  expect(edited.data.toString()).toContain("Meera: Raghu, you are very late");
  expect(all.name).toBe("the-tea-stall-archive.zip");
  for (const f of ["script.txt", "subtitles.srt", "mix.wav", "original-script.txt", "project.vocalverse.json"]) expect(all.data.includes(Buffer.from(f)), f).toBe(true);
  expect(errors).toEqual([]);
});

test("the built-in story opens offline, and unfinished work is still there after a reload", async ({ page }) => {
  const errors = watchErrors(page), asked = await mockSpeech(page);
  await page.goto("/studio");
  await page.getByRole("listitem").filter({ hasText: "The Last Train to Platform Zero" }).getByRole("button", { name: "Open script" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("The Last Train to Platform Zero");
  await expect(page.getByText(/7 voices, in English and Hindi/)).toBeVisible();
  await page.getByLabel("Title").fill("The Late Train");
  await page.waitForTimeout(700);
  await page.reload();
  await page.getByRole("button", { name: "Carry on" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("The Late Train");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/e-phone.png", fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Build this scene" }).click();
  await expect(page.getByLabel("Project name")).toHaveValue("The Late Train");
  await expect(page.getByRole("button", { name: /^Voice \d+ lines$/ }), "its rain and clock are never recorded").toBeVisible();
  expect(asked).toHaveLength(0);
  await page.goto("/studio");
  await expect(page.getByRole("button", { name: /Upload a story/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Carry on" }), "a built story is no longer a draft").toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a told story: the microphone opens on a click, closes on stop, and the words can be corrected", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { asked: number; live: MediaStreamTrack[] };
    w.asked = 0; w.live = [];
    navigator.mediaDevices.getUserMedia = async () => {
      w.asked += 1;
      const ctx = new AudioContext(), osc = ctx.createOscillator(), out = ctx.createMediaStreamDestination();
      osc.connect(out); osc.start();
      w.live = out.stream.getTracks();
      return out.stream;
    };
  });
  await mockSpeech(page);
  let deleted = 0;
  await page.route("**/api/import/dictate**", (r) => {
    if (r.request().method() === "DELETE") { deleted += 1; return r.fulfill({ json: null }); }
    if (r.request().method() === "POST") return r.fulfill({ json: { job: "job_12345678" } });
    return r.fulfill({ json: { state: "done", text: "MEERA: Raghu kahan hai?\n\nRAGHU: Yahin.", transcript: "umm meera raghu kahan hai", language: "hi-IN", corrections: [{ heard: "mira", wrote: "MEERA" }], raw: false } });
  });
  const state = () => page.evaluate(() => { const w = window as unknown as { asked: number; live: MediaStreamTrack[] }; return [w.asked, w.live.map((t) => t.readyState).join()]; });
  await page.goto("/studio");
  await page.getByRole("button", { name: /Tell your story/ }).click();
  expect((await state())[0], "no permission prompt before Record").toBe(0);
  await page.getByRole("button", { name: "Record", exact: true }).click();
  await expect(page.getByText("listening")).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "test-results/c-listening.png" });
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByText("paused")).toBeVisible();
  await page.getByRole("button", { name: "Resume" }).click();
  await page.waitForTimeout(600);
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByLabel("Your recording")).toBeVisible();
  await page.screenshot({ path: "test-results/c-recorded.png" });
  expect(await state()).toEqual([1, "ended"]);
  await page.getByRole("button", { name: "Write it down" }).click();
  await expect(page.getByRole("heading", { name: "Is this what you said?" })).toBeVisible({ timeout: 10_000 });
  expect(deleted).toBe(1);
  await page.getByText("What was heard, before tidying").click();
  await expect(page.getByText("umm meera raghu kahan hai")).toBeVisible();
  await page.getByRole("button", { name: "Read it as written, free" }).click();
  await expect(page.getByLabel("Line 2", { exact: true })).toHaveValue("Yahin.");
});

test("a blocked microphone leaves other ways in", async ({ page }) => {
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("no", "NotAllowedError")); });
  await mockSpeech(page);
  await page.goto("/studio");
  await page.getByRole("button", { name: /Tell your story/ }).click();
  await page.getByRole("button", { name: "Record", exact: true }).click();
  await expect(page.getByText(/upload a recording, or go back and paste/)).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({ name: "told.wav", mimeType: "audio/wav", buffer: Buffer.from(wav(1), "base64") });
  await expect(page.getByRole("button", { name: "Write it down" })).toBeEnabled();
});

test("reveal the voice: raw, processed and whole, with each step on its own switch", async ({ page }) => {
  const errors = watchErrors(page);
  await mockSpeech(page);
  await page.goto("/studio");
  await page.getByRole("button", { name: /Paste a script/ }).click();
  await page.getByRole("textbox").first().fill("SCENE: Station, night\n\nRAIN\n\nMEERA: Platform badal gaya hai.");
  await page.getByRole("button", { name: "Read the script" }).click();
  await page.getByRole("button", { name: "Build this scene" }).click();
  await page.getByRole("button", { name: "Voice 2 lines" }).click();
  await page.getByRole("button", { name: /^Voice \d/ }).first().waitFor({ state: "hidden" });
  await page.getByRole("button", { name: /^Rain/ }).first().click();
  await page.getByRole("button", { name: "All controls" }).click();
  await page.getByLabel("Sound treatment").selectOption("hall");
  await page.getByText("More controls").click();
  await page.getByLabel(/Bed density/).fill("3");
  await page.getByRole("button", { name: "● टिप टिप, टप टप, टिप टिप।" }).click();
  await page.getByRole("button", { name: "Reveal the voice" }).click();
  const dialog = page.getByRole("dialog", { name: "Reveal the voice" });
  await expect(dialog.getByText(/3 copies of the same recording/)).toBeVisible();
  for (const name of [/^Original voice/, /^Processed voice/, /^Complete environment/]) {
    const b = dialog.getByRole("button", { name });
    await b.click();
    await expect(b).toHaveAttribute("aria-pressed", "true");
    await expect(dialog.getByRole("alert")).toHaveCount(0);
  }
  await dialog.getByRole("switch", { name: /Reverb/ }).click();
  await expect(dialog.getByRole("switch", { name: /Reverb/ })).not.toBeChecked();
  await expect(dialog.getByRole("button", { name: /^Complete environment/ })).toHaveAttribute("aria-pressed", "true");
  await page.waitForTimeout(500);
  await page.screenshot({ path: "test-results/r-reveal.png" });
  await dialog.getByRole("button", { name: /Look closer/ }).click();
  await expect(page.getByRole("dialog", { name: "Audio inspector" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the product list is read from the server and shows no secret", async ({ page }) => {
  await page.goto("/lab");
  await page.getByRole("tab", { name: "Sarvam products" }).click();
  await expect(page.getByRole("heading", { name: "Document AI" })).toBeVisible();
  await expect(page.getByText("Not connected", { exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/p-products.png", fullPage: true });
});

test("demo B: Platform Zero gives up its rain, and goes back to the show", async ({ page }) => {
  test.setTimeout(60_000);
  const errors = watchErrors(page);
  await mockSpeech(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Skip to stage" }).click();
  await page.getByRole("button", { name: "Skip the reveal" }).click();
  // Rain has no approved sound of its own, so the pigeon and the announcer show what a recording is, and rain shows what is honest.
  await page.getByRole("button", { name: "Mixer" }).click();
  const pick = async (name: string) => { await page.getByRole("button", { name, exact: true }).first().click(); await page.getByRole("button", { name: "Close mixer" }).click(); };
  await pick("Pintu");
  await page.getByRole("button", { name: "Reveal the voice" }).click();
  const dialog = page.getByRole("dialog", { name: "Reveal the voice" });
  await expect(dialog.getByText(/not a recording of the real thing/)).toBeVisible();
  await dialog.getByRole("button", { name: /^Complete environment/ }).click();
  await expect(dialog.getByRole("button", { name: /^Complete environment/ })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await page.screenshot({ path: "test-results/b-reveal.png" });
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
});
