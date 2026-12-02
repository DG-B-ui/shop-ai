import { sql } from "drizzle-orm";
import { afterAll, beforeEach } from "vitest";
import { client, db } from "../index";

// Every DB test starts from empty tables.
beforeEach(async () => {
  await db.execute(
    sql`TRUNCATE invite_code_redemptions, invite_codes, generation_attempts, product_descriptions, products, shops, verification, account, session, "user" CASCADE`,
  );
});

afterAll(async () => {
  await client.end();
});
