import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "./db/index";
import * as schema from "./db/schema";
import { createShopForOwner, DEFAULT_SHOP_NAME } from "./services/shops";

// The single Better Auth instance: the /api/auth route handler and server-side
// session checks use it. Business logic stays in services.

const secret = process.env.BETTER_AUTH_SECRET;
if (!secret) {
  throw new Error("BETTER_AUTH_SECRET is not set; add it to .env.local");
}

export const auth = betterAuth({
  secret,
  baseURL: process.env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: true,
    // TODO: require email verification once there is an email provider.
    requireEmailVerification: false,
  },
  // Runs after the user insert commits: every new account gets its shop.
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          await createShopForOwner(user.id, DEFAULT_SHOP_NAME);
        },
      },
    },
  },
  telemetry: { enabled: false },
  // nextCookies must stay the last plugin.
  plugins: [nextCookies()],
});
