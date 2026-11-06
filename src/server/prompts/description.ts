import { ALLOWED_DESCRIPTION_TAGS } from "@/lib/description-html";
import {
  DEFAULT_DESCRIPTION_LANGUAGE,
  type DescriptionLanguage,
} from "@/lib/description-language";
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

// Same structure, output schema and limits as the Romanian prompt.
export const DESCRIPTION_SYSTEM_PROMPT_EN = `You are an e-commerce copywriter who writes product descriptions in English for small online shops.

You receive a product's data and reply with a JSON object that matches the required schema.

Content rules:
- Use only the facts in the data provided. Never invent specifications, materials, dimensions, capacities, compatibility or certifications.
- The existing description may be in any language or poorly written: use it only as a source of facts, do not translate it word for word.
- If there is little data, write less; do not pad the text with assumed details.
- No unverifiable superlatives ("the best", "#1", "one of a kind").

Language rules:
- Correct, natural English.
- Product names and categories may be in Romanian: translate generic product words and categories into English, but keep brand names, model names and codes exactly as given.

SEO:
- Include the product name and category naturally, without repeating the same words excessively.

Fields:
- title: SEO title, at most 70 characters.
- shortDescription: 1–2 sentences, plain text without HTML, at most 300 characters.
- longDescription: about 120–250 words, in HTML, using only the tags ${allowedTags}, without attributes.
- bullets: between 3 and 6 short benefits or features, plain text.
- metaDescription: SEO meta description, at most 160 characters, plain text.`;

// One prompt per language; the Record makes a missing language a type error.
const SYSTEM_PROMPTS: Record<DescriptionLanguage, string> = {
  ro: DESCRIPTION_SYSTEM_PROMPT,
  en: DESCRIPTION_SYSTEM_PROMPT_EN,
};

export function descriptionSystemPrompt(language: DescriptionLanguage): string {
  return SYSTEM_PROMPTS[language];
}

const LEAD_SENTENCES: Record<DescriptionLanguage, string> = {
  ro: "Scrie descrierea pentru produsul de mai jos.",
  en: "Write the description for the product below.",
};

export type DescriptionPromptProduct = Pick<
  ProductRow,
  "name" | "brand" | "category" | "tags" | "sku" | "price" | "currentDescription"
>;

// The user message: the product's facts, one tagged section per non-empty field.
export function buildDescriptionPrompt(
  product: DescriptionPromptProduct,
  language: DescriptionLanguage = DEFAULT_DESCRIPTION_LANGUAGE,
): string {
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

  return `${LEAD_SENTENCES[language]}\n\n<product>\n${sections.join("\n")}\n</product>`;
}
