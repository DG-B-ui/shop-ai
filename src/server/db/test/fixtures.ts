import { db } from "../index";
import {
  generationAttempts,
  productDescriptions,
  products,
  shops,
  user,
  type GenerationAttemptRow,
  type NewProductRow,
  type ProductDescriptionRow,
  type ProductRow,
  type ShopRow,
} from "../schema";

// Row builders for DB integration tests.

// A Better Auth user row (no shop; the sign-up hook is not involved).
export async function createUser(id: string): Promise<string> {
  await db.insert(user).values({ id, name: id, email: `${id}@example.com` });
  return id;
}

// A generation attempt; finished and successful unless `values` say otherwise.
export async function addAttempt(
  values: Partial<typeof generationAttempts.$inferInsert> = {},
): Promise<GenerationAttemptRow> {
  const [row] = await db
    .insert(generationAttempts)
    .values({ status: "succeeded", model: "test-model", apiCalls: 1, ...values })
    .returning();
  return row;
}

export async function createShop(name = "Magazin de test"): Promise<ShopRow> {
  const [shop] = await db.insert(shops).values({ name }).returning();
  return shop;
}

let handleCounter = 0;

export async function createProduct(
  shopId: string,
  values: Partial<Omit<NewProductRow, "shopId">> = {},
): Promise<ProductRow> {
  const handle = values.handle ?? `produs-${++handleCounter}`;
  const [product] = await db
    .insert(products)
    .values({
      shopId,
      handle,
      name: "Cană ceramică albastră",
      source: "shopify-csv",
      raw: { Handle: handle },
      ...values,
    })
    .returning();
  return product;
}

// Adds description version `version` (draft unless status is "approved").
export async function addDescription(
  productId: string,
  version: number,
  status: "draft" | "approved" = "draft",
  values: Partial<ProductDescriptionRow> = {},
): Promise<ProductDescriptionRow> {
  const [row] = await db
    .insert(productDescriptions)
    .values({
      productId,
      version,
      status,
      title: "Titlu",
      shortDescription: "Descriere scurtă",
      longDescription: "<p>Descriere lungă</p>",
      bullets: ["Unu", "Doi", "Trei"],
      metaDescription: "Meta",
      language: "ro",
      model: "test-model",
      inputTokens: 1,
      outputTokens: 1,
      approvedAt: status === "approved" ? new Date() : null,
      ...values,
    })
    .returning();
  return row;
}
