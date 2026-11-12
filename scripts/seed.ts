import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadEnvConfig } from "@next/env";

// Loads scripts/data/seed-products.csv through the CSV import service the
// upload screen uses (docs/PRD.md §10): preview, then confirm with the
// suggested mapping. Safe to run repeatedly: existing SKUs and handles are
// updated.
//
// The products go into the shop of the user whose email is SEED_OWNER_EMAIL,
// so they show up in the UI; without it (or if no such user exists yet), into
// an unowned local "Magazin Demo" shop.
//
// Usage: npm run db:seed

import { DEMO_SHOP_NAME, findSeedShop, localDatabaseError } from "./seed-shop";

// Loads .env.local (and the other files Next.js reads), as drizzle.config.ts does.
loadEnvConfig(process.cwd());

async function main(): Promise<number> {
  const refusal = localDatabaseError("db:seed");
  if (refusal) {
    console.error(refusal);
    return 1;
  }

  // Imported only after the check: the db module connects to DATABASE_URL.
  const { client } = await import("../src/server/db/index");
  const { confirmImport, previewImport } = await import("../src/server/services/csv-import");

  try {
    const file = readFileSync(join(process.cwd(), "scripts", "data", "seed-products.csv"));

    const { shop, label, ownerEmail } = await findSeedShop({ create: true });
    if (!shop) throw new Error("No seed shop after creating it");

    const preview = await previewImport({ shopId: shop.id, file });
    const errors = [...preview.fileErrors, ...preview.rows.flatMap((row) => row.errors)];
    if (errors.length > 0) {
      console.error(`seed-products.csv has ${errors.length} error(s); nothing was saved:`);
      for (const error of errors) {
        const value = error.value ? ` (${error.value})` : "";
        console.error(`  row ${error.row ?? "-"}: ${error.code}${value}`);
      }
      return 1;
    }

    const result = await confirmImport({ shopId: shop.id, file, mapping: preview.mapping });
    if (!result.ok) {
      console.error("seed-products.csv could not be imported:", result.fileErrors);
      return 1;
    }
    console.log(`${label}: ${result.inserted} inserted, ${result.updated} updated`);

    if (!ownerEmail) {
      console.log(
        `Hint: "${DEMO_SHOP_NAME}" has no owner, so it is not visible in the app. ` +
          "Set SEED_OWNER_EMAIL=you@example.com in .env.local to seed into your own shop.",
      );
    } else if (shop.ownerId === null) {
      console.log(
        `Hint: no user with email ${ownerEmail}; sign up in the app first, then rerun db:seed.`,
      );
    }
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
