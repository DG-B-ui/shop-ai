// Plain text from description HTML, for places that must never render HTML:
// the long description while it streams (unsanitized model output) and the
// description imported from the CSV (e.g. Shopify's "Body (HTML)"). The
// result is shown as React text, so nothing in it is ever interpreted.

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, name: string) => {
    if (name[0] === "#") {
      const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[name.toLowerCase()] ?? match;
  });
}

const LOOKS_LIKE_HTML = /<[a-z/!]/i;

export function htmlToPlainText(html: string): string {
  // Text without tags (a generic CSV description) keeps its own line breaks.
  if (!LOOKS_LIKE_HTML.test(html)) return html.trim();

  const text = html
    // A tag still being written at the end of a streamed chunk.
    .replace(/<[^>]*$/, "")
    // Line breaks in the HTML source are not line breaks on screen.
    .replace(/\s+/g, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "\n• ")
    .replace(/<\/?(?:ul|ol)\b[^>]*>/gi, "\n")
    .replace(/<\/li\s*>/gi, "")
    .replace(/<\/?(?:p|h[1-6]|div|blockquote)\b[^>]*>/gi, "\n\n")
    .replace(/<[^>]*>/g, "");

  return decodeEntities(text)
    .replace(/[ \t]*\n[ \t]*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
