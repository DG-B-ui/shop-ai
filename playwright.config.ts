import { defineConfig, devices } from "@playwright/test";
import { FAKE_ANTHROPIC_PORT, FAKE_ANTHROPIC_URL } from "./tests/e2e/helpers/fake-anthropic";

// e2e runs its own dev server on port 3100, never the one on 3000: that one
// has the real API key. This one talks to the local fake Anthropic server
// (tests/e2e/fake-anthropic/server.ts) with a dummy key, so no e2e test can
// make a real API call. Variables set here win over .env.local (@next/env
// doesn't override what is already in process.env).
const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "tests/e2e",
  // Creates the e2e invite code in the local database (sign-up is invite-only).
  globalSetup: "./tests/e2e/global-setup.ts",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // 4 locally: Playwright's default (half the cores, 8 here) makes the
  // `next dev` flake ("Unexpected end of JSON input", docs/phase-1.md, Later)
  // hit more often. CI keeps the default.
  workers: process.env.CI ? undefined : 4,
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "npx tsx tests/e2e/fake-anthropic/server.ts",
      url: `${FAKE_ANTHROPIC_URL}/__health`,
      env: { FAKE_ANTHROPIC_PORT: String(FAKE_ANTHROPIC_PORT) },
      reuseExistingServer: false,
    },
    {
      command: `npm run dev -- --port ${PORT}`,
      url: baseURL,
      env: {
        ANTHROPIC_BASE_URL: FAKE_ANTHROPIC_URL,
        ANTHROPIC_API_KEY: "e2e-fake-key",
        ANTHROPIC_MODEL: "claude-haiku-5-5",
        BETTER_AUTH_URL: baseURL,
        // 0 would block generation; there is no "off", so a large number.
        GENERATION_DAILY_LIMIT_PER_USER: "100000",
        GENERATION_DAILY_LIMIT_GLOBAL: "100000",
      },
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
