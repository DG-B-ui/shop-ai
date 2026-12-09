import { loadEnvConfig } from "@next/env";
import { allowRemoteHostArg, databaseTargetError } from "../src/server/dev/database-guard";
import { parseDeleteUsersArgs } from "../src/server/dev/delete-users-args";

// Deletes every account except --keep, with all its data (sessions, accounts,
// shop, products, descriptions, generation attempts, invite redemptions), in
// one transaction. Never touches the demo shop or invite codes. Without --yes
// it is a dry run that prints what would be deleted.
//
// Usage:
//   npm run admin:delete-users -- --keep <email> [--yes]
//
// Local database only. For production, set DATABASE_URL to the Neon URL in
// the shell (it wins over .env.local) and add --allow-remote=<its host>.

loadEnvConfig(process.cwd());

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const parsed = parseDeleteUsersArgs(args);
  if (!parsed.ok) {
    console.error(parsed.error);
    return 1;
  }

  const refusal = databaseTargetError("admin:delete-users", {
    url: process.env.DATABASE_URL,
    allowRemoteHost: allowRemoteHostArg(args),
  });
  if (refusal) {
    console.error(refusal);
    return 1;
  }

  // Imported only after the check: the db module connects to DATABASE_URL.
  const { client } = await import("../src/server/db/index");
  const { deleteUsersExcept } = await import("../src/server/dev/delete-users");

  try {
    const host = new URL(process.env.DATABASE_URL!).hostname;
    const report = await deleteUsersExcept(parsed.input);

    console.log(`Database: ${host}`);
    console.log(`Keeping: ${report.keptEmail}`);
    console.log(
      report.deletedEmails.length > 0
        ? `Accounts to delete (${report.deletedEmails.length}):\n${report.deletedEmails.map((e) => `  ${e}`).join("\n")}`
        : "No other accounts.",
    );
    console.log("Rows per table:");
    for (const [table, n] of Object.entries(report.counts)) console.log(`  ${table.padEnd(22)} ${n}`);
    if (report.orphanedAttempts > 0) {
      console.log(`(${report.orphanedAttempts} generation attempts without user or shop are left in place)`);
    }
    console.log(report.applied ? "Deleted." : "Dry run, nothing deleted. Rerun with --yes to delete.");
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
