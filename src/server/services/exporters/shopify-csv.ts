import { sanitizeDescriptionHtml } from "@/lib/description-html";
import { toCsv } from "./csv-writer";

// The Shopify product CSV the export writes: one row per product, updating
// only the description fields of products that already exist in the shop.
// Column names are Shopify's current ones, in the order of its official
// sample (https://help.shopify.com/csv/product_template.csv; see the test).
//
// - Title and URL handle are required for an update and identify the
//   product: both are the shop's own values, from its Shopify export, so the
//   import updates (never renames or creates) the product.
// - No variant-level column (SKU, Price, Option…): columns missing from the
//   file are left as they are
//   (https://help.shopify.com/en/manual/products/import-export/import-products).
export const SHOPIFY_EXPORT_COLUMNS = ["Title", "URL handle", "Description", "SEO title", "SEO description"] as const;

export interface ShopifyExportItem {
  /** The product's handle in Shopify. */
  shopifyHandle: string;
  /** The product's Title exactly as in its Shopify export. */
  shopifyTitle: string;
  /** The approved version's fields. */
  longDescription: string;
  bullets: string[];
  seoTitle: string;
  metaDescription: string;
}

export type ExclusionReason = "unsafeTitle" | "unsafeHandle";

export type ShopifyRowResult = { ok: true; row: string[] } | { ok: false; reason: ExclusionReason };

// A spreadsheet reads a cell starting with one of these as a formula.
const FORMULA_START = /^[=+\-@\t\r]/;
const LEADING_FORMULA_CHARACTERS = /^[=+\-@\t\r\s]+/;
const STARTS_WITH_LETTER_OR_DIGIT = /^[\p{L}\p{N}]/u;

const escapeHtml = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

// Shopify's Description: the long description, then the bullets as a list.
// Since Prompt v2 the long description has no list, so the key points appear
// once. A long description that already has a list (a version from before
// Prompt v2, or an owner's edit: the editor allows lists) is exported as it
// is, so the shop never shows two lists. Decided on the sanitized HTML, and
// sanitized again at the end: the file goes to another system.
export function shopifyDescription(longDescription: string, bullets: readonly string[]): string {
  const body = sanitizeDescriptionHtml(longDescription);
  const hasList = /<ul\b/i.test(body);
  const list =
    bullets.length > 0 && !hasList
      ? `<ul>${bullets.map((bullet) => `<li>${escapeHtml(bullet)}</li>`).join("")}</ul>`
      : "";
  return sanitizeDescriptionHtml(`${body}${list}`);
}

// One product's row, or why it can't be exported safely. The Title is never
// altered (that would rename the product), so a Title that a spreadsheet
// would run as a formula excludes the product; the SEO fields are our own
// text, where such a leading character is never meaningful, so it's removed.
export function toShopifyRow(item: ShopifyExportItem): ShopifyRowResult {
  if (FORMULA_START.test(item.shopifyTitle)) return { ok: false, reason: "unsafeTitle" };
  if (!STARTS_WITH_LETTER_OR_DIGIT.test(item.shopifyHandle)) return { ok: false, reason: "unsafeHandle" };
  return {
    ok: true,
    row: [
      item.shopifyTitle,
      item.shopifyHandle,
      shopifyDescription(item.longDescription, item.bullets),
      item.seoTitle.replace(LEADING_FORMULA_CHARACTERS, ""),
      item.metaDescription.replace(LEADING_FORMULA_CHARACTERS, ""),
    ],
  };
}

export function buildShopifyCsv(rows: readonly string[][]): string {
  return toCsv([[...SHOPIFY_EXPORT_COLUMNS], ...rows]);
}
