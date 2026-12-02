// A CSV file download: UTF-8 bytes exactly as built (the Shopify export
// routes, for the owner's shop and for the demo shop).
export function csvAttachment(csv: string, filename: string): Response {
  return new Response(new TextEncoder().encode(csv), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      // The file names are ASCII (a slug and a date), so no filename* is needed.
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
