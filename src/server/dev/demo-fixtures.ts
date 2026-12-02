import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { DESCRIPTION_LANGUAGES } from "@/lib/description-language";
import { DESCRIPTION_LIMITS } from "@/lib/description-limits";

// The public demo shop's data (task 7.5): scripts/data/demo-shop/products.json
// (the shop and its products, with the photo credits) and descriptions.json
// (every product's description versions, generated once with
// scripts/generate-demo-descriptions.ts and reviewed by hand). seedDemoShop
// refuses anything this schema rejects.

export const DEMO_FIXTURES_DIR = join(process.cwd(), "scripts", "data", "demo-shop");
export const DEMO_IMAGES_DIR = join(process.cwd(), "public", "demo", "products");

// The states the demo shows; descriptions.json must match them.
export const DEMO_STATES = ["approved", "draft", "edited", "approvedNewDraft", "none"] as const;

// Romanian uses ș and ț (comma below); ş and ţ (cedilla) are a common typo.
const CEDILLA = /[ŞşŢţ]/;

const text = z.string().trim().min(1);

const imageSchema = z.object({
  file: z.string().regex(/^[a-z0-9-]+\.jpg$/),
  sourceUrl: z.url().startsWith("https://commons.wikimedia.org/wiki/File:"),
  author: text,
  license: z.enum(["CC0", "Public domain"]),
});

const productSchema = z.object({
  handle: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  name: text,
  brand: text,
  category: text,
  tags: z.array(text),
  sku: text,
  price: z.string().regex(/^\d+\.\d{2}$/),
  currentDescription: text,
  shopifyHandle: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  // The export refuses Titles a spreadsheet would run as a formula.
  shopifyTitle: text.regex(/^[^=+\-@]/),
  demoState: z.enum(DEMO_STATES),
  versions: z.int().min(0),
  image: imageSchema,
});

const versionSchema = z.object({
  version: z.int().positive(),
  status: z.enum(["draft", "approved"]),
  source: z.enum(["generated", "edited"]),
  parentVersion: z.int().positive().nullable(),
  title: text.max(DESCRIPTION_LIMITS.title),
  shortDescription: text.max(DESCRIPTION_LIMITS.shortDescription),
  longDescription: text,
  bullets: z.array(text).min(DESCRIPTION_LIMITS.bullets.min).max(DESCRIPTION_LIMITS.bullets.max),
  metaDescription: text.max(DESCRIPTION_LIMITS.metaDescription),
  model: text.nullable(),
  inputTokens: z.int().min(0).nullable(),
  outputTokens: z.int().min(0).nullable(),
  createdAt: z.iso.datetime(),
});

export const demoFixturesSchema = z
  .object({
    shop: z.object({ name: text, descriptionLanguage: z.enum(DESCRIPTION_LANGUAGES) }),
    products: z.array(productSchema).min(1),
    descriptions: z.record(z.string(), z.array(versionSchema)),
  })
  .superRefine((fixtures, ctx) => {
    const issue = (message: string, path: PropertyKey[] = []) => ctx.addIssue({ code: "custom", message, path });

    if (CEDILLA.test(JSON.stringify(fixtures))) issue("ş/ţ with a cedilla: use ș/ț (comma below)");

    for (const field of ["handle", "sku", "shopifyHandle"] as const) {
      const values = fixtures.products.map((product) => product[field]);
      const duplicate = values.find((value, index) => values.indexOf(value) !== index);
      if (duplicate !== undefined) issue(`duplicate ${field} "${duplicate}"`, ["products"]);
    }

    const handles = new Set(fixtures.products.map((product) => product.handle));
    for (const handle of Object.keys(fixtures.descriptions)) {
      if (!handles.has(handle)) issue(`descriptions for an unknown product "${handle}"`, ["descriptions", handle]);
    }

    fixtures.products.forEach((product, index) => {
      const path = ["products", index];
      if (product.image.file !== `${product.handle}.jpg`) issue(`image file must be ${product.handle}.jpg`, path);

      const versions = fixtures.descriptions[product.handle] ?? [];
      if (versions.length !== product.versions) {
        issue(`${product.handle}: ${versions.length} versions, products.json says ${product.versions}`, path);
      }
      versions.forEach((version, i) => checkVersion(product.handle, version, i, issue));

      const approved = versions.filter((version) => version.status === "approved");
      if (approved.length > 1) issue(`${product.handle}: more than one approved version`, path);
      const stateError = demoStateError(product.demoState, versions);
      if (stateError) issue(`${product.handle}: ${stateError}`, path);
    });
  });

