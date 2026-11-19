import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    agentUpgrade: "security",
    // No persistent Turbopack cache between builds. Vercel restores
    // .next/cache, and a production build once shipped CSS compiled from a
    // stale globals.css (new utilities, old tokens). Builds start cold;
    // scripts/check-built-css.mjs fails the build if the tokens are missing.
    turbopackFileSystemCacheForBuild: false,
    serverActions: {
      // CSV uploads go through Server Actions. The import itself rejects
      // files over 2 MB with a translated message; this leaves room for the
      // multipart overhead so such files reach it instead of failing here.
      bodySizeLimit: "3mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);
