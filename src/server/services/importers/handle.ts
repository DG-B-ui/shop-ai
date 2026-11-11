// Handles for products imported without a Handle column, Shopify-style:
// lowercase ASCII letters, digits and dashes.

const MAX_LENGTH = 80;
const FALLBACK = "produs";

export function slugify(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, MAX_LENGTH)
    .replace(/^-+|-+$/g, "");
  return slug || FALLBACK;
}

// `base`, or the first of base-2, base-3, … not in `taken`.
export function firstFreeHandle(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}
