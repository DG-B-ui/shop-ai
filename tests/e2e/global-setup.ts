import { execSync } from "node:child_process";
import type { FullConfig } from "@playwright/test";
import { FAKE_ANTHROPIC_URL } from "./helpers/fake-anthropic";
import { E2E_INVITE_CODE } from "./helpers/invite";
import { warmUp } from "./warm-up";

// 1. Creates the e2e invite code in the local dev database (idempotent: an
//    existing code is left as it is). invite:create refuses a non-local
//    DATABASE_URL, so this never touches production.
// 2. Seeds the public demo shop (idempotent; db:seed:demo refuses a non-local
//    DATABASE_URL too).
// 3. Warms up the dev server (see warm-up.ts), which needs that code.
export default async function globalSetup(config: FullConfig) {
  execSync(`npm run invite:create -- --code ${E2E_INVITE_CODE} --max-uses 100000 --note e2e`, {
    stdio: "inherit",
  });
  execSync("npm run db:seed:demo", { stdio: "inherit" });

  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) throw new Error("playwright.config.ts has no baseURL");
  // Generation must reach the fake Anthropic server, never the real API.
  const health = await fetch(`${FAKE_ANTHROPIC_URL}/__health`).catch(() => null);
  if (!health?.ok) throw new Error(`The fake Anthropic server is not answering at ${FAKE_ANTHROPIC_URL}`);
  await warmUp(baseURL);
}
