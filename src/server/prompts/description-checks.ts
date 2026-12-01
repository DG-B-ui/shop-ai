import type { DescriptionLanguage } from "@/lib/description-language";
import type { DescriptionOutput } from "@/lib/description-output";
import { htmlToPlainText } from "@/lib/description-text";

// Automatic checks for the problems Prompt v2 targets (docs/phase-1.md,
// task 6b), plus talk about the product photo (task 5), run by `npm run ai:measure` on every output so prompt versions
// are compared the same way. Heuristics that flag, never fix: nothing here
// runs in the generation path. Grammar (problem 7) and whether a claim is
// actually in the data (the rest of problem 4) need a human reader.

export type CheckId =
  | "priceOrSku"
  | "sourceMention"
  | "shopFiller"
  | "instructionHint"
  | "addressForm"
  | "categoryInTitle"
  | "bulletsRepeated"
  | "nameRepeated"
  | "cedilla"
  | "photoMention";

// The task 6b problem each check is about (null: not one of the nine).
export const CHECK_PROBLEMS: Record<CheckId, number | null> = {
  priceOrSku: 1,
  sourceMention: 2,
  shopFiller: 3,
  instructionHint: 4,
  addressForm: 5,
  categoryInTitle: 6,
  bulletsRepeated: 8,
  nameRepeated: 9,
  cedilla: null,
  photoMention: null,
};

export type CheckField = keyof DescriptionOutput;

export interface CheckFlag {
  id: CheckId;
  problem: number | null;
  field: CheckField;
  /** What matched, for the report. */
  detail: string;
}

/** The product facts the checks compare against. */
export interface CheckFacts {
  name: string;
  category: string | null;
  sku: string | null;
  /** Numeric string, e.g. "21.90". */
  price: string | null;
}

const FIELDS: CheckField[] = ["title", "shortDescription", "longDescription", "bullets", "metaDescription"];

// Lower case, without diacritics (so ș/ş/s all compare equal), single spaces.
function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// `term` as a whole word (not inside a longer word or number).
const wholeWord = (term: string) => new RegExp(`(?<![\\p{L}\\p{N}])${term}(?![\\p{L}\\p{N}])`, "u");

const phrasePatterns = (phrases: string[]) =>
  phrases.map((phrase) => [phrase, wholeWord(escapeRegExp(phrase))] as const);
const firstMatch = (patterns: ReadonlyArray<readonly [string, RegExp]>, text: string) =>
  patterns.find(([, pattern]) => pattern.test(text))?.[0];

const count = (haystack: string, needle: string) => (needle === "" ? 0 : haystack.split(needle).length - 1);

// Phrases, written without diacritics (compared with normalized text) and
// matched as whole words, never inside a longer word ("retur" in "șireturi"),
// so each list names the inflected forms it means.
const SOURCE_MENTIONS = [
  "din descriere",
  "din descrierea",
  "descrierea existenta",
  "descrierea mentioneaza",
  "descrierea produsului",
  "conform descrierii",
  "conform informatiilor",
  "potrivit descrierii",
  "este descris ca",
  "este descrisa ca",
  "informatiile furnizate",
  "datele primite",
  "according to the description",
  "the product description",
  "is described as",
  "based on the information",
  "the description says",
];

const SHOP_FILLER = [
  "multumim",
  "recomandam",
  "contacteaza-ne",
  "contactati-ne",
  "ne poti contacta",
  "ne puteti contacta",
  "sa ne contactati",
  "sa ne contactezi",
  "livrare",
  "livrarea",
  "in stoc",
  "garantie",
  "garantia",
  "retur",
  "returul",
  "comanda acum",
  "comandati acum",
  "thank you",
  "thanks for",
  "contact us",
  "delivery",
  "shipping",
  "in stock",
  "warranty",
  "order now",
];

// Talk about the photo instead of the product (task 5, photo rule 5), per
// language: "imagine" is a Romanian noun but an ordinary English verb. The
// single words catch what the vision measurement found without a "shows"
// around them ("Pentru că fotografia nu oferă…"); as whole words,
// "imaginativ", "fotograf" or "photography" don't count.
const PHOTO_MENTIONS: Record<DescriptionLanguage, string[]> = {
  ro: ["fotografia", "fotografie", "imaginea", "imagine", "in poza", "ca in poza", "poza arata", "se vede in"],
  en: [
    "photo",
    "image",
    "pictured",
    "as shown",
    "as seen in",
    "in the picture",
    "the picture shows",
  ],
};

const INSTRUCTION_HINTS = [
  "instructiunile producatorului",
  "furnizate de producator",
  "specificatiile producatorului",
  "mod de utilizare",
  "cum se foloseste",
  "aplica o cantitate",
  "aplicati o cantitate",
  "consulta ambalajul",
  "consultati ambalajul",
  "instructiunile de pe",
  "consulta eticheta",
  "consultati eticheta",
  "citeste eticheta",
  "verifica eticheta",
  "manufacturer's instructions",
  "manufacturer instructions",
  "check the label",
  "read the label",
];

const PHRASE_CHECKS = [
  ["sourceMention", phrasePatterns(SOURCE_MENTIONS)],
  ["shopFiller", phrasePatterns(SHOP_FILLER)],
  ["instructionHint", phrasePatterns(INSTRUCTION_HINTS)],
] as const;
const PHOTO_PATTERNS = {
  ro: phrasePatterns(PHOTO_MENTIONS.ro),
  en: phrasePatterns(PHOTO_MENTIONS.en),
} satisfies Record<DescriptionLanguage, unknown>;

