import { loadEnvConfig } from "@next/env";
import { allowRemoteHostArg, databaseTargetError } from "../src/server/dev/database-guard";
import { parseInviteArgs } from "../src/server/dev/invite-args";
import { formatInviteCode } from "../src/lib/invite-code";

// Creates an invite code for sign-up (task 7.5) and prints it. With --code,
// an existing code is left unchanged (safe to rerun, used by the e2e setup).
//
// Usage:
//   npm run invite:create -- [--note "Ana Pop"] [--max-uses 1] [--expires-days 14] [--code ANA-2026]
//
// Local database only. For production, set DATABASE_URL to the Neon URL in
// the shell (it wins over .env.local) and add --allow-remote=<its host>.

loadEnvConfig(process.cwd());

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const parsed = parseInviteArgs(args);
  if (!parsed.ok) {
    console.error(parsed.error);
    return 1;
  }

  const refusal = databaseTargetError("invite:create", {
    url: process.env.DATABASE_URL,
    allowRemoteHost: allowRemoteHostArg(args),
  });
  if (refusal) {
    console.error(refusal);
    return 1;
  }

  // Imported only after the check: the db module connects to DATABASE_URL.
  const { client } = await import("../src/server/db/index");
  const { createInviteCode } = await import("../src/server/services/invite-codes");

  try {
    const host = new URL(process.env.DATABASE_URL!).hostname;
    const { invite, created } = await createInviteCode(parsed.input);
    const expires = invite.expiresAt ? invite.expiresAt.toISOString() : "never";
    console.log(
      `${created ? "Created" : "Already exists, unchanged"} on ${host}: ${formatInviteCode(invite.code)}` +
        ` (uses ${invite.uses}/${invite.maxUses}, expires ${expires}${invite.note ? `, for ${invite.note}` : ""})`,
    );
    return 0;
  } finally {
    await client.end();
  }
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  },
);
