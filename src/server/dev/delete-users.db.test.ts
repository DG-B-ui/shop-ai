import { count, eq, inArray } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../db/index";
import {
  account,
  generationAttempts,
  inviteCodeRedemptions,
  inviteCodes,
  productDescriptions,
  products,
  session,
  shops,
  user,
  type ShopRow,
} from "../db/schema";
import { addAttempt, addDescription, createProduct, createShop, createUser } from "../db/test/fixtures";
import { deleteUsersExcept, KeepUserNotFoundError } from "./delete-users";

// `npm run admin:delete-users` (scripts/delete-users.ts): deletes every user
// but one with all their data, never the demo shop or invite codes.

const TABLES: Record<string, PgTable> = {
  user,
  session,
  account,
  inviteCodes,
  inviteCodeRedemptions,
  shops,
  products,
  productDescriptions,
  generationAttempts,
};

async function tableCounts(): Promise<Record<string, number>> {
  const entries = await Promise.all(
    Object.entries(TABLES).map(async ([name, table]) => {
      const [{ n }] = await db.select({ n: count() }).from(table);
      return [name, n] as const;
    }),
  );
  return Object.fromEntries(entries);
}

let inviteCodeId: string;

// A user with a session, an account, a redemption, and an owned shop holding
// two products: one with v1 generated + v2 edited (approved), one with v1
// draft; two attempts on the shop.
async function seedUser(id: string) {
  await createUser(id);
  const now = new Date();
  await db.insert(session).values({
    id: `${id}-session`,
    token: `${id}-token`,
    userId: id,
    expiresAt: new Date(now.getTime() + 86_400_000),
    updatedAt: now,
  });
  await db.insert(account).values({
    id: `${id}-account`,
    accountId: id,
    providerId: "credential",
    userId: id,
    password: "hash",
    updatedAt: now,
  });
  await db.insert(inviteCodeRedemptions).values({ inviteCodeId, userId: id });

  const [shop] = await db.insert(shops).values({ name: `Magazin ${id}`, ownerId: id }).returning();
  const first = await createProduct(shop.id);
  const v1 = await addDescription(first.id, 1);
  await addDescription(first.id, 2, "approved", { source: "edited", parentId: v1.id, model: null, inputTokens: null, outputTokens: null });
  const second = await createProduct(shop.id);
  const d = await addDescription(second.id, 1);
  await addAttempt({ userId: id, shopId: shop.id, productId: first.id, descriptionId: v1.id });
  await addAttempt({ userId: id, shopId: shop.id, productId: second.id, descriptionId: d.id, status: "failed" });
  return shop;
}

let keptShop: ShopRow;
let demoShop: ShopRow;
let unownedShop: ShopRow;

beforeEach(async () => {
  const [code] = await db.insert(inviteCodes).values({ code: "TEST2026", maxUses: 10, uses: 3 }).returning();
  inviteCodeId = code.id;

  keptShop = await seedUser("kept");
  await seedUser("ana");
  await seedUser("bob");

  [demoShop] = await db.insert(shops).values({ name: "Casa Livezii", isDemo: true }).returning();
  const demoProduct = await createProduct(demoShop.id);
  await addDescription(demoProduct.id, 1, "approved");

  unownedShop = await createShop("Magazin Demo");
  await createProduct(unownedShop.id);

  // Already orphaned (an account deleted earlier).
  await addAttempt({ userId: null, shopId: null });
});

const EXPECTED_COUNTS = {
  users: 2,
  sessions: 2,
  accounts: 2,
  inviteCodeRedemptions: 2,
  shops: 2,
  products: 4,
  productDescriptions: 6,
  generationAttempts: 4,
};

