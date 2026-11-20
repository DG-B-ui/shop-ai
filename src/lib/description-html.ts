import sanitizeHtml from "sanitize-html";

// The only HTML allowed in a product's long description. The prompt lists the
// same tags, so what Claude is asked for and what we keep cannot drift apart.
export const ALLOWED_DESCRIPTION_TAGS = [
  "p",
  "h2",
  "h3",
  "ul",
  "li",
  "strong",
  "em",
] as const;

// Server-side allowlist: other tags are dropped but their text is kept,
// script/style are dropped with their content, and no attributes survive.
export function sanitizeDescriptionHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [...ALLOWED_DESCRIPTION_TAGS],
    allowedAttributes: {},
    disallowedTagsMode: "discard",
  });
}

// Whether sanitized description HTML still has visible text (not only tags).
export function hasDescriptionText(html: string): boolean {
  return html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim() !== "";
}
