import { loadEnvConfig } from "@next/env";
import postgres from "postgres";
import { databaseTargetError } from "../../../src/server/dev/database-guard";

// Read-only queries against the local dev database the e2e dev server uses
// (DATABASE_URL from .env.local), for what the UI doesn't show, such as a
// failed generation attempt. Refuses a non-local database.

loadEnvConfig(process.cwd(), true);

let sql: postgres.Sql | undefined;

function client(): postgres.Sql {
  if (sql) return sql;
  const url = process.env.DATABASE_URL;
  const error = databaseTargetError("e2e", { url });
  if (error) throw new Error(error);
  sql = postgres(url!, { max: 1 });
  return sql;
}

export interface AttemptRow {
  status: string;
  error_code: string | null;
  description_id: string | null;
}

// Generation attempts of the product with this (unique) name, oldest first.
export async function attemptsForProduct(name: string): Promise<AttemptRow[]> {
  return client()<AttemptRow[]>`
    select a.status, a.error_code, a.description_id
    from generation_attempts a
    join products p on p.id = a.product_id
    where p.name = ${name}
    order by a.created_at`;
}

export async function closeDb(): Promise<void> {
  await sql?.end();
  sql = undefined;
}
