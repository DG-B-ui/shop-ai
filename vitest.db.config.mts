import { fileURLToPath } from "node:url";
// @next/env is CommonJS; Node's ESM loader only exposes it as a default export.
import nextEnv from "@next/env";
import { defineConfig } from "vitest/config";

// DB integration tests (*.db.test.ts) against the shop_ai_test database.
// Vitest sets NODE_ENV=test, so @next/env loads .env.test (and skips .env.local).
nextEnv.loadEnvConfig(process.cwd());

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.db.test.ts"],
    globalSetup: ["src/server/db/test/global-setup.ts"],
    setupFiles: ["src/server/db/test/setup.ts"],
    // Tests share one database, so files must not run at the same time.
    fileParallelism: false,
  },
});
