import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:54196";
export default defineConfig({
  testDir: "./tests/browser",
  testMatch: "**/*.pw.ts",
  forbidOnly: true,
  workers: 1,
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    reducedMotion: "reduce",
    serviceWorkers: "block",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm run dev -- --mode member-local --host 127.0.0.1 --port 54196 --strictPort",
    url: baseURL,
    reuseExistingServer: false,
  },
});
