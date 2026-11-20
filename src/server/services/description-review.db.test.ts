import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../db/index";
import { productDescriptions, type ProductDescriptionRow, type ProductRow, type ShopRow } from "../db/schema";
import { addDescription, createProduct, createShop } from "../db/test/fixtures";
import {
  approveVersion,
  DescriptionValidationError,
  getVersion,
  listVersions,
  saveEditedVersion,
  unapproveVersion,
  UnchangedEditError,
  VersionNotFoundError,
} from "./description-review";
import { ProductNotFoundError } from "./descriptions";
import { getProduct } from "./products";

// The fields an owner edits, as the client sends them.
function editValues(overrides: Record<string, unknown> = {}) {
  return {
    title: "Cană ceramică albastră",
    shortDescription: "Cană din ceramică albastră de 350 ml.",
    longDescription: "<h2>Cană</h2><p>O cană de <strong>350 ml</strong>.</p>",
    bullets: ["Capacitate 350 ml", "Ceramică", "Lavabilă"],
    metaDescription: "Cană ceramică albastră de 350 ml.",
    ...overrides,
  };
}

// The editable fields of a stored version, exactly as stored.
function storedValues(row: ProductDescriptionRow) {
  return {
    title: row.title,
    shortDescription: row.shortDescription,
    longDescription: row.longDescription,
    bullets: row.bullets,
    metaDescription: row.metaDescription,
  };
}

async function versionsOf(productId: string) {
  return db
    .select()
    .from(productDescriptions)
    .where(eq(productDescriptions.productId, productId))
    .orderBy(asc(productDescriptions.version));
}

async function statusesOf(productId: string) {
  return (await versionsOf(productId)).map((row) => [row.version, row.status]);
}

let shop: ShopRow;
let product: ProductRow;

beforeEach(async () => {
  shop = await createShop();
  product = await createProduct(shop.id);
});

