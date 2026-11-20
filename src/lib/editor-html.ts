// Brings the rich-text editor's HTML to the shape generated descriptions have.
// The editor (Tiptap) wraps every list item's text in a paragraph and writes
// empty paragraphs for blank lines; generated HTML has neither. Run it on
// sanitized HTML: it only removes markup, so it can't add a disallowed tag.

// <li><p>…</p></li> with no other paragraph inside the item.
const SINGLE_PARAGRAPH_ITEM = /<li><p>((?:(?!<\/?p\b)[\s\S])*)<\/p><\/li>/g;
const EMPTY_PARAGRAPH = /<p>(?:\s|&nbsp;|<br\s*\/?>)*<\/p>/g;

export function normalizeEditorHtml(html: string): string {
  return html.replace(SINGLE_PARAGRAPH_ITEM, "<li>$1</li>").replace(EMPTY_PARAGRAPH, "");
}
