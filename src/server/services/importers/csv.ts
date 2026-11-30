import { CsvError, parse } from "csv-parse/sync";
import { z } from "zod";
import {
  MAX_FILE_BYTES,
  MAX_FILE_MB,
  MAX_ROWS,
  type ImportErrorCode,
  type ImportIssue,
} from "@/lib/import-issues";
import {
  importMappingSchema,
  mappedFields,
  PRODUCT_FIELDS,
  suggestMapping,
  type ImportMapping,
  type ProductField,
} from "@/lib/import-mapping";
import { firstFreeHandle, slugify } from "./handle";
import type { Product, ProductSource } from "./types";

// Product CSV importer (docs/PRD.md §7): Shopify exports and generic product
// CSVs, comma or semicolon separated, UTF-8 (with or without BOM) or
// windows-1250. Pure: no database, file system or network. Bad data becomes
// issues with codes; nothing throws.

type ErrorIssue = ImportIssue<ImportErrorCode>;

export type ParsedRow = {
  // Spreadsheet row of the product's first line.
  row: number;
  // null when the row has errors.
  product: Product | null;
  // The slug the handle was generated from when the file has no Handle
  // column; null when the handle comes from the file.
  generatedHandleBase: string | null;
  // Raw cells shown in the preview, also for rows with errors.
  cells: { name: string; sku: string; price: string };
  errors: ErrorIssue[];
};

export type ParsedCsv = {
  headers: string[];
  mapping: ImportMapping;
  mappedFields: ProductField[];
  source: ProductSource;
  fileErrors: ErrorIssue[];
  rows: ParsedRow[];
};

type Cells = Record<ProductField, string>;

type Line = {
  row: number;
  cells: Cells;
  raw: Record<string, string>;
};

const UTF8_BOM = [0xef, 0xbb, 0xbf];

// Fits numeric(10,2): up to 8 integer digits and 2 decimals, dot or comma.
const PRICE = /^\d{1,8}([.,]\d{1,2})?$/;

const optionalText = z.string().transform((value) => value || null);

// Codes as messages: each issue maps straight to an ImportIssue.
const productFieldsSchema = z.object({
  name: z.string().min(1, "nameRequired"),
  currentDescription: optionalText,
  brand: optionalText,
  category: optionalText,
  tags: z.string().transform((value) =>
    value
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean),
  ),
  sku: optionalText,
  price: z
    .string()
    .refine((value) => value === "" || PRICE.test(value), "invalidPrice")
    .transform((value) => (value ? normalisePrice(value) : null)),
  imageUrl: optionalText,
});

function normalisePrice(value: string): string {
  const [integer, decimals = ""] = value.replace(",", ".").split(".");
  return `${integer}.${decimals.padEnd(2, "0")}`;
}

function decode(bytes: Uint8Array): string {
  const hasBom = UTF8_BOM.every((byte, i) => bytes[i] === byte);
  const body = hasBom ? bytes.subarray(UTF8_BOM.length) : bytes;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(body);
  } catch {
    // Older Romanian Excel exports. Decoded as-is: ş/ţ (cedilla) stay ş/ţ.
    return new TextDecoder("windows-1250").decode(body);
  }
}

// The separator that occurs more often in the header line, outside quotes.
function detectDelimiter(text: string): "," | ";" {
  let inQuotes = false;
  let commas = 0;
  let semicolons = 0;
  for (const char of text) {
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (char === "\n" || char === "\r") break;
      if (char === ",") commas++;
      else if (char === ";") semicolons++;
    }
  }
  return semicolons > commas ? ";" : ",";
}

function isBlank(values: string[]): boolean {
  return values.every((value) => value.trim() === "");
}

