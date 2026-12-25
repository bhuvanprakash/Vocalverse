import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  testMatch: /.*\.spec\.ts/,
  timeout: 60_000,
  // Each test drives a WebGL stage; more than two at once starves the GPU.
  workers: 2,
  fullyParallel: true,
  use: {
    actionTimeout: 15_000,
    baseURL: "http://127.0.0.1:3100",
    headless: true,
    launchOptions: {
      args: ["--autoplay-policy=no-user-gesture-required", ...(process.platform === "darwin" ? ["--use-angle=metal"] : [])],
    },
  },
  webServer: {
    command: "bun run start -- -p 3100 -H 127.0.0.1",
    url: "http://127.0.0.1:3100",
    // Own port and live mode off, so tests can never spend Sarvam credits.
    reuseExistingServer: false,
    env: { ENABLE_LIVE: "false", ENABLE_AUDITION_ROUTE: "false" },
    timeout: 60_000,
  },
});
