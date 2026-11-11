// The price cell of a CSV preview row, for display. A valid price is shown
// from its normalised value ("49.90") in the UI locale's format; an invalid
// one as the owner typed it, so the error message next to it makes sense.
export function formatPreviewPrice(
  row: { price: string | null; priceCell: string },
  locale: string,
): string {
  if (row.price !== null) {
    return new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(row.price));
  }
  return row.priceCell || "—";
}
