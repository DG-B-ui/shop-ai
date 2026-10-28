import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // Unit tests are colocated with the code; e2e tests in tests/e2e/ run under Playwright.
    include: ["src/**/*.test.ts"],
    // DB integration tests need Docker; they run separately with `npm run test:db`.
    exclude: [...configDefaults.exclude, "src/**/*.db.test.ts"],
  },
});
