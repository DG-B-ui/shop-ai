import { parseArgs } from "node:util";

// Arguments of `npm run invite:create` (scripts/create-invite.ts).

export interface InviteArgs {
  maxUses: number;
  expiresAt: Date | null;
  note: string | null;
  code: string | undefined;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const positiveInteger = (value: string | undefined, fallback: number | null): number | null | undefined => {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
};

export function parseInviteArgs(
  args: readonly string[],
  now = new Date(),
): { ok: true; input: InviteArgs } | { ok: false; error: string } {
  let values: Record<string, string | undefined>;
  try {
    ({ values } = parseArgs({
      args: [...args],
      options: {
        note: { type: "string" },
        "max-uses": { type: "string" },
        "expires-days": { type: "string" },
        code: { type: "string" },
        // Read by the database guard.
        "allow-remote": { type: "string" },
      },
      allowPositionals: false,
      strict: true,
    }));
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }

  const maxUses = positiveInteger(values["max-uses"], 1);
  if (maxUses === undefined || maxUses === null) {
    return { ok: false, error: "--max-uses must be a positive integer" };
  }
  const expiresDays = positiveInteger(values["expires-days"], null);
  if (expiresDays === undefined) return { ok: false, error: "--expires-days must be a positive integer" };

  return {
    ok: true,
    input: {
      maxUses,
      expiresAt: expiresDays === null ? null : new Date(now.getTime() + expiresDays * DAY_MS),
      note: values.note?.trim() || null,
      code: values.code,
    },
  };
}