export type DemoFixtures = z.infer<typeof demoFixturesSchema>;
export type DemoProduct = DemoFixtures["products"][number];
export type DemoVersion = DemoFixtures["descriptions"][string][number];

type Issue = (message: string, path?: PropertyKey[]) => void;

function checkVersion(handle: string, version: DemoVersion, index: number, issue: Issue) {
  const path = ["descriptions", handle, index];
  if (version.version !== index + 1) issue(`${handle}: versions must be numbered 1, 2, 3…`, path);
  if (version.source === "edited") {
    if (version.parentVersion === null || version.parentVersion >= version.version) {
      issue(`${handle} v${version.version}: an edit needs an earlier parent version`, path);
    }
    if (version.model !== null || version.inputTokens !== null || version.outputTokens !== null) {
      issue(`${handle} v${version.version}: an edit has no model or token usage`, path);
    }
  } else {
    if (version.parentVersion !== null) issue(`${handle} v${version.version}: only edits have a parent`, path);
    if (version.model === null || version.inputTokens === null || version.outputTokens === null) {
      issue(`${handle} v${version.version}: a generated version needs its model and token usage`, path);
    }
  }
}

function demoStateError(state: DemoProduct["demoState"], versions: DemoVersion[]): string | null {
  const approved = versions.find((version) => version.status === "approved")?.version ?? null;
  const latest = versions.at(-1);
  const allGenerated = versions.every((version) => version.source === "generated");
  switch (state) {
    case "none":
      return versions.length === 0 ? null : "demoState none has versions";
    case "draft":
      return versions.length > 0 && approved === null && allGenerated ? null : "demoState draft needs generated drafts only";
    case "approved":
      return latest && approved === latest.version && allGenerated
        ? null
        : "demoState approved needs the latest (generated) version approved";
    case "approvedNewDraft":
      return versions.length >= 2 && approved !== null && latest?.status === "draft"
        ? null
        : "demoState approvedNewDraft needs an approved version and a newer draft";
    case "edited":
      return latest?.source === "edited" && latest.parentVersion === versions.length - 1
        ? null
        : "demoState edited needs the latest version edited from the one before";
  }
}

// products.json and descriptions.json as parsed JSON → the checked fixtures.
export function parseDemoFixtures(productsJson: unknown, descriptionsJson: unknown) {
  const products = z.object({ shop: z.unknown(), products: z.unknown() }).safeParse(productsJson);
  const descriptions = z.object({ products: z.unknown() }).safeParse(descriptionsJson);
  return demoFixturesSchema.safeParse({
    shop: products.data?.shop,
    products: products.data?.products,
    descriptions: descriptions.data?.products,
  });
}

// Reads and checks the committed fixtures; throws with every problem found.
export function loadDemoFixtures(dir: string = DEMO_FIXTURES_DIR): DemoFixtures {
  const read = (file: string): unknown => JSON.parse(readFileSync(join(dir, file), "utf8"));
  const result = parseDemoFixtures(read("products.json"), read("descriptions.json"));
  if (!result.success) throw new Error(`Invalid demo fixtures in ${dir}:\n${z.prettifyError(result.error)}`);
  return result.data;
}

// The photo's URL path: served by Next from public/.
export function demoImageUrl(product: Pick<DemoProduct, "image">): string {
  return `/demo/products/${product.image.file}`;
}
