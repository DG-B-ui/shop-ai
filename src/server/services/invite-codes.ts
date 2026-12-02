import { and, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import {
  generateInviteCode,
  isValidInviteCode,
  MAX_INVITE_CODE_INPUT,
  normalizeInviteCode,
} from "@/lib/invite-code";
import { db } from "../db/index";
import { inviteCodeRedemptions, inviteCodes } from "../db/schema";

// Invite-only sign-up (task 7.5). The Better Auth sign-up hook
// (src/server/auth.ts) redeems a code before the user is created and records
// the redemption after; codes are created with `npm run invite:create`.

export type InviteCodeRow = typeof inviteCodes.$inferSelect;

// Why a sign-up's code was refused. Unknown, expired and used-up codes are all
// "invalid", so the answer reveals nothing about which codes exist.
export type InviteCodeFailure = "required" | "invalid";

export class InviteCodeError extends Error {
  name = "InviteCodeError";

  constructor(readonly reason: InviteCodeFailure) {
    super(reason === "required" ? "An invite code is required" : "The invite code is not valid");
  }
}

// Bad input to createInviteCode (from the script, not from users).
export class InvalidInviteCodeInputError extends Error {
  name = "InvalidInviteCodeInputError";
}

const createInput = z.object({
  code: z.string().optional(),
  note: z.string().trim().min(1).nullish(),
  maxUses: z.number().int().positive().default(1),
  expiresAt: z.date().nullish(),
});

export type CreateInviteCodeInput = z.input<typeof createInput>;

// Creates a code: random, or the given one (normalized). An existing explicit
// code is returned unchanged with created: false, so scripts can rerun.
export async function createInviteCode(
  input: CreateInviteCodeInput,
): Promise<{ invite: InviteCodeRow; created: boolean }> {
  const parsed = createInput.safeParse(input);
  if (!parsed.success) throw new InvalidInviteCodeInputError(z.prettifyError(parsed.error));
  const { note, maxUses, expiresAt } = parsed.data;

  const code = parsed.data.code === undefined ? generateInviteCode() : normalizeInviteCode(parsed.data.code);
  if (!isValidInviteCode(code)) {
    throw new InvalidInviteCodeInputError("A code must be 6–32 letters or digits (dashes and spaces are ignored)");
  }

  const [created] = await db
    .insert(inviteCodes)
    .values({ code, note: note ?? null, maxUses, expiresAt: expiresAt ?? null })
    .onConflictDoNothing({ target: inviteCodes.code })
    .returning();
  if (created) return { invite: created, created: true };

  const [existing] = await db.select().from(inviteCodes).where(eq(inviteCodes.code, code));
  return { invite: existing, created: false };
}

// The normalized code from untrusted input; throws InviteCodeError.
function codeFromInput(input: unknown): string {
  if (typeof input !== "string") throw new InviteCodeError("required");
  if (input.length > MAX_INVITE_CODE_INPUT) throw new InviteCodeError("invalid");
  const code = normalizeInviteCode(input);
  if (code === "") throw new InviteCodeError("required");
  return code;
}

// Uses the code once and returns its id. One conditional UPDATE, so two
// sign-ups can never both take the last use. Throws InviteCodeError.
export async function redeemInviteCode(input: unknown): Promise<string> {
  const code = codeFromInput(input);
  if (!isValidInviteCode(code)) throw new InviteCodeError("invalid");

  const [redeemed] = await db
    .update(inviteCodes)
    .set({ uses: sql`${inviteCodes.uses} + 1` })
    .where(
      and(
        eq(inviteCodes.code, code),
        lt(inviteCodes.uses, inviteCodes.maxUses),
        or(isNull(inviteCodes.expiresAt), gt(inviteCodes.expiresAt, sql`now()`)),
      ),
    )
    .returning({ id: inviteCodes.id });
  if (!redeemed) throw new InviteCodeError("invalid");
  return redeemed.id;
}

// Records which account signed up with the code. Runs after the user exists,
// so it never fails the sign-up: an unknown code (deleted in between) records
// nothing.
export async function recordRedemption({ code, userId }: { code: unknown; userId: string }): Promise<void> {
  if (typeof code !== "string") return;
  const normalized = normalizeInviteCode(code);
  const [invite] = await db
    .select({ id: inviteCodes.id })
    .from(inviteCodes)
    .where(eq(inviteCodes.code, normalized));
  if (!invite) return;
  await db
    .insert(inviteCodeRedemptions)
    .values({ inviteCodeId: invite.id, userId })
    .onConflictDoNothing({ target: inviteCodeRedemptions.userId });
}
