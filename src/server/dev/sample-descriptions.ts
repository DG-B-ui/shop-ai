import { asc, eq, inArray } from "drizzle-orm";
import type { DescriptionLanguage } from "@/lib/description-language";
import { db } from "../db/index";
import { productDescriptions, products, shops } from "../db/schema";

// Dev/demo data only (npm run db:seed:descriptions): canned descriptions so the
// product list shows all three statuses without calling Claude. Not product
// logic, so it lives outside services/.
//
// Products ordered by handle are split by index: i % 3 === 0 → draft (every
// second one with two versions), 1 → approved (draft v1 + approved v2),
// 2 → no description. Only products without any description get samples, so
// reruns insert nothing and real generated descriptions are never touched.

export const SAMPLE_MODEL = "sample";

export interface SampleDescriptionsResult {
  draft: number;
  approved: number;
  /** Products that already had a description. */
  skipped: number;
}

type NewDescription = typeof productDescriptions.$inferInsert;

export async function seedSampleDescriptions(shopId: string): Promise<SampleDescriptionsResult> {
  return db.transaction(async (tx) => {
    const [shop] = await tx
      .select({ language: shops.descriptionLanguage })
      .from(shops)
      .where(eq(shops.id, shopId));
    if (!shop) throw new Error(`Shop ${shopId} not found`);

    const shopProducts = await tx
      .select({ id: products.id, name: products.name, category: products.category, brand: products.brand })
      .from(products)
      .where(eq(products.shopId, shopId))
      .orderBy(asc(products.handle));
    if (shopProducts.length === 0) return { draft: 0, approved: 0, skipped: 0 };

    const described = new Set(
      (
        await tx
          .selectDistinct({ productId: productDescriptions.productId })
          .from(productDescriptions)
          .where(inArray(productDescriptions.productId, shopProducts.map((p) => p.id)))
      ).map((row) => row.productId),
    );

    const result: SampleDescriptionsResult = { draft: 0, approved: 0, skipped: 0 };
    const rows: NewDescription[] = [];
    shopProducts.forEach((product, i) => {
      const slot = i % 3;
      if (slot === 2) return;
      if (described.has(product.id)) {
        result.skipped++;
        return;
      }
      const content = (version: number) => sampleContent(product, shop.language, version);
      if (slot === 0) {
        result.draft++;
        rows.push(content(1));
        if (Math.floor(i / 3) % 2 === 0) rows.push(content(2));
      } else {
        result.approved++;
        rows.push(content(1), { ...content(2), status: "approved", approvedAt: new Date() });
      }
    });

    if (rows.length > 0) await tx.insert(productDescriptions).values(rows);
    return result;
  });
}

interface SampleProduct {
  id: string;
  name: string;
  category: string | null;
  brand: string | null;
}

const clip = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`);

function sampleContent(product: SampleProduct, language: DescriptionLanguage, version: number): NewDescription {
  const t = language === "ro" ? RO : EN;
  const category = product.category ?? t.defaultCategory;
  const brand = product.brand ? ` ${t.by} ${product.brand}` : "";
  return {
    productId: product.id,
    version,
    status: "draft",
    title: clip(`${product.name}${brand}`, 70),
    shortDescription: clip(t.short(product.name, category, version), 300),
    longDescription:
      `<h2>${escapeHtml(product.name)}</h2><p>${escapeHtml(t.long(category))}</p>` +
      `<ul>${t.bullets.map((bullet) => `<li>${bullet}</li>`).join("")}</ul>`,
    bullets: t.bullets,
    metaDescription: clip(t.meta(product.name, category), 160),
    language,
    source: "sample",
    model: SAMPLE_MODEL,
    inputTokens: 0,
    outputTokens: 0,
  };
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const RO = {
  defaultCategory: "produse",
  by: "de la",
  short: (name: string, category: string, version: number) =>
    `${name}, din categoria ${category.toLowerCase()}. Descriere exemplu (versiunea ${version}), generată fără AI pentru demo.`,
  long: (category: string) =>
    `Acesta este un text exemplu pentru categoria ${category.toLowerCase()}. Înlocuiește-l cu o descriere generată.`,
  bullets: ["Calitate verificată", "Livrare rapidă în toată țara", "Retur gratuit în 14 zile"],
  meta: (name: string, category: string) => `${name} – ${category.toLowerCase()}. Descriere exemplu pentru demo.`,
};

const EN = {
  defaultCategory: "products",
  by: "by",
  short: (name: string, category: string, version: number) =>
    `${name}, from the ${category.toLowerCase()} category. Sample description (version ${version}), written without AI for the demo.`,
  long: (category: string) =>
    `This is sample text for the ${category.toLowerCase()} category. Replace it with a generated description.`,
  bullets: ["Quality checked", "Fast nationwide delivery", "Free returns within 14 days"],
  meta: (name: string, category: string) => `${name} – ${category.toLowerCase()}. Sample description for the demo.`,
};
