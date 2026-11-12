import type { ShopRow } from "../src/server/db/schema";

// Shared by the seed scripts: the local-only guard and the seed shop.

export const DEMO_SHOP_NAME = "Magazin Demo";
const LOCAL_HOSTS = ["localhost", "127.0.0.1"];

// Null if DATABASE_URL is set and local; otherwise the reason to refuse.
export function localDatabaseError(script: string): string | null {
  const url = process.env.DATABASE_URL;
  if (!url) return "DATABASE_URL is not set; add it to .env.local";
  const host = new URL(url).hostname;
  if (!LOCAL_HOSTS.includes(host)) {
    return `Refusing to run: ${script} only runs against a local database, but DATABASE_URL points at "${host}".`;
  }
  return null;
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
    .where(and(eq(shops.name, DEMO_SHOP_NAME), isNull(shops.ownerId)))
    .limit(1);
  if (!shop && create) {
    [shop] = await db.insert(shops).values({ name: DEMO_SHOP_NAME }).returning();
  }
  return { shop: shop ?? null, label: DEMO_SHOP_NAME, ownerEmail };
}