// The formal form of address, matched in lower-case text with diacritics
// (comma-below forms), so the future-tense "va" never counts as "vă".
const FORMAL_ADDRESS =
  /(?<!\p{L})(dumneavoastră|dvs|vă|vi|voi|vostru|voastră|voștri|voastre|aveți|puteți|sunteți|veți)(?!\p{L})/u;

// Second-person plural verbs ("aplicați", "descoperiți", "simțiți"): a word
// ending in -ați/-eți/-iți/-âți, minus common plural nouns and participles
// with that ending. Not -ăți: those are nouns ("calități", "proprietăți").
// A hint, not proof: plural participles ("destinați") can still match.
const FORMAL_VERB = /(?<!\p{L})(\p{L}{2,}(?:ați|eți|iți|âți))(?!\p{L})/gu;
const PLURAL_NOUNS_IN_TI = new Set([
  "bărbați",
  "frați",
  "băieți",
  "soldați",
  "candidați",
  "delegați",
  "poeți",
  "atleți",
  "magnați",
  "împărați",
  "aflați",
]);

function formalAddress(text: string): string | null {
  const lower = text.toLowerCase().replace(/ş/g, "ș").replace(/ţ/g, "ț");
  const word = FORMAL_ADDRESS.exec(lower)?.[1];
  if (word) return word;
  for (const [, verb] of lower.matchAll(FORMAL_VERB)) {
    if (!PLURAL_NOUNS_IN_TI.has(verb)) return verb;
  }
  return null;
}

const FEATURES_HEADING = /<h[23][^>]*>[^<]*(caracteristic|key features|features)[^<]*<\/h[23]>/i;

// Lists come from the bullets field; a bullet this short is too generic to
// count as repeated.
const MIN_REPEATED_BULLET = 12;

export function checkDescription(
  output: DescriptionOutput,
  facts: CheckFacts,
  language: DescriptionLanguage,
): CheckFlag[] {
  const flags: CheckFlag[] = [];
  const flag = (id: CheckId, field: CheckField, detail: string) => {
    if (!flags.some((existing) => existing.id === id && existing.field === field)) {
      flags.push({ id, problem: CHECK_PROBLEMS[id], field, detail });
    }
  };

  const plain: Record<CheckField, string> = {
    title: output.title,
    shortDescription: output.shortDescription,
    longDescription: htmlToPlainText(output.longDescription),
    bullets: output.bullets.join("\n"),
    metaDescription: output.metaDescription,
  };
  const normalized = Object.fromEntries(FIELDS.map((field) => [field, normalize(plain[field])])) as Record<
    CheckField,
    string
  >;

  const sku = facts.sku?.trim() ? wholeWord(escapeRegExp(normalize(facts.sku))) : null;
  const [whole, cents] = facts.price?.split(".") ?? [];
  const price = whole ? wholeWord(`${whole}[.,]${cents ?? "00"}`) : null;
  const currency = /\d\s*(lei|ron)(?![\p{L}])/u;
  const name = normalize(facts.name);

  for (const field of FIELDS) {
    const text = normalized[field];
    const raw = plain[field];

    if (sku?.test(text)) flag("priceOrSku", field, `SKU ${facts.sku}`);
    if (price?.test(text)) flag("priceOrSku", field, `price ${facts.price}`);
    if (currency.test(text)) flag("priceOrSku", field, "amount in lei/RON");

    for (const [id, patterns] of PHRASE_CHECKS) {
      const found = firstMatch(patterns, text);
      if (found) flag(id, field, `"${found}"`);
    }

    if (language === "ro") {
      const formal = formalAddress(raw);
      if (formal) flag("addressForm", field, `formal "${formal}"`);
    }

    const photo = firstMatch(PHOTO_PATTERNS[language], text);
    if (photo) flag("photoMention", field, `"${photo}"`);

    const cedilla = /[şţŞŢ]/.exec(raw);
    if (cedilla) flag("cedilla", field, `"${cedilla[0]}"`);
  }

  // Problem 6: the category or a separator in the title.
  const category = facts.category ? normalize(facts.category) : "";
  if (category && normalized.title.includes(category)) flag("categoryInTitle", "title", `category "${facts.category}"`);
  if (/\s[|–—-]\s|\|/.test(output.title)) flag("categoryInTitle", "title", "separator");

  // Problem 8: a list or a key-features section, or a bullet repeated.
  if (/<(ul|ol|li)\b/i.test(output.longDescription)) flag("bulletsRepeated", "longDescription", "list");
  if (FEATURES_HEADING.test(output.longDescription)) flag("bulletsRepeated", "longDescription", "features heading");
  const repeated = output.bullets
    .map(normalize)
    .find((bullet) => bullet.length >= MIN_REPEATED_BULLET && normalized.longDescription.includes(bullet));
  if (repeated) flag("bulletsRepeated", "longDescription", `bullet "${repeated}"`);

  // Problem 9: the name in bullets, twice in the long description, or in
  // more than 3 of the 5 fields.
  if (name) {
    if (normalized.bullets.includes(name)) flag("nameRepeated", "bullets", "name in a bullet");
    const inLong = count(normalized.longDescription, name);
    if (inLong > 1) flag("nameRepeated", "longDescription", `name ${inLong}× in the long description`);
    const fieldsWithName = FIELDS.filter((field) => normalized[field].includes(name));
    if (fieldsWithName.length > 3) {
      flag("nameRepeated", fieldsWithName.find((field) => field !== "title") ?? "title", `name in ${fieldsWithName.length} fields`);
    }
  }

  return flags;
}
