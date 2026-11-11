// Minimum widths for the import preview table columns. The table scrolls
// horizontally inside its box rather than squeezing text columns until they
// wrap letter by letter. Literal class names so Tailwind generates them.
export const PREVIEW_COLUMN_CLASSES = {
  row: "w-16 min-w-16",
  status: "min-w-[120px]",
  handle: "min-w-[200px]",
  name: "min-w-[180px]",
  sku: "min-w-[130px]",
  price: "min-w-[96px] text-right",
  issues: "min-w-[240px]",
} as const;