describe("deleteUsersExcept", () => {
  it("deletes every other user with all their data and keeps the rest", async () => {
    const before = await tableCounts();

    const report = await deleteUsersExcept({ keepEmail: "kept@example.com", apply: true });

    expect(report).toEqual({
      applied: true,
      keptEmail: "kept@example.com",
      deletedEmails: ["ana@example.com", "bob@example.com"],
      counts: EXPECTED_COUNTS,
      orphanedAttempts: 1,
    });

    // Nothing of ana or bob is left, not even nulled attempts.
    expect(await db.select({ id: user.id }).from(user)).toEqual([{ id: "kept" }]);
    expect(await db.select({ u: session.userId }).from(session)).toEqual([{ u: "kept" }]);
    expect(await db.select({ u: account.userId }).from(account)).toEqual([{ u: "kept" }]);
    expect(await db.select({ u: inviteCodeRedemptions.userId }).from(inviteCodeRedemptions)).toEqual([{ u: "kept" }]);
    const shopIds = (await db.select({ id: shops.id }).from(shops)).map((s) => s.id).sort();
    expect(shopIds).toEqual([keptShop.id, demoShop.id, unownedShop.id].sort());
    expect(await db.select().from(products).where(inArray(products.shopId, [keptShop.id]))).toHaveLength(2);
    const attempts = await db.select().from(generationAttempts);
    expect(attempts.map((a) => a.userId).sort()).toEqual(["kept", "kept", null]);

    // Kept: the demo shop with its product and description, the unowned shop,
    // and the invite code with its use count.
    const [demoProduct] = await db.select().from(products).where(eq(products.shopId, demoShop.id));
    expect(demoProduct).toBeDefined();
    expect(
      await db.select().from(productDescriptions).where(eq(productDescriptions.productId, demoProduct.id)),
    ).toHaveLength(1);
    expect(await db.select().from(products).where(eq(products.shopId, unownedShop.id))).toHaveLength(1);
    expect(await db.select({ uses: inviteCodes.uses }).from(inviteCodes)).toEqual([{ uses: 3 }]);

    // The counts are exactly the rows removed.
    const after = await tableCounts();
    expect(before.user - after.user).toBe(EXPECTED_COUNTS.users);
    expect(before.session - after.session).toBe(EXPECTED_COUNTS.sessions);
    expect(before.account - after.account).toBe(EXPECTED_COUNTS.accounts);
    expect(before.inviteCodeRedemptions - after.inviteCodeRedemptions).toBe(EXPECTED_COUNTS.inviteCodeRedemptions);
    expect(before.shops - after.shops).toBe(EXPECTED_COUNTS.shops);
    expect(before.products - after.products).toBe(EXPECTED_COUNTS.products);
    expect(before.productDescriptions - after.productDescriptions).toBe(EXPECTED_COUNTS.productDescriptions);
    expect(before.generationAttempts - after.generationAttempts).toBe(EXPECTED_COUNTS.generationAttempts);
    expect(after.inviteCodes).toBe(before.inviteCodes);
  });

  it("changes nothing on a dry run and reports what --yes would delete", async () => {
    const before = await tableCounts();

    const report = await deleteUsersExcept({ keepEmail: "kept@example.com", apply: false });

    expect(report).toEqual({
      applied: false,
      keptEmail: "kept@example.com",
      deletedEmails: ["ana@example.com", "bob@example.com"],
      counts: EXPECTED_COUNTS,
      orphanedAttempts: 1,
    });
    expect(await tableCounts()).toEqual(before);
  });

  it("matches the kept email case-insensitively", async () => {
    const report = await deleteUsersExcept({ keepEmail: "Kept@Example.COM", apply: true });

    expect(report.keptEmail).toBe("kept@example.com");
    expect(await db.select({ id: user.id }).from(user)).toEqual([{ id: "kept" }]);
  });

  it("refuses an unknown kept email and deletes nothing", async () => {
    const before = await tableCounts();

    await expect(deleteUsersExcept({ keepEmail: "nobody@example.com", apply: true })).rejects.toBeInstanceOf(
      KeepUserNotFoundError,
    );
    expect(await tableCounts()).toEqual(before);
  });

  it("deletes nothing when the kept user is the only one", async () => {
    await deleteUsersExcept({ keepEmail: "kept@example.com", apply: true });
    const before = await tableCounts();

    const report = await deleteUsersExcept({ keepEmail: "kept@example.com", apply: true });

    expect(report.deletedEmails).toEqual([]);
    expect(Object.values(report.counts).every((n) => n === 0)).toBe(true);
    expect(await tableCounts()).toEqual(before);
  });
});
