import { CsvError, parse } from "csv-parse/sync";
import { z } from "zod";
import type { ImportError, ImportResult, Product } from "./types";

// Shopify product CSV importer (docs/PRD.md §7). Pure: no database, file
// system or network. Bad data becomes ImportError entries; nothing throws.

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_PRODUCTS = 1000;
const REQUIRED_COLUMNS = ["Handle", "Title"] as const;

// Fits numeric(10,2): up to 8 integer digits and 2 decimals, dot separator.
const PRICE = /^\d{1,8}(\.\d{1,2})?$/;

function formatCount(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

const MESSAGES = {
  missingColumn: (column: string) => `Lipsește coloana obligatorie „${column}”.`,
  semicolon: "Fișierul folosește „;” ca separator. Exportă CSV-ul cu virgulă.",
  tooLarge: "Fișierul depășește limita de 5 MB.",
  tooManyProducts: (count: number) =>
    `Fișierul conține ${formatCount(count)} produse; limita este de ${formatCount(MAX_PRODUCTS)}.`,
  notUtf8: "Fișierul nu este salvat în format UTF-8.",
  unreadable: "Fișierul CSV nu poate fi citit. Verifică ghilimelele și separatorii.",
  noHandle: "Rândul nu are Handle.",
  invalidPrice: (value: string) =>
    `Preț invalid „${value}”. Folosește un număr cu punct zecimal, de exemplu 49.90.`,
  noTitle: (handle: string) => `Produsul „${handle}” nu are Title pe niciun rând.`,
};

const text = z.string().trim();
const optionalText = text.transform((value) => value || null);

const rowSchema = z.object({
  Handle: text.min(1),
  Title: optionalText,
  "Body (HTML)": optionalText,
  Vendor: optionalText,
  Type: optionalText,
  Tags: text.transform((value) =>
    value
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean),
  ),
  "Option1 Value": optionalText,
  "Variant SKU": optionalText,
  "Variant Price": text
    .refine((value) => value === "" || PRICE.test(value))
    .transform((value) => (value ? normalisePrice(value) : null)),
  "Image Src": optionalText,
});

type ShopifyRow = z.output<typeof rowSchema>;

const EMPTY_ROW = Object.fromEntries(rowSchema.keyof().options.map((key) => [key, ""])) as Record<
  keyof ShopifyRow,
  string
>;

type ParsedRow = {
  row: number;
  data: ShopifyRow;
  raw: Record<string, string>;
  isVariant: boolean;
};

function normalisePrice(value: string): string {
  const [integer, decimals = ""] = value.split(".");
  return `${integer}.${decimals.padEnd(2, "0")}`;
}

function fileError(message: string, row: number | null = null): ImportResult {
  return { products: [], errors: [{ row, message }] };
}

function decode(input: string | Buffer): string | null {
  if (typeof input === "string") return input;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(input);
  } catch {
    return null;
  }
}

export function parseShopifyCsv(input: string | Buffer): ImportResult {
  const bytes = typeof input === "string" ? Buffer.byteLength(input, "utf8") : input.byteLength;
  if (bytes > MAX_BYTES) return fileError(MESSAGES.tooLarge);

  const csv = decode(input);
  if (csv === null) return fileError(MESSAGES.notUtf8);

  let records: string[][];
  try {
    // Arrays, not `columns: true`, so record index + 1 is the spreadsheet row
    // even when a cell spans several lines; blank lines come back as [""].
    records = parse(csv, { bom: true, relax_column_count: true });
  } catch (error) {
    if (error instanceof CsvError) return fileError(MESSAGES.unreadable);
    throw error;
  }

  const header = (records[0] ?? []).map((name) => name.trim());
  if (header.length === 1 && header[0].includes(";")) {
    return fileError(MESSAGES.semicolon, 1);
  }
  const missing = REQUIRED_COLUMNS.filter((column) => !header.includes(column));
  if (missing.length > 0) {
    return {
      products: [],
      errors: missing.map((column) => ({ row: 1, message: MESSAGES.missingColumn(column) })),
    };
  }

  const errors: ImportError[] = [];
  const groups = new Map<string, ParsedRow[]>();

  records.slice(1).forEach((values, index) => {
    const row = index + 2;
    if (values.every((value) => value.trim() === "")) return;

    const raw = Object.fromEntries(header.map((name, i) => [name, values[i] ?? ""]));
    // Optional columns may be absent from the file; validate them as empty.
    const fields = { ...EMPTY_ROW, ...raw };
    let result = rowSchema.safeParse(fields);
    if (!result.success) {
      const handle = fields.Handle.trim();
      if (!handle) {
        errors.push({ row, message: MESSAGES.noHandle });
        return;
      }
      // Only the price can fail here: report it and keep the row without a price.
      errors.push({ row, handle, message: MESSAGES.invalidPrice(fields["Variant Price"].trim()) });
      result = rowSchema.safeParse({ ...fields, "Variant Price": "" });
      if (!result.success) return;
    }

    const data = result.data;
    const isVariant = Boolean(
      data["Option1 Value"] || data["Variant SKU"] || fields["Variant Price"].trim(),
    );
    const group = groups.get(data.Handle) ?? [];
    group.push({ row, data, raw, isVariant });
    groups.set(data.Handle, group);
  });

  if (groups.size > MAX_PRODUCTS) return fileError(MESSAGES.tooManyProducts(groups.size));

  const products: Product[] = [];
  for (const [handle, rows] of groups) {
    const main = rows.find((r) => r.data.Title)?.data;
    if (!main?.Title) {
      errors.push({ row: rows[0].row, handle, message: MESSAGES.noTitle(handle) });
      continue;
    }
    const firstVariant = rows.find((r) => r.isVariant)?.data;

    products.push({
      handle,
      name: main.Title,
      currentDescription: main["Body (HTML)"],
      brand: main.Vendor,
      category: main.Type,
      tags: main.Tags,
      sku: firstVariant?.["Variant SKU"] ?? null,
      price: firstVariant?.["Variant Price"] ?? null,
      imageUrl: rows.find((r) => r.data["Image Src"])?.data["Image Src"] ?? null,
      source: "shopify-csv",
      raw: rows.map((r) => r.raw),
    });
  }

  errors.sort((a, b) => (a.row ?? 0) - (b.row ?? 0));
  return { products, errors };
}
