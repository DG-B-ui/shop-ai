import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

// Runs once before the DB integration tests: applies the committed migrations
// to the test database. Refuses any database not named *_test, because the
// per-test setup truncates every table.
export default async function setup() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    fail("DATABASE_URL is not set; it should come from .env.test");
  }

  const databaseName = new URL(url).pathname.slice(1);
  if (!databaseName.endsWith("_test")) {
    fail(
      `Refusing to run DB tests against "${databaseName}"; the database name must end in _test`,
    );
  }

  const client = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  } finally {
    await client.end();
  }
}

// Vitest 5.0.5 crashes while printing errors thrown from globalSetup and hides
// the message, so log it before throwing.
function fail(message: string): never {
  console.error(message);
  throw new Error(message);
}
