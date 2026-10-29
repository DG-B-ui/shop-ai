import { eq } from "drizzle-orm";
import { db } from "../db/index";
import { shops, type ShopRow } from "../db/schema";

// One account = one shop (docs/PRD.md §2).

// Idempotent: if the owner already has a shop, returns it unchanged. The
// unique owner_id makes this safe when two calls race.
export async function createShopForOwner(
  userId: string,
  name: string,
): Promise<ShopRow> {
  const [created] = await db
    .insert(shops)
    .values({ ownerId: userId, name })
    .onConflictDoNothing({ target: shops.ownerId })
    .returning();
  if (created) {
    return created;
  }

  const existing = await getShopForOwner(userId);
  if (!existing) {
    throw new Error(`No shop found for owner ${userId} after insert conflict`);
  }
  return existing;
}

export async function getShopForOwner(userId: string): Promise<ShopRow | null> {
  const [shop] = await db
    .select()
    .from(shops)
    .where(eq(shops.ownerId, userId));
  return shop ?? null;
}
