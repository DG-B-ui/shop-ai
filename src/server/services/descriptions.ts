import { and, eq, sql } from "drizzle-orm";
import { sanitizeDescriptionHtml } from "@/lib/description-html";
import { descriptionOutputSchema } from "@/lib/description-output";
import { db } from "../db/index";
import {
  productDescriptions,
  products,
  shops,
  type ProductDescriptionRow,
} from "../db/schema";
import {
  buildDescriptionPrompt,
  descriptionSystemPrompt,
} from "../prompts/description";
import { AiOutputError, generateObject } from "./ai";

// Enough for ~250 words of HTML plus the other fields, with headroom.
const MAX_TOKENS = 2000;

// The product does not exist or belongs to another shop; callers cannot tell
// which, so product ids from other shops are not revealed.
export class ProductNotFoundError extends Error {
  name = "ProductNotFoundError";
}

export interface GenerateDescriptionInput {
  shopId: string;
  productId: string;
}

// Generates a description for one of the shop's products, in the shop's
// description language, and saves it as a new draft version with that
// language. Existing versions, including an approved one, are untouched.
export async function generateDescription({
  shopId,
  productId,
}: GenerateDescriptionInput): Promise<ProductDescriptionRow> {
  // The product together with its shop's description language.
  const [found] = await db
    .select({ product: products, language: shops.descriptionLanguage })
    .from(products)
    .innerJoin(shops, eq(shops.id, products.shopId))
    .where(and(eq(products.id, productId), eq(products.shopId, shopId)));
  if (!found) {
    throw new ProductNotFoundError(`Product ${productId} not found in shop ${shopId}`);
  }
  const { product, language } = found;

  const { data, model, usage } = await generateObject(
    buildDescriptionPrompt(product, language),
    descriptionOutputSchema,
    { system: descriptionSystemPrompt(language), maxTokens: MAX_TOKENS },
  );

  const longDescription = sanitizeDescriptionHtml(data.longDescription);
  if (longDescription.replace(/<[^>]*>/g, "").trim() === "") {
    throw new AiOutputError("longDescription has no text after sanitizing");
  }

  const [saved] = await db
    .insert(productDescriptions)
    .values({
      productId,
      status: "draft",
      // Next version in the same statement; unique (product_id, version)
      // rejects the loser of a concurrent race instead of duplicating.
      version: sql`(select coalesce(max(${productDescriptions.version}), 0) + 1 from ${productDescriptions} where ${productDescriptions.productId} = ${productId})`,
      ...data,
      longDescription,
      language,
      model,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
    })
    .returning();
  return saved;
}
