import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../db/index";
import { inviteCodeRedemptions, inviteCodes } from "../db/schema";
import { createUser } from "../db/test/fixtures";
import {
  createInviteCode,
  InviteCodeError,
  InvalidInviteCodeInputError,
  recordRedemption,
  redeemInviteCode,
} from "./invite-codes";

const DAY = 24 * 60 * 60 * 1000;

async function usesOf(code: string): Promise<number> {
  const [row] = await db.select({ uses: inviteCodes.uses }).from(inviteCodes).where(eq(inviteCodes.code, code));
  return row.uses;
}

describe("createInviteCode", () => {
  it("creates a random one-use code that never expires by default", async () => {
    const { invite, created } = await createInviteCode({ note: "Ana" });

    expect(created).toBe(true);
    expect(invite.code).toMatch(/^[0-9A-Z]{10}$/);
    expect(invite).toMatchObject({ note: "Ana", maxUses: 1, uses: 0, expiresAt: null });
  });

  it("stores max uses and expiry", async () => {
    const expiresAt = new Date(Date.now() + 14 * DAY);
    const { invite } = await createInviteCode({ maxUses: 5, expiresAt });

    expect(invite.maxUses).toBe(5);
    expect(invite.expiresAt?.getTime()).toBe(expiresAt.getTime());
  });

  it("stores an explicit code normalized", async () => {
    const { invite } = await createInviteCode({ code: "e2e-invite" });

    expect(invite.code).toBe("E2EINVITE");
  });

  it("returns an existing explicit code unchanged", async () => {
    const first = await createInviteCode({ code: "E2E-INVITE", maxUses: 100 });
    await redeemInviteCode("E2E-INVITE");

    const second = await createInviteCode({ code: "e2e invite", maxUses: 3, note: "other" });

    expect(second.created).toBe(false);
    expect(second.invite).toMatchObject({ id: first.invite.id, maxUses: 100, uses: 1, note: null });
    expect(await db.select().from(inviteCodes)).toHaveLength(1);
  });

  it.each([
    ["a too-short code", { code: "ab" }],
    ["a code with other characters", { code: "ana!2026" }],
    ["zero max uses", { maxUses: 0 }],
    ["a non-integer max uses", { maxUses: 1.5 }],
  ])("rejects %s", async (_reason, input) => {
    await expect(createInviteCode(input)).rejects.toBeInstanceOf(InvalidInviteCodeInputError);
    expect(await db.select().from(inviteCodes)).toHaveLength(0);
  });
});

describe("redeemInviteCode", () => {
  it("uses the code once and returns its id", async () => {
    const { invite } = await createInviteCode({ code: "ANA2026", maxUses: 2 });

    await expect(redeemInviteCode("ANA2026")).resolves.toBe(invite.id);
    expect(await usesOf("ANA2026")).toBe(1);
  });

  it("accepts the code as people type it: lowercase, dashes, spaces", async () => {
    const { invite } = await createInviteCode({});
    const typed = ` ${invite.code.slice(0, 4).toLowerCase()}-${invite.code.slice(4)} `;

    await expect(redeemInviteCode(typed)).resolves.toBe(invite.id);
  });

  it.each([
    ["missing", undefined],
    ["null", null],
    ["blank", "  - "],
    ["not a string", 12345],
  ])("rejects a %s code as required", async (_reason, value) => {
    await expect(redeemInviteCode(value)).rejects.toMatchObject({ reason: "required" });
  });

  it("rejects an unknown code as invalid", async () => {
    await createInviteCode({ code: "ANA2026" });

    const error = await redeemInviteCode("MIHAI2026").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(InviteCodeError);
    expect(error).toMatchObject({ reason: "invalid" });
  });

  it("rejects a used-up code as invalid and leaves it unchanged", async () => {
    await createInviteCode({ code: "ANA2026", maxUses: 1 });
    await redeemInviteCode("ANA2026");

    await expect(redeemInviteCode("ANA2026")).rejects.toMatchObject({ reason: "invalid" });
    expect(await usesOf("ANA2026")).toBe(1);
  });

  it("rejects an expired code as invalid", async () => {
    await createInviteCode({ code: "ANA2026", expiresAt: new Date(Date.now() - 1000) });

    await expect(redeemInviteCode("ANA2026")).rejects.toMatchObject({ reason: "invalid" });
    expect(await usesOf("ANA2026")).toBe(0);
  });

  it("rejects an absurdly long input as invalid without matching it", async () => {
    await expect(redeemInviteCode("A".repeat(10_000))).rejects.toMatchObject({ reason: "invalid" });
  });

  it("lets only one of several concurrent sign-ups take a one-use code", async () => {
    await createInviteCode({ code: "ANA2026", maxUses: 1 });

    const results = await Promise.allSettled(Array.from({ length: 5 }, () => redeemInviteCode("ANA2026")));

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(4);
    expect(await usesOf("ANA2026")).toBe(1);
  });
});

describe("recordRedemption", () => {
  it("links the account to the code it signed up with", async () => {
    const { invite } = await createInviteCode({ code: "ANA2026" });
    const userId = await createUser("ana");

    await recordRedemption({ code: "ana-2026", userId });

    expect(await db.select().from(inviteCodeRedemptions)).toEqual([
      expect.objectContaining({ inviteCodeId: invite.id, userId }),
    ]);
  });

  it("records nothing for an unknown code", async () => {
    const userId = await createUser("ana");

    await recordRedemption({ code: "MIHAI2026", userId });

    expect(await db.select().from(inviteCodeRedemptions)).toHaveLength(0);
  });

  it("deleting the code deletes its redemptions", async () => {
    const { invite } = await createInviteCode({ code: "ANA2026" });
    await recordRedemption({ code: "ANA2026", userId: await createUser("ana") });

    await db.delete(inviteCodes).where(eq(inviteCodes.id, invite.id));

    expect(await db.select().from(inviteCodeRedemptions)).toHaveLength(0);
  });
});
