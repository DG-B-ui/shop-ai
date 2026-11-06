import { asc, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db/index";
import {
  productDescriptions,
  products,
  shops,
  type ProductRow,
  type ShopRow,
} from "../db/schema";
import {
  DESCRIPTION_SYSTEM_PROMPT,
  DESCRIPTION_SYSTEM_PROMPT_EN,
} from "../prompts/description";
import { AiOutputError } from "./ai";
import { generateDescription, ProductNotFoundError } from "./descriptions";

// The real SDK is never called: the default export is replaced with a fake client.
const { create } = vi.hoisted(() => ({ create: vi.fn() }));

vi.mock("@anthropic-ai/sdk", () => ({
  default: class FakeAnthropic {
    messages = { create };
  },
}));

const MODEL = "claude-haiku-5-5-20261001";

function validOutput(overrides: Record<string, unknown> = {}) {
  return {
    title: "Cană ceramică albastră 350 ml | Atelier Nord",
    shortDescription: "Cană din ceramică albastră de 350 ml, lavabilă în mașina de spălat vase.",
    longDescription:
      "<h2>Cană ceramică albastră</h2><p>O cană de <strong>350 ml</strong> pentru cafeaua de dimineață.</p>" +
      "<ul><li>Ceramică</li><li>Lavabilă în mașina de spălat vase</li></ul>",
    bullets: ["Capacitate 350 ml", "Ceramică albastră", "Lavabilă în mașina de spălat vase"],
    metaDescription: "Cană ceramică albastră de 350 ml de la Atelier Nord, lavabilă în mașina de spălat vase.",
    ...overrides,
  };
}

function mockMessage(
  output: unknown,
  { input_tokens = 400, output_tokens = 300 } = {},
) {
  create.mockResolvedValueOnce({
    content: [
      {
        type: "text",
        text: typeof output === "string" ? output : JSON.stringify(output),
      },
    ],
    stop_reason: "end_turn",
    model: MODEL,
    usage: { input_tokens, output_tokens },
  });
}

async function createShop(name = "Magazin de test"): Promise<ShopRow> {
  const [shop] = await db.insert(shops).values({ name }).returning();
  return shop;
}

async function createProduct(shopId: string, handle = "cana-albastra"): Promise<ProductRow> {
  const [product] = await db
    .insert(products)
    .values({
      shopId,
      handle,
      name: "Cană ceramică albastră",
      currentDescription: "Blue ceramic mug, 350 ml, dishwasher safe.",
      brand: "Atelier Nord",
      category: "Căni",
      tags: ["ceramică"],
      source: "shopify-csv",
      raw: { Handle: handle },
    })
    .returning();
  return product;
}

async function descriptionsOf(productId: string) {
  return db
    .select()
    .from(productDescriptions)
    .where(eq(productDescriptions.productId, productId))
    .orderBy(asc(productDescriptions.version));
}

describe("generateDescription", () => {
  let shop: ShopRow;
  let product: ProductRow;

  beforeEach(async () => {
    create.mockReset();
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    shop = await createShop();
    product = await createProduct(shop.id);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("saves valid output as draft version 1 with the model and token usage", async () => {
    mockMessage(validOutput());

    const saved = await generateDescription({ shopId: shop.id, productId: product.id });

    const rows = await descriptionsOf(product.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual(saved);
    expect(rows[0]).toMatchObject({
      productId: product.id,
      status: "draft",
      version: 1,
      ...validOutput(),
      model: MODEL,
      inputTokens: 400,
      outputTokens: 300,
      approvedAt: null,
    });
  });

  it("sends the product's facts and the system prompt to Claude", async () => {
    mockMessage(validOutput());

    await generateDescription({ shopId: shop.id, productId: product.id });

    expect(create).toHaveBeenCalledTimes(1);
    const params = create.mock.calls[0][0];
    expect(params.system).toEqual(expect.any(String));
    expect(params.max_tokens).toBe(2000);
    expect(params.messages[0].content).toContain("Cană ceramică albastră");
    expect(params.messages[0].content).toContain("Blue ceramic mug, 350 ml, dishwasher safe.");
  });

  it("generates in Romanian for a shop with the default setting", async () => {
    mockMessage(validOutput());

    const saved = await generateDescription({ shopId: shop.id, productId: product.id });

    const params = create.mock.calls[0][0];
    expect(params.system).toBe(DESCRIPTION_SYSTEM_PROMPT);
    expect(params.messages[0].content).toMatch(/^Scrie descrierea/);
    expect(saved.language).toBe("ro");
    expect((await descriptionsOf(product.id))[0].language).toBe("ro");
  });

  it("generates in English for a shop set to English", async () => {
    await db.update(shops).set({ descriptionLanguage: "en" }).where(eq(shops.id, shop.id));
    mockMessage(validOutput());

    const saved = await generateDescription({ shopId: shop.id, productId: product.id });

    const params = create.mock.calls[0][0];
    expect(params.system).toBe(DESCRIPTION_SYSTEM_PROMPT_EN);
    expect(params.messages[0].content).toMatch(/^Write the description/);
    expect(params.messages[0].content).toContain("Cană ceramică albastră");
    expect(saved.language).toBe("en");
    expect((await descriptionsOf(product.id))[0].language).toBe("en");
  });

  it("keeps earlier versions' language when the shop's setting changes", async () => {
    mockMessage(validOutput());
    mockMessage(validOutput());

    await generateDescription({ shopId: shop.id, productId: product.id });
    await db.update(shops).set({ descriptionLanguage: "en" }).where(eq(shops.id, shop.id));
    await generateDescription({ shopId: shop.id, productId: product.id });

    const rows = await descriptionsOf(product.id);
    expect(rows.map((row) => [row.version, row.language])).toEqual([
      [1, "ro"],
      [2, "en"],
    ]);
  });

  it("creates a new draft version on every generation", async () => {
    mockMessage(validOutput());
    mockMessage(validOutput({ title: "Cană albastră de 350 ml" }));

    await generateDescription({ shopId: shop.id, productId: product.id });
    await generateDescription({ shopId: shop.id, productId: product.id });

    const rows = await descriptionsOf(product.id);
    expect(rows.map((row) => [row.version, row.status])).toEqual([
      [1, "draft"],
      [2, "draft"],
    ]);
    expect(rows[1].title).toBe("Cană albastră de 350 ml");
  });

  it("numbers versions per product", async () => {
    const other = await createProduct(shop.id, "farfurie");
    mockMessage(validOutput());
    mockMessage(validOutput());

    await generateDescription({ shopId: shop.id, productId: product.id });
    await generateDescription({ shopId: shop.id, productId: other.id });

    expect((await descriptionsOf(other.id)).map((row) => row.version)).toEqual([1]);
  });

  it("strips disallowed HTML tags from longDescription before saving", async () => {
    mockMessage(
      validOutput({
        longDescription:
          '<h2 class="x">Cană</h2><script>alert(1)</script><div><p onclick="x()">Text <a href="https://e.com">link</a></p></div><img src="x.jpg">',
      }),
    );

    const saved = await generateDescription({ shopId: shop.id, productId: product.id });

    expect(saved.longDescription).toBe("<h2>Cană</h2><p>Text link</p>");
    const [row] = await descriptionsOf(product.id);
    expect(row.longDescription).toBe("<h2>Cană</h2><p>Text link</p>");
  });

  it.each([
    ["a metaDescription over 160 characters", validOutput({ metaDescription: "a".repeat(161) })],
    ["a missing field", validOutput({ bullets: undefined })],
    ["text that is not JSON", "Iată descrierea: nu este JSON"],
  ])("rejects %s (after one retry) and saves nothing", async (_label, output) => {
    mockMessage(output);
    mockMessage(output);

    await expect(
      generateDescription({ shopId: shop.id, productId: product.id }),
    ).rejects.toBeInstanceOf(AiOutputError);
    expect(create).toHaveBeenCalledTimes(2);
    expect(await descriptionsOf(product.id)).toHaveLength(0);
  });

  it("saves the retry's output with the token usage of both calls", async () => {
    mockMessage(validOutput({ metaDescription: "a".repeat(161) }), {
      input_tokens: 400,
      output_tokens: 300,
    });
    mockMessage(validOutput(), { input_tokens: 750, output_tokens: 280 });

    await generateDescription({ shopId: shop.id, productId: product.id });

    const rows = await descriptionsOf(product.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      metaDescription: validOutput().metaDescription,
      inputTokens: 1150,
      outputTokens: 580,
    });
  });

  it("rejects a longDescription that is empty after sanitizing and saves nothing", async () => {
    mockMessage(validOutput({ longDescription: "<script>alert(1)</script><img src='x.jpg'>" }));

    await expect(
      generateDescription({ shopId: shop.id, productId: product.id }),
    ).rejects.toBeInstanceOf(AiOutputError);
    expect(await descriptionsOf(product.id)).toHaveLength(0);
  });

  it("throws ProductNotFoundError for another shop's product without calling Claude", async () => {
    const otherShop = await createShop("Alt magazin");

    await expect(
      generateDescription({ shopId: otherShop.id, productId: product.id }),
    ).rejects.toBeInstanceOf(ProductNotFoundError);
    expect(create).not.toHaveBeenCalled();
  });

  it("throws ProductNotFoundError for an unknown product without calling Claude", async () => {
    await expect(
      generateDescription({
        shopId: shop.id,
        productId: "00000000-0000-4000-8000-000000000000",
      }),
    ).rejects.toBeInstanceOf(ProductNotFoundError);
    expect(create).not.toHaveBeenCalled();
  });

  it("leaves an existing approved description untouched", async () => {
    const [approved] = await db
      .insert(productDescriptions)
      .values({
        productId: product.id,
        status: "approved",
        version: 1,
        ...validOutput({ title: "Versiunea aprobată" }),
        language: "ro",
        model: MODEL,
        inputTokens: 10,
        outputTokens: 20,
        approvedAt: new Date(),
      })
      .returning();
    mockMessage(validOutput());

    const saved = await generateDescription({ shopId: shop.id, productId: product.id });

    expect(saved).toMatchObject({ version: 2, status: "draft" });
    const rows = await descriptionsOf(product.id);
    expect(rows[0]).toEqual(approved);
  });
});