describe("saveEditedVersion", () => {
  it("saves the edit as the next draft version, linked to its parent", async () => {
    const parent = await addDescription(product.id, 1, "draft", { model: "claude-haiku-5-5", language: "en" });

    const saved = await saveEditedVersion({
      shopId: shop.id,
      productId: product.id,
      parentId: parent.id,
      values: editValues(),
    });

    expect(saved).toMatchObject({
      productId: product.id,
      version: 2,
      status: "draft",
      source: "edited",
      parentId: parent.id,
      language: "en",
      model: null,
      ...editValues(),
    });
    const [, row] = await versionsOf(product.id);
    expect(row).toMatchObject({ id: saved.id, source: "edited", parentId: parent.id, inputTokens: null, outputTokens: null });
  });

  it("trims the texts before saving", async () => {
    const parent = await addDescription(product.id, 1);

    const saved = await saveEditedVersion({
      shopId: shop.id,
      productId: product.id,
      parentId: parent.id,
      values: editValues({ title: "  Cană nouă  ", bullets: [" Unu ", "Doi", "Trei "] }),
    });

    expect(saved.title).toBe("Cană nouă");
    expect(saved.bullets).toEqual(["Unu", "Doi", "Trei"]);
  });

  it("can start from an older version: editing v1 while v3 exists saves v4 with parent v1", async () => {
    const v1 = await addDescription(product.id, 1);
    await addDescription(product.id, 2);
    await addDescription(product.id, 3);

    const saved = await saveEditedVersion({ shopId: shop.id, productId: product.id, parentId: v1.id, values: editValues() });

    expect(saved).toMatchObject({ version: 4, parentId: v1.id });
  });

  it("leaves the parent and an approved version untouched", async () => {
    const approved = await addDescription(product.id, 1, "approved");

    await saveEditedVersion({ shopId: shop.id, productId: product.id, parentId: approved.id, values: editValues() });

    const [v1, v2] = await versionsOf(product.id);
    expect(v1).toEqual(approved);
    expect(v2.status).toBe("draft");
  });

  it("sanitizes the long description: disallowed tags and every attribute are removed", async () => {
    const parent = await addDescription(product.id, 1);

    const saved = await saveEditedVersion({
      shopId: shop.id,
      productId: product.id,
      parentId: parent.id,
      values: editValues({
        longDescription:
          '<p class="x" onclick="alert(1)">Text <a href="https://evil.example">link</a></p><script>alert(1)</script><img src=x onerror=alert(1)>',
      }),
    });

    expect(saved.longDescription).toBe("<p>Text link</p>");
  });

  it("normalizes the editor's list markup to the generated shape", async () => {
    const parent = await addDescription(product.id, 1);

    const saved = await saveEditedVersion({
      shopId: shop.id,
      productId: product.id,
      parentId: parent.id,
      values: editValues({ longDescription: "<p>Intro</p><ul><li><p>Unu</p></li><li><p>Doi</p></li></ul><p></p>" }),
    });

    expect(saved.longDescription).toBe("<p>Intro</p><ul><li>Unu</li><li>Doi</li></ul>");
  });

  it("rejects fields over their limits with issue codes and saves nothing", async () => {
    const parent = await addDescription(product.id, 1);

    const error = await saveEditedVersion({
      shopId: shop.id,
      productId: product.id,
      parentId: parent.id,
      values: editValues({ title: "a".repeat(71), metaDescription: "a".repeat(161), bullets: ["Unu", "Doi"] }),
    }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(DescriptionValidationError);
    expect((error as DescriptionValidationError).issues).toEqual({
      title: "tooLong",
      metaDescription: "tooLong",
      bullets: "tooFew",
    });
    expect(await versionsOf(product.id)).toHaveLength(1);
  });

  it("rejects input past the server-only caps", async () => {
    const parent = await addDescription(product.id, 1);

    const error = await saveEditedVersion({
      shopId: shop.id,
      productId: product.id,
      parentId: parent.id,
      values: editValues({ longDescription: `<p>${"a".repeat(20_001)}</p>`, bullets: ["a".repeat(301), "Doi", "Trei"] }),
    }).catch((e: unknown) => e);

    expect((error as DescriptionValidationError).issues).toEqual({ longDescription: "tooLong", "bullets.0": "tooLong" });
  });

  it("rejects a long description with no text left after sanitizing", async () => {
    const parent = await addDescription(product.id, 1);

    const error = await saveEditedVersion({
      shopId: shop.id,
      productId: product.id,
      parentId: parent.id,
      values: editValues({ longDescription: "<script>alert(1)</script><p> </p>" }),
    }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(DescriptionValidationError);
    expect((error as DescriptionValidationError).issues).toEqual({ longDescription: "required" });
    expect(await versionsOf(product.id)).toHaveLength(1);
  });

  it("rejects an edit that changes nothing: the stored values sent back as they are", async () => {
    const parent = await addDescription(product.id, 1, "draft", {
      longDescription: "<h2>Cană</h2><p>O cană de <strong>350 ml</strong>.</p><ul><li>Unu</li><li>Doi</li></ul>",
    });

    await expect(
      saveEditedVersion({ shopId: shop.id, productId: product.id, parentId: parent.id, values: storedValues(parent) }),
    ).rejects.toBeInstanceOf(UnchangedEditError);
    expect(await versionsOf(product.id)).toHaveLength(1);
  });

  it("treats differences that saving would remove as unchanged (spaces, editor list markup)", async () => {
    const parent = await addDescription(product.id, 1, "draft", {
      longDescription: "<p>Text</p><ul><li>Unu</li></ul>",
    });

    await expect(
      saveEditedVersion({
        shopId: shop.id,
        productId: product.id,
        parentId: parent.id,
        values: {
          ...storedValues(parent),
          title: ` ${parent.title} `,
          longDescription: "<p>Text</p><ul><li><p>Unu</p></li></ul>",
        },
      }),
    ).rejects.toBeInstanceOf(UnchangedEditError);
  });

  it("accepts an edit of a single field", async () => {
    const parent = await addDescription(product.id, 1);

    const saved = await saveEditedVersion({
      shopId: shop.id,
      productId: product.id,
      parentId: parent.id,
      values: { ...storedValues(parent), bullets: [...parent.bullets, "Patru"] },
    });

    expect(saved).toMatchObject({ version: 2, bullets: [...parent.bullets, "Patru"], title: parent.title });
  });

  it("throws ProductNotFoundError for another shop's product", async () => {
    const other = await createShop("Alt magazin");
    const otherProduct = await createProduct(other.id);
    const parent = await addDescription(otherProduct.id, 1);

    await expect(
      saveEditedVersion({ shopId: shop.id, productId: otherProduct.id, parentId: parent.id, values: editValues() }),
    ).rejects.toBeInstanceOf(ProductNotFoundError);
    expect(await versionsOf(otherProduct.id)).toHaveLength(1);
  });

  it("throws VersionNotFoundError for a parent from another product of the same shop", async () => {
    const otherProduct = await createProduct(shop.id);
    const foreignParent = await addDescription(otherProduct.id, 1);
    await addDescription(product.id, 1);

    await expect(
      saveEditedVersion({ shopId: shop.id, productId: product.id, parentId: foreignParent.id, values: editValues() }),
    ).rejects.toBeInstanceOf(VersionNotFoundError);
    expect(await versionsOf(product.id)).toHaveLength(1);
  });

  it("throws VersionNotFoundError for an unknown parent", async () => {
    await expect(
      saveEditedVersion({ shopId: shop.id, productId: product.id, parentId: randomUUID(), values: editValues() }),
    ).rejects.toBeInstanceOf(VersionNotFoundError);
  });

  it("numbers concurrent edits without duplicates", async () => {
    const parent = await addDescription(product.id, 1);

    const saved = await Promise.all(
      ["Unu", "Doi", "Trei"].map((title) =>
        saveEditedVersion({ shopId: shop.id, productId: product.id, parentId: parent.id, values: editValues({ title }) }),
      ),
    );

    expect(saved.map((row) => row.version).sort()).toEqual([2, 3, 4]);
  });
});

describe("approveVersion", () => {
  it("approves a draft and records when", async () => {
    const draft = await addDescription(product.id, 1);
    const before = Date.now();

    const result = await approveVersion({ shopId: shop.id, productId: product.id, descriptionId: draft.id });

    expect(result).toMatchObject({ approved: { id: draft.id, status: "approved" }, replacedVersion: null });
    const [row] = await versionsOf(product.id);
    expect(row.status).toBe("approved");
    expect(row.approvedAt!.getTime()).toBeGreaterThanOrEqual(before - 1000);
  });

  it("demotes the previously approved version", async () => {
    await addDescription(product.id, 1, "approved");
    const v2 = await addDescription(product.id, 2);

    const result = await approveVersion({ shopId: shop.id, productId: product.id, descriptionId: v2.id });

    expect(result.replacedVersion).toBe(1);
    expect(await statusesOf(product.id)).toEqual([
      [1, "draft"],
      [2, "approved"],
    ]);
    const [v1] = await versionsOf(product.id);
    expect(v1.approvedAt).toBeNull();
  });

  it("can approve an older version over a newer approved one", async () => {
    const v1 = await addDescription(product.id, 1);
    await addDescription(product.id, 2, "approved");

    await approveVersion({ shopId: shop.id, productId: product.id, descriptionId: v1.id });

    expect(await statusesOf(product.id)).toEqual([
      [1, "approved"],
      [2, "draft"],
    ]);
  });

  it("approves edited versions too", async () => {
    const v1 = await addDescription(product.id, 1);
    const edited = await addDescription(product.id, 2, "draft", { source: "edited", parentId: v1.id, model: null });

    await approveVersion({ shopId: shop.id, productId: product.id, descriptionId: edited.id });

    expect(await statusesOf(product.id)).toEqual([
      [1, "draft"],
      [2, "approved"],
    ]);
  });

  it("is idempotent: approving the approved version changes nothing", async () => {
    const approved = await addDescription(product.id, 1, "approved");

    const result = await approveVersion({ shopId: shop.id, productId: product.id, descriptionId: approved.id });

    expect(result.replacedVersion).toBeNull();
    const [row] = await versionsOf(product.id);
    expect(row.approvedAt).toEqual(approved.approvedAt);
  });

  it("never changes the content of a version", async () => {
    const draft = await addDescription(product.id, 1);

    await approveVersion({ shopId: shop.id, productId: product.id, descriptionId: draft.id });

    const [row] = await versionsOf(product.id);
    expect(storedValues(row)).toEqual(storedValues(draft));
  });

  it("leaves exactly one approved version when two approvals race", async () => {
    await addDescription(product.id, 1, "approved");
    const v2 = await addDescription(product.id, 2);
    const v3 = await addDescription(product.id, 3);

    await Promise.all([
      approveVersion({ shopId: shop.id, productId: product.id, descriptionId: v2.id }),
      approveVersion({ shopId: shop.id, productId: product.id, descriptionId: v3.id }),
    ]);

    const approved = (await versionsOf(product.id)).filter((row) => row.status === "approved");
    expect(approved).toHaveLength(1);
    expect([2, 3]).toContain(approved[0].version);
  });

  it("throws VersionNotFoundError for a version of another product of the same shop", async () => {
    const otherProduct = await createProduct(shop.id);
    const foreign = await addDescription(otherProduct.id, 1);
    await addDescription(product.id, 1, "approved");

    await expect(
      approveVersion({ shopId: shop.id, productId: product.id, descriptionId: foreign.id }),
    ).rejects.toBeInstanceOf(VersionNotFoundError);
    expect(await statusesOf(otherProduct.id)).toEqual([[1, "draft"]]);
    expect(await statusesOf(product.id)).toEqual([[1, "approved"]]);
  });

  it("throws VersionNotFoundError for an unknown version", async () => {
    await expect(
      approveVersion({ shopId: shop.id, productId: product.id, descriptionId: randomUUID() }),
    ).rejects.toBeInstanceOf(VersionNotFoundError);
  });

  it("throws ProductNotFoundError for another shop's product", async () => {
    const other = await createShop("Alt magazin");
    const otherProduct = await createProduct(other.id);
    const draft = await addDescription(otherProduct.id, 1);

    await expect(
      approveVersion({ shopId: shop.id, productId: otherProduct.id, descriptionId: draft.id }),
    ).rejects.toBeInstanceOf(ProductNotFoundError);
    expect(await statusesOf(otherProduct.id)).toEqual([[1, "draft"]]);
  });
});

describe("unapproveVersion", () => {
  it("returns the approved version to draft, so the product is a draft again", async () => {
    await addDescription(product.id, 1);
    await addDescription(product.id, 2, "approved");

    const result = await unapproveVersion({ shopId: shop.id, productId: product.id });

    expect(result).toEqual({ unapprovedVersion: 2 });
    expect(await statusesOf(product.id)).toEqual([
      [1, "draft"],
      [2, "draft"],
    ]);
    const [, v2] = await versionsOf(product.id);
    expect(v2.approvedAt).toBeNull();
    expect((await getProduct({ shopId: shop.id, productId: product.id }))?.status).toBe("draft");
  });

  it("does nothing when no version is approved", async () => {
    await addDescription(product.id, 1);

    expect(await unapproveVersion({ shopId: shop.id, productId: product.id })).toEqual({ unapprovedVersion: null });
    expect(await statusesOf(product.id)).toEqual([[1, "draft"]]);
  });

  it("throws ProductNotFoundError for another shop's product", async () => {
    const other = await createShop("Alt magazin");
    const otherProduct = await createProduct(other.id);
    await addDescription(otherProduct.id, 1, "approved");

    await expect(unapproveVersion({ shopId: shop.id, productId: otherProduct.id })).rejects.toBeInstanceOf(
      ProductNotFoundError,
    );
    expect(await statusesOf(otherProduct.id)).toEqual([[1, "approved"]]);
  });
});

describe("listVersions", () => {
  it("lists the versions newest first, with source, status, model and parent version", async () => {
    const v1 = await addDescription(product.id, 1, "draft", { model: "claude-haiku-5-5" });
    const v2 = await addDescription(product.id, 2, "approved", { model: "claude-haiku-5-5" });
    const v3 = await addDescription(product.id, 3, "draft", { source: "edited", parentId: v1.id, model: null });

    const versions = await listVersions({ shopId: shop.id, productId: product.id });

    expect(versions).toEqual([
      {
        id: v3.id,
        version: 3,
        source: "edited",
        status: "draft",
        model: null,
        parentVersion: 1,
        createdAt: v3.createdAt,
        approvedAt: null,
      },
      {
        id: v2.id,
        version: 2,
        source: "generated",
        status: "approved",
        model: "claude-haiku-5-5",
        parentVersion: null,
        createdAt: v2.createdAt,
        approvedAt: v2.approvedAt,
      },
      {
        id: v1.id,
        version: 1,
        source: "generated",
        status: "draft",
        model: "claude-haiku-5-5",
        parentVersion: null,
        createdAt: v1.createdAt,
        approvedAt: null,
      },
    ]);
  });

  it("returns an empty list for a product without versions", async () => {
    expect(await listVersions({ shopId: shop.id, productId: product.id })).toEqual([]);
  });

  it("never lists another product's versions", async () => {
    const otherProduct = await createProduct(shop.id);
    await addDescription(otherProduct.id, 1);
    await addDescription(product.id, 1);

    expect(await listVersions({ shopId: shop.id, productId: product.id })).toHaveLength(1);
  });

  it("throws ProductNotFoundError for another shop's product", async () => {
    const other = await createShop("Alt magazin");
    const otherProduct = await createProduct(other.id);
    await addDescription(otherProduct.id, 1);

    await expect(listVersions({ shopId: shop.id, productId: otherProduct.id })).rejects.toBeInstanceOf(
      ProductNotFoundError,
    );
  });
});

describe("getVersion", () => {
  it("returns one version as a description DTO, sanitized on read", async () => {
    await addDescription(product.id, 1, "draft", { longDescription: '<p onclick="x()">Unu</p><script>x()</script>' });
    await addDescription(product.id, 2);

    const version = await getVersion({ shopId: shop.id, productId: product.id, version: 1 });

    expect(version).toMatchObject({ version: 1, productId: product.id, longDescription: "<p>Unu</p>" });
  });

  it("returns null for a version that doesn't exist", async () => {
    await addDescription(product.id, 1);

    expect(await getVersion({ shopId: shop.id, productId: product.id, version: 5 })).toBeNull();
  });

  it("returns null for another shop's product", async () => {
    const other = await createShop("Alt magazin");
    const otherProduct = await createProduct(other.id);
    await addDescription(otherProduct.id, 1);

    expect(await getVersion({ shopId: shop.id, productId: otherProduct.id, version: 1 })).toBeNull();
  });
});
