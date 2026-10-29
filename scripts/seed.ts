import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadEnvConfig } from "@next/env";

// Loads scripts/data/seed-products.csv into a local "Magazin Demo" shop through
// the Shopify importer and the same service the upload screen uses
// (docs/PRD.md §10). Safe to run repeatedly: existing handles are updated.
//
// Usage: npm run db:seed

const SHOP_NAME = "Magazin Demo";
const LOCAL_HOSTS = ["localhost", "127.0.0.1"];

// Loads .env.local (and the other files Next.js reads), as drizzle.config.ts does.
loadEnvConfig(process.cwd());

async function main(): Promise<number> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set; add it to .env.local");
    return 1;
  }
  const host = new URL(url).hostname;
  if (!LOCAL_HOSTS.includes(host)) {
    console.error(
      `Refusing to seed: db:seed only runs against a local database, but DATABASE_URL points at "${host}".`,
    );
    return 1;
  }

  // Imported only after the check: the db module connects to DATABASE_URL.
  const { and, eq, isNull } = await import("drizzle-orm");
  const { client, db } = await import("../src/server/db/index");
  const { shops } = await import("../src/server/db/schema");
  const { parseShopifyCsv } = await import("../src/server/services/importers/shopify");
  const { upsertImportedProducts } = await import("../src/server/services/products");

  try {
    const csv = readFileSync(join(process.cwd(), "scripts", "data", "seed-products.csv"));
    const { products, errors } = parseShopifyCsv(csv);
    if (errors.length > 0) {
      console.error(`seed-products.csv has ${errors.length} error(s); nothing was saved:`);
      for (const error of errors) {
        const handle = error.handle ? ` (${error.handle})` : "";
        console.error(`  row ${error.row ?? "-"}${handle}: ${error.message}`);
      }
      return 1;
    }

    let [shop] = await db
      .select()
      .from(shops)
      .where(and(eq(shops.name, SHOP_NAME), isNull(shops.ownerId)))
      .limit(1);
    if (!shop) {
      [shop] = await db.insert(shops).values({ name: SHOP_NAME }).returning();
    }

    const { inserted, updated } = await upsertImportedProducts(shop.id, products);
    console.log(`${SHOP_NAME}: ${inserted} inserted, ${updated} updated`);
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
