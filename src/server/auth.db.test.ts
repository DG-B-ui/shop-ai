import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { auth } from "./auth";
import { db } from "./db/index";
import { inviteCodeRedemptions, inviteCodes, shops, user } from "./db/schema";
import { createInviteCode } from "./services/invite-codes";

const credentials = {
  name: "Ana Pop",
  email: "ana@example.com",
  password: "parola-sigura",
};

// Sign-up is invite-only: every test gets a code with uses to spare, and
// signUp() sends it unless the body says otherwise.
const TEST_INVITE_CODE = "TESTINVITE";

beforeEach(async () => {
  await createInviteCode({ code: TEST_INVITE_CODE, maxUses: 100 });
});

function signUp(body: typeof credentials & { inviteCode?: unknown } = credentials) {
  return auth.api.signUpEmail({ body: { inviteCode: TEST_INVITE_CODE, ...body } });
}

async function usesOf(code: string): Promise<number> {
  const [row] = await db.select({ uses: inviteCodes.uses }).from(inviteCodes).where(eq(inviteCodes.code, code));
  return row.uses;
}

describe("sign-up", () => {
  it("creates one user and exactly one shop owned by them", async () => {
    const { user: created } = await signUp();

    const users = await db.select().from(user);
    const allShops = await db.select().from(shops);
    expect(users).toHaveLength(1);
    expect(users[0].id).toBe(created.id);
    expect(allShops).toHaveLength(1);
    expect(allShops[0]).toMatchObject({
      ownerId: created.id,
      name: "Magazinul meu",
    });
  });

  it("rejects the same email twice and creates no second shop", async () => {
    await signUp();

    await expect(signUp()).rejects.toMatchObject({
      body: { code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" },
    });
    expect(await db.select().from(user)).toHaveLength(1);
    expect(await db.select().from(shops)).toHaveLength(1);
  });
});

describe("sign-up invite code", () => {
  it("rejects a sign-up without a code and creates no user or shop", async () => {
    await expect(signUp({ ...credentials, inviteCode: undefined })).rejects.toMatchObject({
      statusCode: 400,
      body: { code: "INVITE_CODE_REQUIRED" },
    });
    expect(await db.select().from(user)).toHaveLength(0);
    expect(await db.select().from(shops)).toHaveLength(0);
  });

  it("rejects a blank code as missing", async () => {
    await expect(signUp({ ...credentials, inviteCode: "   " })).rejects.toMatchObject({
      body: { code: "INVITE_CODE_REQUIRED" },
    });
  });

  it("rejects an unknown code and creates no user or shop", async () => {
    await expect(signUp({ ...credentials, inviteCode: "NOSUCHCODE" })).rejects.toMatchObject({
      statusCode: 400,
      body: { code: "INVITE_CODE_INVALID" },
    });
    expect(await db.select().from(user)).toHaveLength(0);
    expect(await db.select().from(shops)).toHaveLength(0);
  });

  it("uses the code and records which account used it", async () => {
    const { invite } = await createInviteCode({ code: "ANA2026" });

    const { user: created } = await signUp({ ...credentials, inviteCode: "ana-2026" });

    expect(await usesOf("ANA2026")).toBe(1);
    expect(await db.select().from(inviteCodeRedemptions)).toEqual([
      expect.objectContaining({ inviteCodeId: invite.id, userId: created.id }),
    ]);
    expect(await db.select().from(shops)).toEqual([expect.objectContaining({ ownerId: created.id })]);
  });

  it("rejects a used-up code for the next account", async () => {
    await createInviteCode({ code: "ANA2026", maxUses: 1 });
    await signUp({ ...credentials, inviteCode: "ANA2026" });

    await expect(
      signUp({ ...credentials, email: "mihai@example.com", inviteCode: "ANA2026" }),
    ).rejects.toMatchObject({ body: { code: "INVITE_CODE_INVALID" } });
    expect(await db.select().from(user)).toHaveLength(1);
  });

  it("rejects an expired code", async () => {
    await createInviteCode({ code: "ANA2026", expiresAt: new Date(Date.now() - 1000) });

    await expect(signUp({ ...credentials, inviteCode: "ANA2026" })).rejects.toMatchObject({
      body: { code: "INVITE_CODE_INVALID" },
    });
  });

  it("does not use up a code when the email is already taken", async () => {
    await signUp();
    await createInviteCode({ code: "ANA2026", maxUses: 1 });

    await expect(signUp({ ...credentials, inviteCode: "ANA2026" })).rejects.toMatchObject({
      body: { code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" },
    });
    expect(await usesOf("ANA2026")).toBe(0);
  });

  it("does not store the code on the user", async () => {
    const { user: created } = await signUp();

    expect(Object.keys(created)).not.toContain("inviteCode");
  });
});

describe("sign-in", () => {
  it("rejects a wrong password", async () => {
    await signUp();

    await expect(
      auth.api.signInEmail({
        body: { email: credentials.email, password: "parola-gresita" },
      }),
    ).rejects.toMatchObject({ body: { code: "INVALID_EMAIL_OR_PASSWORD" } });
  });

  it("returns a session for the correct password", async () => {
    const { user: created } = await signUp();

    const result = await auth.api.signInEmail({
      body: { email: credentials.email, password: credentials.password },
    });

    expect(result.user.id).toBe(created.id);
    expect(result.token).toEqual(expect.any(String));
  });
});

describe("deleting a user", () => {
  it("deletes their shop", async () => {
    const { user: created } = await signUp();

    await db.delete(user).where(eq(user.id, created.id));

    expect(await db.select().from(shops)).toHaveLength(0);
  });

  it("leaves an ownerless shop untouched", async () => {
    const [demo] = await db
      .insert(shops)
      .values({ name: "Magazin Demo" })
      .returning();

    const { user: created } = await signUp();
    await db.delete(user).where(eq(user.id, created.id));

    expect(await db.select().from(shops)).toEqual([demo]);
  });
});
