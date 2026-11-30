// A small CSV writer (RFC 4180) for exports. Every field is quoted and quotes
// are doubled, so commas, quotes and line breaks inside a field are safe.
// Line endings are LF only, as Shopify asks for
// (https://help.shopify.com/en/manual/products/import-export/using-csv); a
// CR or CRLF inside a field becomes LF. No byte order mark: the caller
// encodes the string as UTF-8.

const quote = (field: string) => `"${field.replace(/\r\n?/g, "\n").replaceAll('"', '""')}"`;

export function toCsv(rows: readonly (readonly string[])[]): string {
  return rows.map((row) => `${row.map(quote).join(",")}\n`).join("");
}
