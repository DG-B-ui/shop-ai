// Internal product type from docs/PRD.md §5–§6. Every importer maps its input
// format to `Product`; nothing after import reads the original columns.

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
  source: "shopify-csv";
  // The product's original rows, every column, keyed by header.
  raw: Record<string, string>[];
};

export type ImportError = {
  // Row as the owner sees it in a spreadsheet (header = row 1); null for
  // errors about the whole file.
  row: number | null;
  handle?: string;
  // Romanian, shown to the shop owner.
  message: string;
};

export type ImportResult = {
  products: Product[];
  errors: ImportError[];
};
