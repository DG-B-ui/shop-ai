// The public demo shop (task 7.5) is read-only: every write service throws
// this for it (assertShopWritable in shops.ts). Kept in its own module so the
// doors can map it without importing the shops service (and its db client).
export class DemoShopReadOnlyError extends Error {
  name = "DemoShopReadOnlyError";
}
