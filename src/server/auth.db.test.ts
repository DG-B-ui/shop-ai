import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { auth } from "./auth";
import { db } from "./db/index";
import { shops, user } from "./db/schema";

const credentials = {
  name: "Ana Pop",
  email: "ana@example.com",
  password: "parola-sigura",
};

function signUp(body = credentials) {
  return auth.api.signUpEmail({ body });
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
