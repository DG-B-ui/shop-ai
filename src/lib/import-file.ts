import { MAX_FILE_BYTES, type ImportErrorCode } from "./import-issues";

// The upload checks done before a file's bytes are read, shared by the import
// page (a picked or dropped file) and the server actions.

// The made-up Shopify export for testers (public/samples/, task 9).
export const SAMPLE_CSV_PATH = "/samples/produse-exemplu.csv";

// A .csv extension is enough (browsers send no type, or an Excel type on
// Windows); without one, the browser must say text/csv.
function looksLikeCsv(name: string, type: string): boolean {
  return /\.csv$/i.test(name) || type === "text/csv";
}

export function checkUploadFile(file: {
  name: string;
  type: string;
  size: number;
}): Extract<ImportErrorCode, "notCsv" | "tooLarge"> | null {
  if (!looksLikeCsv(file.name, file.type)) return "notCsv";
  if (file.size > MAX_FILE_BYTES) return "tooLarge";
  return null;
}