export function parseProductCsv(bytes: Uint8Array, requestedMapping?: ImportMapping): ParsedCsv {
  const fail = (fileError: ErrorIssue, headers: string[] = [], mapping: ImportMapping = []): ParsedCsv => ({
    headers,
    mapping,
    mappedFields: mappedFields(mapping),
    source: "csv",
    fileErrors: [fileError],
    rows: [],
  });

  if (bytes.byteLength > MAX_FILE_BYTES) {
    return fail({ code: "tooLarge", row: null, limit: MAX_FILE_MB });
  }
  const text = decode(bytes);
  if (text.trim() === "") return fail({ code: "empty", row: null });

  let records: string[][];
  try {
    // Arrays, not `columns: true`, so record index + 1 is the spreadsheet row
    // even when a cell spans several lines; blank lines come back as [""].
    records = parse(text, { delimiter: detectDelimiter(text), relax_column_count: true });
  } catch (error) {
    if (error instanceof CsvError) return fail({ code: "unreadable", row: null });
    throw error;
  }

  const headers = (records[0] ?? []).map((header) => header.trim());
  const suggested = suggestMapping(headers);
  const dataLines = records
    .slice(1)
    .map((values, index) => ({ row: index + 2, values }))
    .filter(({ values }) => !isBlank(values));
  if (dataLines.length > MAX_ROWS) {
    return fail(
      { code: "tooManyRows", row: null, value: String(dataLines.length), limit: MAX_ROWS },
      headers,
      suggested,
    );
  }

  let mapping = suggested;
  if (requestedMapping) {
    const valid =
      requestedMapping.length === headers.length &&
      importMappingSchema.safeParse(requestedMapping).success;
    if (!valid) return fail({ code: "invalidMapping", row: null }, headers, suggested);
    mapping = requestedMapping;
  }
  if (!mapping.includes("name")) {
    return fail({ code: "nameNotMapped", row: 1 }, headers, mapping);
  }

  const lines: Line[] = dataLines.map(({ row, values }) => ({
    row,
    cells: Object.fromEntries(
      PRODUCT_FIELDS.map((field) => {
        const column = mapping.indexOf(field);
        return [field, column === -1 ? "" : (values[column] ?? "").trim()];
      }),
    ) as Cells,
    raw: Object.fromEntries(headers.map((header, i) => [header, values[i] ?? ""])),
  }));

  // A Shopify export: Title plus the handle column, by its current name
  // ("URL handle") or the older one ("Handle").
  const source: ProductSource =
    headers.includes("Title") && (headers.includes("URL handle") || headers.includes("Handle"))
      ? "shopify-csv"
      : "csv";
  const hasHandleColumn = mapping.includes("handle");
  const rows: ParsedRow[] = [];

  // Collapse first, validate after: Shopify variant and image rows share the
  // product's Handle and leave Title empty, so they are only checked as part
  // of their product. Without a Handle column every line is a product.
  const groups: Line[][] = [];
  if (hasHandleColumn) {
    const byHandle = new Map<string, Line[]>();
    for (const line of lines) {
      const handle = line.cells.handle;
      if (!handle) {
        rows.push(errorRow(line, line.cells, [{ code: "handleRequired", row: line.row }]));
        continue;
      }
      const group = byHandle.get(handle);
      if (group) {
        group.push(line);
      } else {
        const created = [line];
        byHandle.set(handle, created);
        groups.push(created);
      }
    }
  } else {
    groups.push(...lines.map((line) => [line]));
  }

  const skus = new Set<string>();
  const generatedHandles = new Set<string>();

  for (const group of groups) {
    const first = group[0];
    // Product data from the first line with a name; SKU and price from the
    // first variant line (one with a SKU or a price); the first image.
    const main = group.find((line) => line.cells.name) ?? first;
    const variant = group.find((line) => line.cells.sku || line.cells.price) ?? main;
    const fields = {
      name: main.cells.name,
      currentDescription: main.cells.currentDescription,
      brand: main.cells.brand,
      category: main.cells.category,
      tags: main.cells.tags,
      sku: variant.cells.sku,
      price: variant.cells.price,
      imageUrl: group.find((line) => line.cells.imageUrl)?.cells.imageUrl ?? "",
    };

    const result = productFieldsSchema.safeParse(fields);
    if (!result.success) {
      const errors = result.error.issues.map((issue): ErrorIssue => {
        const code = issue.message as ImportErrorCode;
        return code === "invalidPrice"
          ? { code, row: first.row, value: fields.price }
          : { code, row: first.row };
      });
      rows.push(errorRow(first, fields, errors));
      continue;
    }

    const data = result.data;
    if (data.sku !== null) {
      if (skus.has(data.sku)) {
        rows.push(errorRow(first, fields, [{ code: "duplicateSku", row: first.row, value: data.sku }]));
        continue;
      }
      skus.add(data.sku);
    }

    let handle = first.cells.handle;
    let generatedHandleBase: string | null = null;
    if (!hasHandleColumn) {
      generatedHandleBase = slugify(data.name);
      handle = firstFreeHandle(generatedHandleBase, generatedHandles);
      generatedHandles.add(handle);
    }

    rows.push({
      row: first.row,
      product: {
        handle,
        ...data,
        source,
        ...shopifyIdentity(source, first, main),
        raw: group.map((line) => line.raw),
      },
      generatedHandleBase,
      cells: previewCells(fields),
      errors: [],
    });
  }

  rows.sort((a, b) => a.row - b.row);
  return { headers, mapping, mappedFields: mappedFields(mapping), source, fileErrors: [], rows };
}

// The handle and Title cells exactly as a Shopify export has them, read by
// header name (current "URL handle" or older "Handle"), whatever the mapping.
function shopifyIdentity(
  source: ProductSource,
  first: Line,
  main: Line,
): { shopifyHandle: string | null; shopifyTitle: string | null } {
  if (source !== "shopify-csv") return { shopifyHandle: null, shopifyTitle: null };
  const handle = first.raw["URL handle"] || first.raw["Handle"] || "";
  const title = main.raw["Title"] ?? "";
  return { shopifyHandle: handle || null, shopifyTitle: title || null };
}

function previewCells(fields: { name: string; sku: string; price: string }): ParsedRow["cells"] {
  return { name: fields.name, sku: fields.sku, price: fields.price };
}

function errorRow(
  line: Line,
  fields: { name: string; sku: string; price: string },
  errors: ErrorIssue[],
): ParsedRow {
  return { row: line.row, product: null, generatedHandleBase: null, cells: previewCells(fields), errors };
}
