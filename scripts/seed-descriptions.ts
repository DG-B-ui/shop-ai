import { loadEnvConfig } from "@next/env";
import { findSeedShop, localDatabaseError } from "./seed-shop";

// Adds canned sample descriptions to the seed shop's products (no Claude
// calls), so the product list shows all three statuses: about a third draft,
// a third approved, the rest without a description. Safe to rerun: products
// that already have a description are skipped. Run db:seed first.
//
// Same shop as db:seed: SEED_OWNER_EMAIL's shop, else "Magazin Demo".
//
// Usage: npm run db:seed:descriptions

loadEnvConfig(process.cwd());

async function main(): Promise<number> {
  const refusal = localDatabaseError("db:seed:descriptions");
  if (refusal) {
    console.error(refusal);
    return 1;
  }

  // Imported only after the check: the db module connects to DATABASE_URL.
  const { client } = await import("../src/server/db/index");
  const { seedSampleDescriptions } = await import("../src/server/dev/sample-descriptions");

  try {
    const { shop, label } = await findSeedShop({ create: false });
    if (!shop) {
      console.error(`No seed shop (${label}) yet; run npm run db:seed first.`);
      return 1;
    }

    const result = await seedSampleDescriptions(shop.id);
    if (result.draft + result.approved + result.skipped === 0) {
      console.error(`${label} has no products; run npm run db:seed first.`);
      return 1;
    }
    console.log(
      `${label}: ${result.draft} draft, ${result.approved} approved, ` +
        `${result.skipped} skipped (already had a description)`,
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
    console.error(error);
    process.exitCode = 1;
  },
);
