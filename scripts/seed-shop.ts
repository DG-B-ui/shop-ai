import type { ShopRow } from "../src/server/db/schema";
import { databaseTargetError } from "../src/server/dev/database-guard";

// Shared by the seed scripts: the local-only guard and the seed shop.

export const DEMO_SHOP_NAME = "Magazin Demo";

// Null if DATABASE_URL is set and local; otherwise the reason to refuse. The
// dev seeds never run remotely, so there is no --allow-remote here.
export function localDatabaseError(script: string): string | null {
  return databaseTargetError(script, { url: process.env.DATABASE_URL });
}

export interface SeedShop {
  shop: ShopRow | null;
  /** For log messages. */
  label: string;
  ownerEmail: string | undefined;
}

// The shop of SEED_OWNER_EMAIL's account, else the unowned "Magazin Demo".
// Import only after localDatabaseError(): the db module connects on import.
export async function findSeedShop({ create }: { create: boolean }): Promise<SeedShop> {
  const { and, eq, isNull } = await import("drizzle-orm");
  const { db } = await import("../src/server/db/index");
  const { shops } = await import("../src/server/db/schema");
  const { getShopForOwnerEmail } = await import("../src/server/services/shops");

  const ownerEmail = process.env.SEED_OWNER_EMAIL?.trim() || undefined;
  const owned = ownerEmail ? await getShopForOwnerEmail(ownerEmail) : null;
  if (owned) return { shop: owned, label: `${owned.name} (${ownerEmail})`, ownerEmail };

  let [shop] = await db
    .select()
    .from(shops)
    // Never the public demo shop (db:seed:demo).
    .where(and(eq(shops.name, DEMO_SHOP_NAME), isNull(shops.ownerId), eq(shops.isDemo, false)))
    .limit(1);
  if (!shop && create) {
    [shop] = await db.insert(shops).values({ name: DEMO_SHOP_NAME }).returning();
  }
  return { shop: shop ?? null, label: DEMO_SHOP_NAME, ownerEmail };
}
