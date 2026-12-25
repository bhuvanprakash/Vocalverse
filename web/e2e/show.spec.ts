import { test, expect } from "@playwright/test";

test("Platform Zero blackout, skip, reveal, director, undo, mixer, api & lab", async ({ page, request }) => {
  // Verify Route Handler safety contracts
  const badRes = await request.post("/api/direct", { data: { command: "", revision: 1 } });
  expect(badRes.status()).toBe(400);

  const okRes = await request.post("/api/direct", {
    data: { command: "Make it horror but keep the train cheerful", revision: 1 },
  });
  expect(okRes.status()).toBe(200);
  const patch = await okRes.json();
  expect(patch.genre).toBe("horror");
  expect(patch.changes.find((c: { id: string }) => c.id === "train")?.role).toBe("cheerful");

  const speechRes = await request.post("/api/speech", {
    data: { text: "Chhuk chhuk", actor: "train" },
  });
  expect(speechRes.status()).toBe(503);

  const auditionRes = await request.get("/api/audition");
  expect(auditionRes.status()).toBe(403);

  // Desktop 1440×900 flow
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  await expect(page.getByText("Put on your headphones.")).toBeVisible();
  await expect(page.getByText("Silent rehearsal mode")).toBeVisible();
  await page.screenshot({ path: "test-results/01-blackout-desktop.png" });

  await page.getByRole("button", { name: "Skip to stage" }).click();
  await expect(page.getByRole("button", { name: "Horror" })).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "test-results/02-stage-desktop.png" });

  await page.getByRole("button", { name: "Horror" }).click();
  await expect(page.getByText("Director · horror")).toBeVisible();

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Director · default")).toBeVisible();

  // Free-text director with exception preservation
  await page.getByPlaceholder(/Make it horror/).fill("Make it horror but keep the train cheerful");
  await page.getByRole("button", { name: "Send direction" }).click();
  await expect(page.getByText("Director · horror")).toBeVisible();

  await page.getByRole("button", { name: "Mixer" }).click();
  await expect(page.getByText("Cast Mixer")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: "test-results/03-mixer-horror-desktop.png" });

  await page.goto("/studio");
  await expect(page.getByText("Direct an entire world with words")).toBeVisible();
  await page.getByRole("button", { name: "Direct the world" }).click();
  await expect(page.getByText("Director · drama")).toBeVisible();

  await page.getByLabel("World brief").fill(
    "Make the rain heavier, remove the crowd, and make the announcer sound frightened."
  );
  await page.getByRole("button", { name: "Direct the world" }).click();
  await expect(page.getByText("Director · drama")).toBeVisible();

  await page.goto("/research");
  await expect(page.getByText("Research laboratory")).toBeVisible();
  await expect(page.getByText("Fabricated votes: 0")).toBeVisible();

  // Blind listening lab
  await page.goto("/lab");
  await expect(page.getByText("Blind Listening Lab")).toBeVisible();
  await expect(page.getByText("No approved Foley clips loaded yet")).toBeVisible();
  await page.screenshot({ path: "test-results/04-lab-desktop.png" });

  // Mobile 390×844 flow
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Enter" })).toBeVisible();
  await page.screenshot({ path: "test-results/05-blackout-mobile.png" });
});
