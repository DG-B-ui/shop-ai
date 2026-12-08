// The app's public URL, without a trailing slash: the base for absolute URLs in
// metadata (Open Graph images, canonical and hreflang links). BETTER_AUTH_URL
// already holds it in every environment (the deployed URL on Vercel).
export function siteUrl(): string {
  const url = process.env.BETTER_AUTH_URL?.trim();
  return (url || "http://localhost:3000").replace(/\/+$/, "");
}
