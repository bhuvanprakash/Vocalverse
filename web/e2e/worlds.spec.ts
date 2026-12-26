import { expect, test } from "@playwright/test";
import { mockSpeech, openScene, watchErrors } from "./mock";

const PLAN = {
  title: "The Last Whistle", environment: "station", genre: "drama",
  world: { name: "शर्मा जी की रसोई", place: "kitchen", backdrop: "room", floor: "tile", wall: "#D2A86A", props: ["stove", "shelf", "table", "pots", "clock"] },
  performers: [
    { name: "Cooker", object: "pressure cooker", body: null, personality: "sentimental", emotion: "sad", x: -5, z: -2 },
    { name: "Tawa", object: "griddle", body: null, personality: "jealous", emotion: "angry", x: 5, z: -2 },
  ],
  timeline: [
    { performer: "Cooker", kind: "dialogue", text: "I have whistled for this family for twenty two years, and tonight I whistle for myself.", loop: false, pause: 0.2 },
    { performer: "Tawa", kind: "dialogue", text: "Twenty two years, and not one of us has ever been allowed to finish a sentence.", loop: false, pause: 0.3 },
  ],
};

test("a new story gets its own set, and the camera and light go to whoever speaks", async ({ page }) => {
  const errors = watchErrors(page);
  const asked = await mockSpeech(page);
  let scenes = 0;
  // The planner's reply is settled on the server; here the mock stands in for that whole answer.
  await page.route("**/api/studio/scene", (r) => { scenes += 1; return r.fulfill({ json: { plan: { ...PLAN, environment: "built" }, castBy: "test" } }); });
  await page.goto("/studio");
  await page.getByRole("button", { name: /Describe a world/ }).click();
  await page.getByLabel("Describe a world").fill("A pressure cooker's farewell speech, with a jealous tawa");
  await page.getByRole("button", { name: "Write the scene" }).click();
  await expect(page.getByRole("combobox", { name: /^Set\b/ })).toHaveValue("kitchen");
  await page.getByRole("button", { name: "Build this world" }).click();
  await expect(page.getByRole("combobox", { name: /^Set\b/ })).toHaveValue("kitchen");
  await page.getByRole("button", { name: /^Voice \d+ lines$/ }).click();
  await expect.poll(() => asked.length).toBe(2);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: "test-results/world-wide.png" });

  const canvas = (await page.locator("canvas").first().boundingBox())!;
  const middle = canvas.x + canvas.width / 2;
  const off = async (name: string) => { const b = (await page.locator("span", { hasText: new RegExp(`^${name}$`) }).last().boundingBox())!; return Math.abs(b.x + b.width / 2 - middle); };
  const lit = page.locator("[data-speaking]");
  const wide = await off("Cooker");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(lit).toHaveText("Cooker");
  await expect.poll(() => off("Cooker")).toBeLessThan(wide / 3);
  await page.screenshot({ path: "test-results/world-cooker.png" });
  await expect(lit).toHaveText("Tawa");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "test-results/world-tawa.png" });
  // Everyone again when it is over.
  await expect(lit).toHaveCount(0);
  await expect.poll(async () => Math.abs((await off("Cooker")) - wide), { timeout: 8000 }).toBeLessThan(6);

  // The camera can be told to stay; the highlight remains.
  await page.getByRole("button", { name: "Follows voices" }).click();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(lit).toHaveText("Cooker");
  await page.waitForTimeout(700);
  expect(Math.abs((await off("Cooker")) - wide)).toBeLessThan(6);
  await page.getByRole("button", { name: "Pause", exact: true }).click();

  // Changing the set, by hand or in words, costs nothing.
  await page.getByRole("combobox", { name: /^Set\b/ }).selectOption("forest");
  await page.getByRole("combobox", { name: /^Set\b/ }).selectOption("story");
  await expect(page.getByRole("combobox", { name: /^Set\b/ })).toHaveValue("kitchen");
  expect([scenes, asked.length]).toEqual([1, 2]);
  expect(errors).toEqual([]);
});

