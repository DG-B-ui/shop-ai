import { parseArgs } from "node:util";

// Arguments of `npm run admin:delete-users` (scripts/delete-users.ts).

export interface DeleteUsersArgs {
  // Lowercased: Better Auth stores emails lowercased.
  keepEmail: string;
  // False = dry run (no --yes).
  apply: boolean;
}

export function parseDeleteUsersArgs(
  args: readonly string[],
): { ok: true; input: DeleteUsersArgs } | { ok: false; error: string } {
  let values: { keep?: string; yes?: boolean };
  try {
    ({ values } = parseArgs({
      args: [...args],
      options: {
        keep: { type: "string" },
        yes: { type: "boolean" },
        // Read by the database guard.
        "allow-remote": { type: "string" },
      },
      allowPositionals: false,
      strict: true,
    }));
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }

  const keepEmail = values.keep?.trim().toLowerCase() ?? "";
  if (!keepEmail) return { ok: false, error: "--keep <email> is required: the one account to keep" };
  if (!/^[^\s@]+@[^\s@]+$/.test(keepEmail)) return { ok: false, error: "--keep must be an email address" };

  return { ok: true, input: { keepEmail, apply: values.yes === true } };
}
