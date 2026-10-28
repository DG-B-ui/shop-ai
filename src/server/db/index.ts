import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// The single database client. Same driver locally (Docker) and in production
// (Neon); only DATABASE_URL differs. postgres-js connects on the first query.

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("DATABASE_URL is not set; add it to .env.local");
}

export const client = postgres(url);
export const db = drizzle(client, { schema });
