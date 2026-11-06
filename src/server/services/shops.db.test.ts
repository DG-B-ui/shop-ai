import { describe, expect, it } from "vitest";
import { db } from "../db/index";
import { shops, user } from "../db/schema";
import {
  createShopForOwner,
  DEFAULT_SHOP_NAME,
  getShopForOwner,
  getShopForOwnerEmail,
  updateDescriptionLanguage,
} from "./shops";

// Users are inserted directly, so the Better Auth sign-up hook does not run.
async function createUser(id = "user-1") {
  await db
    .insert(user)
    .values({ id, name: "Ana Pop", email: `${id}@example.com` });
  return id;
}

describe("createShopForOwner", () => {
  it("creates a shop for the owner with the given name", async () => {
    const userId = await createUser();

    const shop = await createShopForOwner(userId, "Magazinul Anei");

    expect(shop).toMatchObject({ ownerId: userId, name: "Magazinul Anei" });
    expect(await db.select().from(shops)).toHaveLength(1);
  });

  it("is idempotent: a second call returns the existing shop unchanged", async () => {
    const userId = await createUser();

    const first = await createShopForOwner(userId, "Magazinul Anei");
    const second = await createShopForOwner(userId, "Alt nume");

    expect(second.id).toBe(first.id);
    expect(second.name).toBe("Magazinul Anei");
    expect(await db.select().from(shops)).toHaveLength(1);
  });
});

describe("getShopForOwner", () => {
  it("returns the owner's shop", async () => {
    const userId = await createUser();
    const created = await createShopForOwner(userId, "Magazinul Anei");

    const shop = await getShopForOwner(userId);

    expect(shop?.id).toBe(created.id);
  });

  it("returns null for a user without a shop", async () => {
    const userId = await createUser();

    expect(await getShopForOwner(userId)).toBeNull();
  });
});

describe("getShopForOwnerEmail", () => {
  it("returns the existing shop of the user with that email", async () => {
    const userId = await createUser("ana");
    const created = await createShopForOwner(userId, "Magazinul Anei");

    const shop = await getShopForOwnerEmail("ana@example.com");

    expect(shop?.id).toBe(created.id);
    expect(await db.select().from(shops)).toHaveLength(1);
  });

  it("ignores case and surrounding whitespace in the email", async () => {
    const userId = await createUser("ana");
    const created = await createShopForOwner(userId, "Magazinul Anei");

    const shop = await getShopForOwnerEmail("  Ana@Example.COM ");

    expect(shop?.id).toBe(created.id);
  });

  it("creates the default shop when the user has none", async () => {
    const userId = await createUser("ana");

    const shop = await getShopForOwnerEmail("ana@example.com");

    expect(shop).toMatchObject({ ownerId: userId, name: DEFAULT_SHOP_NAME });
    expect(await db.select().from(shops)).toHaveLength(1);
  });

  it("returns null for an unknown email and creates no shop", async () => {
    await createUser("ana");

    expect(await getShopForOwnerEmail("nimeni@example.com")).toBeNull();
    expect(await db.select().from(shops)).toHaveLength(0);
  });
});

describe("updateDescriptionLanguage", () => {
  it("starts from Romanian for a new shop", async () => {
    const userId = await createUser();

    const shop = await createShopForOwner(userId, "Magazinul Anei");

    expect(shop.descriptionLanguage).toBe("ro");
  });

  it("changes the owner's shop and returns the updated row", async () => {
    const userId = await createUser();
    const created = await createShopForOwner(userId, "Magazinul Anei");

    const updated = await updateDescriptionLanguage(userId, "en");

    expect(updated).toMatchObject({ id: created.id, descriptionLanguage: "en" });
    expect((await getShopForOwner(userId))?.descriptionLanguage).toBe("en");
  });

  it("changes only the owner's shop", async () => {
    const ana = await createUser("ana");
    const ion = await createUser("ion");
    await createShopForOwner(ana, "Magazinul Anei");
    const ionsShop = await createShopForOwner(ion, "Magazinul lui Ion");
    const [demo] = await db.insert(shops).values({ name: "Magazin Demo" }).returning();

    await updateDescriptionLanguage(ana, "en");

    const languages = Object.fromEntries(
      (await db.select().from(shops)).map((shop) => [shop.id, shop.descriptionLanguage]),
    );
    expect(languages[ionsShop.id]).toBe("ro");
    expect(languages[demo.id]).toBe("ro");
    expect((await getShopForOwner(ana))?.descriptionLanguage).toBe("en");
  });

  it("returns null for a user without a shop and changes nothing", async () => {
    const ana = await createUser("ana");
    const ion = await createUser("ion");
    await createShopForOwner(ana, "Magazinul Anei");

    expect(await updateDescriptionLanguage(ion, "en")).toBeNull();
    expect((await db.select().from(shops)).map((shop) => shop.descriptionLanguage)).toEqual([
      "ro",
    ]);
  });
});
