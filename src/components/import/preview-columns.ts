// Minimum widths for the import preview table columns. On narrow screens the
// table scrolls horizontally inside its box rather than squeezing columns;
// row errors and warnings are a full-width sub-row (PreviewIssueRow), not a
// column. Literal class names so Tailwind generates them.
export const PREVIEW_COLUMN_CLASSES = {
  row: "w-16 min-w-16",
  status: "min-w-[120px]",
  handle: "min-w-[200px]",
  name: "min-w-[180px]",
  sku: "min-w-[130px]",
  price: "min-w-[96px] text-right",
} as const;

export const PREVIEW_COLUMN_COUNT = Object.keys(PREVIEW_COLUMN_CLASSES).length;