test("a script with two scenes changes the set when its line comes, and a set can be rebuilt by hand", async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/studio");
  await page.getByRole("button", { name: /Paste a script/ }).click();
  await page.getByRole("textbox").first().fill("INT. KITCHEN - DAY\n\nCOOKER: I am leaving.\nTAWA: Good.\n\nEXT. BEACH - SUNSET\n\nCOOKER: This is not a kitchen.\nTAWA: No.");
  await page.getByRole("button", { name: "Read the script" }).click();
  await page.getByRole("button", { name: /^Build/ }).click();
  await page.getByLabel("Project name").waitFor();

  const details = page.getByRole("combobox", { name: /^Set\b/ });
  await expect(details).toHaveValue("kitchen");
  await page.getByRole("button", { name: /^The shore at/ }).click();
  await expect(page.getByRole("checkbox", { name: "The story moves somewhere else here" })).toBeChecked();
  await expect(details).toHaveValue("beach");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "All controls" }).click();
  await page.getByRole("textbox", { name: "Describe a set" }).fill("a stormy pirate ship with a treasure chest");
  await expect(page.getByTestId("noticed")).toContainText("The good ship, storm");
  await page.getByRole("button", { name: "Build it" }).click();
  await expect(details).toHaveValue("ship");
  await page.getByText("Change this set").click();
  await expect(page.getByRole("combobox", { name: /^Sky/ })).toHaveValue("storm");
  const things = page.getByRole("group", { name: "Things on stage" });
  await expect(things.getByRole("button", { name: "chest", exact: true })).toHaveAttribute("aria-pressed", "true");
  await things.getByRole("button", { name: "fridge" }).click();
  await expect(things.getByRole("button", { name: "fridge" })).toHaveAttribute("aria-pressed", "true");
  const small = page.getByRole("group", { name: "Small things" }), air = page.getByRole("group", { name: "In the air" });
  await expect(air.getByRole("button", { name: "rain" })).toHaveAttribute("aria-pressed", "true");
  await small.getByRole("button", { name: "kite" }).click();
  await expect(small.getByRole("button", { name: "kite" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /Browse all/ }).click();
  await page.getByRole("button", { name: "Underwater" }).click();
  await expect(details).toHaveValue("underwater");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(details).toHaveValue("ship");
  expect(errors).toEqual([]);
});

test("the studio mixer moves and mutes performers from the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openScene(page, "The Last Whistle", false);
  await page.getByRole("button", { name: "Mix", exact: true }).click();
  const field = page.getByRole("group", { name: "Where everyone is heard" });
  const cooker = field.getByRole("button", { name: /^Seeti Devi/ });
  const before = await cooker.getAttribute("aria-label");
  await cooker.press("ArrowRight");
  await expect(cooker).not.toHaveAttribute("aria-label", before!);
  const volume = page.getByRole("slider", { name: "Volume of Tawa Singh" });
  await volume.fill("0.3");
  await expect(volume).toHaveValue("0.3");
});

test("the studio shows only things until the cast is revealed, and can hide them again", async ({ page }) => {
  const errors = watchErrors(page);
  await openScene(page, "Interview at Platform Zero", false);
  const button = page.getByRole("button", { name: "Reveal the cast" });
  await expect(button).toBeVisible();
  // A person is taller or shorter than the thing they were, so their name moves when they swap.
  const heights = () => page.locator("span[data-who]").evaluateAll((l) => l.map((e) => Math.round(e.getBoundingClientRect().top)));
  // The stage is up once the names have left the corner they start in.
  await expect.poll(async () => new Set(await heights()).size, { timeout: 15_000 }).toBeGreaterThan(1);
  await page.waitForTimeout(1500);
  const things = await heights();
  await button.click();
  await expect(page.getByRole("button", { name: "Hide the cast" })).toBeVisible();
  await page.waitForTimeout(6000);
  expect(await heights()).not.toEqual(things);
  await page.getByRole("button", { name: "Hide the cast" }).click();
  await expect.poll(heights, { timeout: 5000 }).toEqual(things);
  expect(errors).toEqual([]);
});
