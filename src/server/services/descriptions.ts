import { and, eq, sql } from "drizzle-orm";
import { sanitizeDescriptionHtml } from "@/lib/description-html";
import { descriptionOutputSchema } from "@/lib/description-output";
import { db } from "../db/index";
import {
  productDescriptions,
  products,
  type ProductDescriptionRow,
} from "../db/schema";
import {
  buildDescriptionPrompt,
  DESCRIPTION_SYSTEM_PROMPT,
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

// Generates a description for one of the shop's products and saves it as a new
// draft version. Existing versions, including an approved one, are untouched.
export async function generateDescription({
  shopId,
  productId,
}: GenerateDescriptionInput): Promise<ProductDescriptionRow> {
  const [product] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, productId), eq(products.shopId, shopId)));
  if (!product) {
    throw new ProductNotFoundError(`Product ${productId} not found in shop ${shopId}`);
  }

  const { data, model, usage } = await generateObject(
    buildDescriptionPrompt(product),
    descriptionOutputSchema,
    { system: DESCRIPTION_SYSTEM_PROMPT, maxTokens: MAX_TOKENS },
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
      language: "ro",
      model,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
    })
    .returning();
  return saved;
}
