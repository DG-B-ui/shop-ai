import { ALLOWED_DESCRIPTION_TAGS } from "@/lib/description-html";
import type { ProductRow } from "../db/schema";

// Prompt for generating one product description (docs/phase-1.md).

const allowedTags = ALLOWED_DESCRIPTION_TAGS.map((tag) => `<${tag}>`).join(", ");

// The diacritics rule names the cedilla forms by code point, so this prompt
// never contains them itself.
export const DESCRIPTION_SYSTEM_PROMPT = `Ești un copywriter de e-commerce care scrie descrieri de produs în limba română pentru magazine online mici.

Primești datele unui produs și răspunzi cu un obiect JSON care respectă schema cerută.

Reguli de conținut:
- Folosește doar faptele din datele primite. Nu inventa niciodată specificații, materiale, dimensiuni, capacități, compatibilități sau certificări.
- Descrierea existentă poate fi în orice limbă sau scrisă stângaci: folosește-o doar ca sursă de fapte, nu o traduce cuvânt cu cuvânt.
- Dacă datele sunt puține, scrie mai scurt; nu umple textul cu detalii presupuse.
- Fără superlative neverificabile („cel mai bun", „nr. 1", „unic pe piață").

Reguli de limbă:
- Română corectă, naturală, cu diacritice.
- Folosește ș și ț cu virgulă dedesubt (U+0219, U+021B, majuscule U+0218, U+021A), niciodată variantele cu sedilă (U+015F, U+0163).

SEO:
- Include natural numele produsului și categoria, fără a repeta excesiv aceleași cuvinte.

Câmpuri:
- title: titlu SEO, cel mult 70 de caractere.
- shortDescription: 1–2 propoziții, text simplu fără HTML, cel mult 300 de caractere.
- longDescription: aproximativ 120–250 de cuvinte, în HTML, folosind doar etichetele ${allowedTags}, fără atribute.
- bullets: între 3 și 6 beneficii sau caracteristici scurte, text simplu.
- metaDescription: meta descriere SEO, cel mult 160 de caractere, text simplu.`;

export type DescriptionPromptProduct = Pick<
  ProductRow,
  "name" | "brand" | "category" | "tags" | "sku" | "price" | "currentDescription"
>;

// The user message: the product's facts, one tagged section per non-empty field.
export function buildDescriptionPrompt(product: DescriptionPromptProduct): string {
  const fields: Array<[tag: string, value: string | null]> = [
    ["name", product.name],
    ["brand", product.brand],
    ["category", product.category],
    ["tags", product.tags.join(", ")],
    ["sku", product.sku],
    ["price", product.price],
    ["current_description", product.currentDescription],
  ];

  const sections = fields
    .map(([tag, value]) => [tag, value?.trim() ?? ""] as const)
    .filter(([, value]) => value !== "")
    .map(([tag, value]) => `<${tag}>\n${value}\n</${tag}>`);

  return `Scrie descrierea pentru produsul de mai jos.\n\n<product>\n${sections.join("\n")}\n</product>`;
}
