// Limits and issue codes of the CSV import, shared by the server (parser,
// service, actions) and the client (upload checks, translated messages).
// Issues carry codes, never text: the UI translates them through
// `CsvImport.errors.<code>` / `CsvImport.warnings.<code>` (messages/*.json).

export const MAX_FILE_MB = 2;
export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
// Non-blank data rows, before Shopify variant rows are collapsed.
export const MAX_ROWS = 1000;

export const IMPORT_ERROR_CODES = [
  // File-level (parser).
  "tooLarge",
  "empty",
  "unreadable",
  "tooManyRows",
  "invalidMapping",
  "nameNotMapped",
  // Row-level (parser).
  "nameRequired",
  "handleRequired",
  "invalidPrice",
  "duplicateSku",
  // Row-level (service, against the shop's products).
  "matchConflict",
  "duplicateMatch",
  // Request-level (server actions).
  "noShop",
  "noFile",
  "notCsv",
  "conflict",
  // The shop is the public read-only demo shop (task 7.5).
  "readOnly",
] as const;

export const IMPORT_WARNING_CODES = ["noMatchKey", "rowNoMatchKey"] as const;

export type ImportErrorCode = (typeof IMPORT_ERROR_CODES)[number];
export type ImportWarningCode = (typeof IMPORT_WARNING_CODES)[number];

export type ImportIssue<Code extends string = ImportErrorCode | ImportWarningCode> = {
  code: Code;
  // Row as the owner sees it in a spreadsheet (header = row 1); null for the
  // whole file.
  row: number | null;
  // The offending cell, e.g. the invalid price.
  value?: string;
  limit?: number;
};
