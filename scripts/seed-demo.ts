import { loadEnvConfig } from "@next/env";
import { allowRemoteHostArg, databaseTargetError } from "../src/server/dev/database-guard";

// Loads the public read-only demo shop "Casa Livezii" (task 7.5) from
// scripts/data/demo-shop/ (products.json, descriptions.json; photos in
// public/demo/products/). Replaces only the demo shop's products, with the
// same ids every run, so it is safe to rerun; no Claude calls.
//
// Usage:
//   npm run db:seed:demo
//
// Local database only. For production, set DATABASE_URL to the Neon URL in
// the shell (it wins over .env.local) and add -- --allow-remote=<its host>.

loadEnvConfig(process.cwd());

async function main(): Promise<number> {
  const refusal = databaseTargetError("db:seed:demo", {
    url: process.env.DATABASE_URL,
    allowRemoteHost: allowRemoteHostArg(process.argv.slice(2)),
  });
  if (refusal) {
    console.error(refusal);
    return 1;
  }

  // Imported only after the check: the db module connects to DATABASE_URL.
  const { client } = await import("../src/server/db/index");
  const { loadDemoFixtures } = await import("../src/server/dev/demo-fixtures");
  const { seedDemoShop } = await import("../src/server/dev/demo-shop");

  try {
    const fixtures = loadDemoFixtures();
    const host = new URL(process.env.DATABASE_URL!).hostname;
    const result = await seedDemoShop(fixtures);
    console.log(
      `Demo shop "${fixtures.shop.name}" on ${host}: ${result.products} products, ${result.versions} description versions (shop ${result.shopId}).`,
    );
    return 0;
  } finally {
    await client.end();
  }
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  },
);
