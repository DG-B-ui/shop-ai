import { and, desc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { editedDescriptionSchema, editIssues, type EditedDescription, type EditIssues } from "@/lib/description-edit";
import { hasDescriptionText, sanitizeDescriptionHtml } from "@/lib/description-html";
import type { DescriptionSource } from "@/lib/description-source";
import type { DescriptionDto } from "@/lib/generation-events";
import { normalizeEditorHtml } from "@/lib/editor-html";
import { db } from "../db/index";
import { productDescriptions, products, type ProductDescriptionRow } from "../db/schema";
import { ProductNotFoundError, toDescriptionDto } from "./descriptions";
import { assertShopWritable } from "./shops";

// Review of a product's description versions (Task 6): saving an owner's edit
// as a new version, approving and unapproving versions, and the history.
// Versions are immutable; only their approval changes. Every function checks
// that the product belongs to the shop (ProductNotFoundError otherwise) and
// that a version belongs to the product (VersionNotFoundError).

// The version doesn't exist or belongs to another product.
export class VersionNotFoundError extends Error {
  name = "VersionNotFoundError";
}

// The submitted fields are invalid; `issues` are codes the UI translates.
export class DescriptionValidationError extends Error {
  name = "DescriptionValidationError";
  constructor(readonly issues: EditIssues) {
    super(`Invalid description: ${Object.keys(issues).join(", ")}`);
  }
}

// The edit is identical to the version it is based on, once saved.
export class UnchangedEditError extends Error {
  name = "UnchangedEditError";
}

const VERSION_UNIQUE = "product_descriptions_product_id_version_unique";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const isUuid = (value: string) => z.uuid().safeParse(value).success;

// Locks the shop's product row for the rest of the transaction, so approvals
// and edits of one product run one at a time. Throws ProductNotFoundError.
async function lockOwnProduct(tx: Tx, shopId: string, productId: string): Promise<void> {
  const [found] = await tx
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.id, productId), eq(products.shopId, shopId)))
    .for("update");
  if (!found) throw new ProductNotFoundError(`Product ${productId} not found in shop ${shopId}`);
}

async function versionOfProduct(tx: Tx, productId: string, descriptionId: string): Promise<ProductDescriptionRow> {
  const [row] = isUuid(descriptionId)
    ? await tx
        .select()
        .from(productDescriptions)
        .where(and(eq(productDescriptions.id, descriptionId), eq(productDescriptions.productId, productId)))
    : [];
  if (!row) throw new VersionNotFoundError(`Version ${descriptionId} not found for product ${productId}`);
  return row;
}

// The long description as it is stored: sanitized, then brought to the shape
// generated HTML has (normalizing only removes markup).
function storedLongDescription(html: string): string {
  return normalizeEditorHtml(sanitizeDescriptionHtml(html.trim()));
}

// The editable fields as they would be saved, so an edit and its parent compare
// equal when saving would not change anything.
function comparable(values: EditedDescription): string {
  return JSON.stringify([
    values.title.trim(),
    values.shortDescription.trim(),
    storedLongDescription(values.longDescription),
    values.bullets.map((bullet) => bullet.trim()),
    values.metaDescription.trim(),
  ]);
}

function isVersionConflict(error: unknown): boolean {
  const cause = (error as { cause?: { code?: string; constraint_name?: string } } | null)?.cause;
  return cause?.code === "23505" && cause.constraint_name === VERSION_UNIQUE;
}

export interface SaveEditedVersionInput {
  shopId: string;
  productId: string;
  /** The version the edit is based on; any version of the product. */
  parentId: string;
  /** The edited fields as submitted; validated here. */
  values: unknown;
}

// Saves an owner's edit as the product's next version: a draft with source
// "edited" and the parent's language. The parent and every other version stay
// as they are. Throws DescriptionValidationError, UnchangedEditError,
// ProductNotFoundError or VersionNotFoundError.
export async function saveEditedVersion(input: SaveEditedVersionInput): Promise<DescriptionDto> {
  const parsed = editedDescriptionSchema.safeParse(input.values);
  if (!parsed.success) throw new DescriptionValidationError(editIssues(parsed.error));
  const values = parsed.data;

  const longDescription = storedLongDescription(values.longDescription);
  if (!hasDescriptionText(longDescription)) {
    throw new DescriptionValidationError({ longDescription: "required" });
  }

  // Edits and approvals of a product are serialized by the product lock; a
  // generation saved at the same moment can still take the version number,
  // which the unique (product_id, version) rejects: then one retry.
  for (let attempt = 1; ; attempt++) {
    try {
      return await insertEdit(input, values, longDescription);
    } catch (error) {
      if (attempt >= 2 || !isVersionConflict(error)) throw error;
    }
  }
}

