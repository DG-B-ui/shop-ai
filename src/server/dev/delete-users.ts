import { and, asc, count, eq, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { db } from "../db/index";
import {
  account,
  generationAttempts,
  inviteCodeRedemptions,
  productDescriptions,
  products,
  session,
  shops,
  user,
} from "../db/schema";

// `npm run admin:delete-users` (scripts/delete-users.ts): deletes every user
// except one, with all their data, in one transaction. Before launch, to clear
// test accounts from production.
//
// Deleting a user cascades to session, account, invite_code_redemptions and
// the owned shop, and through it to products and product_descriptions.
// generation_attempts are "set null" (so a deleted account never lowers today's
// usage counts); here they are deleted explicitly, before the users.
//
// Never touched: invite_codes (uses are not given back), verification, and
// unowned shops. The demo shop is unowned by a check constraint, so no user
// delete can reach it. Attempts already orphaned earlier are only counted.

export class KeepUserNotFoundError extends Error {
  constructor(email: string) {
    super(`No account with the email ${email}; nothing deleted. --keep must name an existing account.`);
    this.name = "KeepUserNotFoundError";
  }
}

export interface DeleteUsersCounts {
  users: number;
  sessions: number;
  accounts: number;
  inviteCodeRedemptions: number;
  shops: number;
  products: number;
  productDescriptions: number;
  generationAttempts: number;
}

export interface DeleteUsersReport {
  applied: boolean;
  keptEmail: string;
  deletedEmails: string[];
  // Rows removed (or that --yes would remove).
  counts: DeleteUsersCounts;
  // Attempts with neither user nor shop: left in place.
  orphanedAttempts: number;
}

// inArray, but false for an empty list.
function inIds(column: PgColumn, ids: readonly string[]): SQL {
  return ids.length > 0 ? inArray(column, [...ids]) : sql`false`;
}

export async function deleteUsersExcept({
  keepEmail,
  apply,
}: {
  keepEmail: string;
  apply: boolean;
}): Promise<DeleteUsersReport> {
  const email = keepEmail.trim().toLowerCase();

  return db.transaction(async (tx) => {
    const [kept] = await tx
      .select({ id: user.id, email: user.email })
      .from(user)
      .where(eq(sql`lower(${user.email})`, email));
    if (!kept) throw new KeepUserNotFoundError(email);

    const targets = await tx
      .select({ id: user.id, email: user.email })
      .from(user)
      .where(ne(user.id, kept.id))
      .orderBy(asc(user.email));
    const userIds = targets.map((t) => t.id);

    const targetShops = await tx
      .select({ id: shops.id, isDemo: shops.isDemo })
      .from(shops)
      .where(inIds(shops.ownerId, userIds));
    // Impossible by the shops_demo_unowned constraint; checked anyway.
    if (targetShops.some((s) => s.isDemo)) throw new Error("Refusing to run: the demo shop has an owner");
    const shopIds = targetShops.map((s) => s.id);

    const countWhere = async (table: PgTable, where: SQL) => {
      const [{ n }] = await tx.select({ n: count() }).from(table).where(where);
      return n;
    };

    const attemptsWhere = or(inIds(generationAttempts.userId, userIds), inIds(generationAttempts.shopId, shopIds))!;
    const counts: DeleteUsersCounts = {
      users: userIds.length,
      sessions: await countWhere(session, inIds(session.userId, userIds)),
      accounts: await countWhere(account, inIds(account.userId, userIds)),
      inviteCodeRedemptions: await countWhere(inviteCodeRedemptions, inIds(inviteCodeRedemptions.userId, userIds)),
      shops: shopIds.length,
      products: await countWhere(products, inIds(products.shopId, shopIds)),
      productDescriptions: await countWhere(
        productDescriptions,
        shopIds.length > 0
          ? inArray(
              productDescriptions.productId,
              tx.select({ id: products.id }).from(products).where(inArray(products.shopId, shopIds)),
            )
          : sql`false`,
      ),
      generationAttempts: await countWhere(generationAttempts, attemptsWhere),
    };
    const orphanedAttempts = await countWhere(
      generationAttempts,
      and(isNull(generationAttempts.userId), isNull(generationAttempts.shopId))!,
    );

    if (apply && userIds.length > 0) {
      const attempts = await tx.delete(generationAttempts).where(attemptsWhere).returning({ id: generationAttempts.id });
      const users = await tx.delete(user).where(inArray(user.id, userIds)).returning({ id: user.id });
      // A sign-up between the count and the delete can't widen the delete
      // (it is by id), but a mismatch means the report would be wrong.
      if (attempts.length !== counts.generationAttempts || users.length !== counts.users) {
        throw new Error("Deleted row counts differ from the counted ones; rolled back, nothing deleted");
      }
    }

    return {
      applied: apply,
      keptEmail: kept.email,
      deletedEmails: targets.map((t) => t.email),
      counts,
      orphanedAttempts,
    };
  });
}
