import { z } from "zod";

// Which product field each CSV column fills. Shared by the parser and the
// mapping selects in the import UI.

export const PRODUCT_FIELDS = [
  "handle",
  "name",
  "currentDescription",
  "brand",
  "category",
  "tags",
  "sku",
  "price",
  "imageUrl",
] as const;

export type ProductField = (typeof PRODUCT_FIELDS)[number];

// One entry per CSV column, by position (headers may repeat); null = ignored.
export type ImportMapping = (ProductField | null)[];

export const importMappingSchema = z
  .array(z.enum(PRODUCT_FIELDS).nullable())
  .refine((mapping) => {
    const fields = mappedFields(mapping);
    return new Set(fields).size === fields.length;
  }, "A field can be mapped to one column only");

// Shopify export headers first, then Romanian and English aliases, all in
// normalised form (see normaliseHeader).
const ALIASES: Record<ProductField, string[]> = {
  // "url handle": Shopify's current export; "handle": older exports.
  handle: ["url handle", "handle", "slug"],
  name: ["title", "name", "product name", "nume", "denumire", "denumire produs", "titlu", "produs"],
  currentDescription: ["body (html)", "description", "descriere"],
  brand: ["vendor", "brand", "marca", "producator"],
  category: ["type", "category", "categorie", "tip"],
  tags: ["tags", "etichete"],
  sku: ["variant sku", "sku", "cod", "cod produs", "product code"],
  price: ["variant price", "price", "pret"],
  imageUrl: ["product image url", "image src", "image", "image url", "imagine"],
};

// For matching headers only; cell values are never normalised. NFD splits
// both ş (cedilla) and ș (comma below) into s + a combining mark.
function normaliseHeader(header: string): string {
  return header
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

// Auto-mapping from the headers: each field goes to the first matching column.
export function suggestMapping(headers: string[]): ImportMapping {
  const taken = new Set<ProductField>();
  return headers.map((header) => {
    const normalised = normaliseHeader(header);
    const field = PRODUCT_FIELDS.find(
      (candidate) => !taken.has(candidate) && ALIASES[candidate].includes(normalised),
    );
    if (!field) return null;
    taken.add(field);
    return field;
  });
}

export function mappedFields(mapping: ImportMapping): ProductField[] {
  return mapping.filter((field): field is ProductField => field !== null);
}