async function insertEdit(
  { shopId, productId, parentId }: SaveEditedVersionInput,
  values: EditedDescription,
  longDescription: string,
): Promise<DescriptionDto> {
  return db.transaction(async (tx) => {
    await assertShopWritable(shopId, tx);
    await lockOwnProduct(tx, shopId, productId);
    const parent = await versionOfProduct(tx, productId, parentId);
    if (comparable(values) === comparable(parent)) {
      throw new UnchangedEditError(`The edit of version ${parent.version} changes nothing`);
    }

    const [saved] = await tx
      .insert(productDescriptions)
      .values({
        productId,
        status: "draft",
        version: sql`(select coalesce(max(${productDescriptions.version}), 0) + 1 from ${productDescriptions} where ${productDescriptions.productId} = ${productId})`,
        ...values,
        longDescription,
        language: parent.language,
        source: "edited",
        parentId: parent.id,
        model: null,
        inputTokens: null,
        outputTokens: null,
      })
      .returning();
    return toDescriptionDto(saved);
  });
}

export interface ApproveVersionResult {
  approved: DescriptionDto;
  /** The version that was approved before, now a draft; null if none or the same. */
  replacedVersion: number | null;
}

// Approves one version of the product: the previously approved version (if
// any) goes back to draft in the same transaction, so a product never has two
// (the partial unique index enforces it too). Approving the approved version
// changes nothing. Throws ProductNotFoundError or VersionNotFoundError.
export async function approveVersion({
  shopId,
  productId,
  descriptionId,
}: {
  shopId: string;
  productId: string;
  descriptionId: string;
}): Promise<ApproveVersionResult> {
  return db.transaction(async (tx) => {
    await assertShopWritable(shopId, tx);
    await lockOwnProduct(tx, shopId, productId);
    const target = await versionOfProduct(tx, productId, descriptionId);
    if (target.status === "approved") return { approved: toDescriptionDto(target), replacedVersion: null };

    const [replaced] = await tx
      .update(productDescriptions)
      .set({ status: "draft", approvedAt: null })
      .where(and(eq(productDescriptions.productId, productId), eq(productDescriptions.status, "approved")))
      .returning({ version: productDescriptions.version });
    const [approved] = await tx
      .update(productDescriptions)
      .set({ status: "approved", approvedAt: new Date() })
      .where(and(eq(productDescriptions.id, target.id), eq(productDescriptions.productId, productId)))
      .returning();
    return { approved: toDescriptionDto(approved), replacedVersion: replaced?.version ?? null };
  });
}

// Returns the product's approved version (if any) to draft, so the product is
// a draft again. Throws ProductNotFoundError.
export async function unapproveVersion({
  shopId,
  productId,
}: {
  shopId: string;
  productId: string;
}): Promise<{ unapprovedVersion: number | null }> {
  return db.transaction(async (tx) => {
    await assertShopWritable(shopId, tx);
    await lockOwnProduct(tx, shopId, productId);
    const [unapproved] = await tx
      .update(productDescriptions)
      .set({ status: "draft", approvedAt: null })
      .where(and(eq(productDescriptions.productId, productId), eq(productDescriptions.status, "approved")))
      .returning({ version: productDescriptions.version });
    return { unapprovedVersion: unapproved?.version ?? null };
  });
}

export interface VersionSummary {
  id: string;
  version: number;
  source: DescriptionSource;
  status: "draft" | "approved";
  /** Null for edited versions. */
  model: string | null;
  /** The version an edit was based on. */
  parentVersion: number | null;
  createdAt: Date;
  approvedAt: Date | null;
}

const parent = alias(productDescriptions, "parent");

const ownProduct = (shopId: string, productId: string) =>
  and(eq(products.id, productId), eq(products.shopId, shopId));

// The product's versions for the history list, newest first (no content).
// Throws ProductNotFoundError.
export async function listVersions({
  shopId,
  productId,
}: {
  shopId: string;
  productId: string;
}): Promise<VersionSummary[]> {
  const [[owned], rows] = await Promise.all([
    db.select({ id: products.id }).from(products).where(ownProduct(shopId, productId)),
    db
      .select({
        id: productDescriptions.id,
        version: productDescriptions.version,
        source: productDescriptions.source,
        status: productDescriptions.status,
        model: productDescriptions.model,
        parentVersion: parent.version,
        createdAt: productDescriptions.createdAt,
        approvedAt: productDescriptions.approvedAt,
      })
      .from(productDescriptions)
      .innerJoin(products, eq(products.id, productDescriptions.productId))
      .leftJoin(parent, eq(parent.id, productDescriptions.parentId))
      .where(ownProduct(shopId, productId))
      .orderBy(desc(productDescriptions.version)),
  ]);
  if (!owned) throw new ProductNotFoundError(`Product ${productId} not found in shop ${shopId}`);
  return rows;
}

// One version of the shop's product, or null if either doesn't exist. The long
// description is sanitized again on read, like getProduct, since the page
// renders it as HTML.
export async function getVersion({
  shopId,
  productId,
  version,
}: {
  shopId: string;
  productId: string;
  version: number;
}): Promise<DescriptionDto | null> {
  const [found] = await db
    .select({ description: productDescriptions })
    .from(productDescriptions)
    .innerJoin(products, eq(products.id, productDescriptions.productId))
    .where(and(ownProduct(shopId, productId), eq(productDescriptions.version, version)));
  if (!found) return null;
  return toDescriptionDto({
    ...found.description,
    longDescription: sanitizeDescriptionHtml(found.description.longDescription),
  });
}
