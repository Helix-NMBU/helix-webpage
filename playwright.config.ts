import { defineConfig } from "@playwright/test";

// Set a different port for each browser-test run that happens at the same time.
const port = Number(process.env.HELIX_UI_PORT || 54196);
if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  throw new Error("HELIX_UI_PORT must be a port number from 1024 to 65535.");
}
const baseURL = `http://127.0.0.1:${port}`;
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
    command: `npm run dev -- --mode member-local --host 127.0.0.1 --port ${port} --strictPort`,
    env: { HELIX_VITE_CACHE: `node_modules/.vite-ui-${port}` },
    url: baseURL,
    reuseExistingServer: false,
  },
});
