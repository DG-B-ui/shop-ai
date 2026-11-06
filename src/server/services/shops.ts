import { eq } from "drizzle-orm";
import type { DescriptionLanguage } from "@/lib/description-language";
import { db } from "../db/index";
import { shops, user, type ShopRow } from "../db/schema";

// One account = one shop (docs/PRD.md §2).

// Name of the shop every new account gets at sign-up.
export const DEFAULT_SHOP_NAME = "Magazinul meu";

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

// The shop of the user with this email, or null if there is no such user.
// Creates the default shop if the user has none (e.g. the sign-up hook failed).
export async function getShopForOwnerEmail(email: string): Promise<ShopRow | null> {
  // Better Auth stores emails lowercased.
  const [owner] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, email.trim().toLowerCase()));
  if (!owner) {
    return null;
  }
  return createShopForOwner(owner.id, DEFAULT_SHOP_NAME);
}

// Sets the description language of the user's own shop. Keyed by the owner's
// id, never a shop id, so a caller can only change their own shop. Returns
// null if the user has no shop.
export async function updateDescriptionLanguage(
  ownerId: string,
  language: DescriptionLanguage,
): Promise<ShopRow | null> {
  const [updated] = await db
    .update(shops)
    .set({ descriptionLanguage: language })
    .where(eq(shops.ownerId, ownerId))
    .returning();
  return updated ?? null;
}
