import { sql } from "drizzle-orm";
import { afterAll, beforeEach } from "vitest";
import { client, db } from "../index";

// Every DB test starts from empty tables.
beforeEach(async () => {
  await db.execute(
    sql`TRUNCATE generations, products, shops, verification, account, session, "user" CASCADE`,
  );
});

afterAll(async () => {
  await client.end();
});
