import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // The fake Anthropic output is for the e2e fake server and tests only.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/server/dev/fake-description-output.test.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/fake-description-output", "@/server/dev/fake-description-output"],
              message: "Test-only: only the e2e fake Anthropic server and tests may import it.",
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Playwright output:
    "test-results/**",
    "playwright-report/**",
  ]),
]);

export default eslintConfig;
