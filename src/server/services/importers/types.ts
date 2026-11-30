// Internal product type from docs/PRD.md §5–§6. Every importer maps its input
// format to `Product`; nothing after import reads the original columns.

// "shopify-csv": a Shopify product export; "csv": any other product CSV.
export type ProductSource = "shopify-csv" | "csv";

export type Product = {
  handle: string;
  name: string;
  currentDescription: string | null;
  brand: string | null;
  category: string | null;
  tags: string[];
  sku: string | null;
  // Decimal string with two decimals ("49.90"), matching the numeric(10,2)
  // column, which Drizzle reads and writes as a string.
  price: string | null;
  imageUrl: string | null;
  source: ProductSource;
  // The product as Shopify knows it, from a Shopify export only (else null):
  // the handle and the Title cell exactly as in the file (untrimmed). The
  // Shopify CSV export writes these back so it updates, and never renames,
  // the shop's product.
  shopifyHandle: string | null;
  shopifyTitle: string | null;
  // The product's original rows, every column, keyed by header.
  raw: Record<string, string>[];
};
