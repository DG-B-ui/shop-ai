import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { db } from "./db/index";
import * as schema from "./db/schema";
import { InviteCodeError, recordRedemption, redeemInviteCode } from "./services/invite-codes";
import { createShopForOwner, DEFAULT_SHOP_NAME } from "./services/shops";

// Error codes of an invite-only sign-up; src/lib/auth-errors.ts translates them.
const INVITE_ERRORS = {
  required: { code: "INVITE_CODE_REQUIRED", message: "An invite code is required to sign up" },
  invalid: { code: "INVITE_CODE_INVALID", message: "The invite code is not valid or has expired" },
} as const;

// The invite code sent with the sign-up form (an extra body field: Better Auth
// passes unknown fields through and never stores them on the user).
function inviteCodeOf(context: { body?: unknown } | null): unknown {
  const body = context?.body;
  return body && typeof body === "object" ? (body as Record<string, unknown>).inviteCode : undefined;
}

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
  databaseHooks: {
    user: {
      create: {
        // Sign-up is invite-only (task 7.5): the code is used up here, on the
        // server, before the user is inserted. Better Auth has already
        // rejected a taken email by then, so that doesn't cost a use; if the
        // insert itself fails afterwards (a race on the same email), that
        // one use is lost. A user created outside an endpoint (no context)
        // has no code and is refused too. 400, never 403: with email
        // verification on, Better Auth answers a 403 from user creation with
        // a fake success.
        before: async (_user, context) => {
          try {
            await redeemInviteCode(inviteCodeOf(context));
          } catch (error) {
            if (error instanceof InviteCodeError) throw APIError.from("BAD_REQUEST", INVITE_ERRORS[error.reason]);
            throw error;
          }
        },
        // Runs after the user insert commits: every new account gets its
        // shop, and the code it signed up with is recorded.
        after: async (user, context) => {
          await createShopForOwner(user.id, DEFAULT_SHOP_NAME);
          await recordRedemption({ code: inviteCodeOf(context), userId: user.id });
        },
      },
    },
  },
  telemetry: { enabled: false },
  // nextCookies must stay the last plugin.
  plugins: [nextCookies()],
});
