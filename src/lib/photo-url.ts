// Which product image URLs can be sent to Claude as the product photo
// (task 5). Shared by the product page (show the "Use photo" checkbox or not)
// and the description service (fetch the photo or not), so both always agree.

// The dev seed's (db:seed) images are random picsum.photos placeholders that
// have nothing to do with the products: describing them would make the text
// worse, so they count as "no image". The public demo shop (task 7.5) has real
// photos, but as local paths ("/demo/products/…"), which are never sent to
// Claude: the demo is read-only and its descriptions were generated from text.
const PLACEHOLDER_HOSTS = ["picsum.photos"];

function isPlaceholderHost(hostname: string): boolean {
  // A trailing dot is the same host ("picsum.photos." = "picsum.photos").
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return PLACEHOLDER_HOSTS.some((placeholder) => host === placeholder || host.endsWith(`.${placeholder}`));
}

// The URL to use as the product photo, or null when there is none: no URL, a
// value that isn't an http(s) URL, or a placeholder image. Whether the image
// can actually be fetched is only known when the service tries.
export function usablePhotoUrl(imageUrl: string | null | undefined): string | null {
  const value = imageUrl?.trim();
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (isPlaceholderHost(url.hostname)) return null;
  return value;
}
