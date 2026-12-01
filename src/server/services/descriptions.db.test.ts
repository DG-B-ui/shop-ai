import { BadRequestError, RateLimitError } from "@anthropic-ai/sdk";
import { asc, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyDeltas, type PartialDescription } from "@/lib/description-stream";
import type { GenerationEvent } from "@/lib/generation-events";
import { db } from "../db/index";
import {
  generationAttempts,
  productDescriptions,
  products,
  shops,
  type ProductRow,
  type ShopRow,
} from "../db/schema";
import { addAttempt, createUser } from "../db/test/fixtures";
import {
  DESCRIPTION_SYSTEM_PROMPT,
  DESCRIPTION_SYSTEM_PROMPT_EN,
} from "../prompts/description";
import { chunked, fakeMessageStream, type FakeStreamOptions } from "./__fixtures__/anthropic-stream";
import { AiOutputError } from "./ai";
import { ImageFetchError } from "./image-fetch";
import {
  generateDescription,
  ProductNotFoundError,
  startDescriptionGeneration,
} from "./descriptions";
import { QuotaExceededError } from "./generation-quota";

// The real SDK is never called: the default export is replaced with a fake
// client that streams canned responses; the SDK's error classes stay real.
const { stream } = vi.hoisted(() => ({ stream: vi.fn() }));

// The photo is never fetched: loadProductPhoto is replaced, photoNoticeCode stays real.
const { loadProductPhoto } = vi.hoisted(() => ({ loadProductPhoto: vi.fn() }));
vi.mock("./product-photo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./product-photo")>()),
  loadProductPhoto,
}));

vi.mock("@anthropic-ai/sdk", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@anthropic-ai/sdk")>()),
  default: class FakeAnthropic {
    messages = { stream };
  },
}));

const MODEL = "claude-haiku-5-5-20261001";
const USER_ID = "owner";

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

function mockStream(options: FakeStreamOptions) {
  stream.mockImplementationOnce((_params: unknown, requestOptions?: { signal?: AbortSignal }) =>
    fakeMessageStream({ model: MODEL, ...options }, requestOptions?.signal),
  );
}

function mockMessage(
  output: unknown,
  { input_tokens = 400, output_tokens = 300 } = {},
) {
  const text = typeof output === "string" ? output : JSON.stringify(output);
  mockStream({ chunks: chunked(text), inputTokens: input_tokens, outputTokens: output_tokens });
}

async function createShop(name = "Magazin de test"): Promise<ShopRow> {
  const [shop] = await db.insert(shops).values({ name, ownerId: USER_ID }).returning();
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

async function attempts() {
  return db.select().from(generationAttempts);
}

describe("generateDescription", () => {
  let shop: ShopRow;
  let product: ProductRow;

  beforeEach(async () => {
    stream.mockReset();
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    await createUser(USER_ID);
    shop = await createShop();
    product = await createProduct(shop.id);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("saves valid output as draft version 1 with the model and token usage", async () => {
    mockMessage(validOutput());

    const saved = await generateDescription({ userId: USER_ID, shopId: shop.id, productId: product.id });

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

  it("marks a generated version as source generated, without a parent", async () => {
    mockMessage(validOutput());

    const saved = await generateDescription({ userId: USER_ID, shopId: shop.id, productId: product.id });

    expect(saved).toMatchObject({ source: "generated", parentId: null });
  });

  it("sends the product's facts and the system prompt to Claude", async () => {
    mockMessage(validOutput());

    await generateDescription({ userId: USER_ID, shopId: shop.id, productId: product.id });

    expect(stream).toHaveBeenCalledTimes(1);
    const params = stream.mock.calls[0][0];
    expect(params.system).toEqual(expect.any(String));
    expect(params.max_tokens).toBe(4000);
    expect(params.output_config.effort).toBe("low");
    expect(params.thinking).toBeUndefined();
    expect(params.messages[0].content).toContain("Cană ceramică albastră");
    expect(params.messages[0].content).toContain("Blue ceramic mug, 350 ml, dishwasher safe.");
  });

  it("generates in Romanian for a shop with the default setting", async () => {
    mockMessage(validOutput());

    const saved = await generateDescription({ userId: USER_ID, shopId: shop.id, productId: product.id });

    const params = stream.mock.calls[0][0];
    expect(params.system).toBe(DESCRIPTION_SYSTEM_PROMPT);
    expect(params.messages[0].content).toMatch(/^Scrie descrierea/);
    expect(saved.language).toBe("ro");
    expect((await descriptionsOf(product.id))[0].language).toBe("ro");
  });

  it("generates in English for a shop set to English", async () => {
    await db.update(shops).set({ descriptionLanguage: "en" }).where(eq(shops.id, shop.id));
    mockMessage(validOutput());

    const saved = await generateDescription({ userId: USER_ID, shopId: shop.id, productId: product.id });

    const params = stream.mock.calls[0][0];
    expect(params.system).toBe(DESCRIPTION_SYSTEM_PROMPT_EN);
    expect(params.messages[0].content).toMatch(/^Write the description/);
    expect(params.messages[0].content).toContain("Cană ceramică albastră");
    expect(saved.language).toBe("en");
    expect((await descriptionsOf(product.id))[0].language).toBe("en");
  });

  it("keeps earlier versions' language when the shop's setting changes", async () => {
    mockMessage(validOutput());
    mockMessage(validOutput());

    await generateDescription({ userId: USER_ID, shopId: shop.id, productId: product.id });
    await db.update(shops).set({ descriptionLanguage: "en" }).where(eq(shops.id, shop.id));
    await generateDescription({ userId: USER_ID, shopId: shop.id, productId: product.id });

    const rows = await descriptionsOf(product.id);
    expect(rows.map((row) => [row.version, row.language])).toEqual([
      [1, "ro"],
      [2, "en"],
    ]);
  });

  it("creates a new draft version on every generation", async () => {
    mockMessage(validOutput());
    mockMessage(validOutput({ title: "Cană albastră de 350 ml" }));

    await generateDescription({ userId: USER_ID, shopId: shop.id, productId: product.id });
    await generateDescription({ userId: USER_ID, shopId: shop.id, productId: product.id });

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

    await generateDescription({ userId: USER_ID, shopId: shop.id, productId: product.id });
    await generateDescription({ userId: USER_ID, shopId: shop.id, productId: other.id });

    expect((await descriptionsOf(other.id)).map((row) => row.version)).toEqual([1]);
  });

  it("strips disallowed HTML tags from longDescription before saving", async () => {
    mockMessage(
      validOutput({
        longDescription:
          '<h2 class="x">Cană</h2><script>alert(1)</script><div><p onclick="x()">Text <a href="https://e.com">link</a></p></div><img src="x.jpg">',
      }),
    );

    const saved = await generateDescription({ userId: USER_ID, shopId: shop.id, productId: product.id });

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
      generateDescription({ userId: USER_ID, shopId: shop.id, productId: product.id }),
    ).rejects.toBeInstanceOf(AiOutputError);
    expect(stream).toHaveBeenCalledTimes(2);
    expect(await descriptionsOf(product.id)).toHaveLength(0);
  });

  it("saves the retry's output with the token usage of both calls", async () => {
    mockMessage(validOutput({ metaDescription: "a".repeat(161) }), {
      input_tokens: 400,
      output_tokens: 300,
    });
    mockMessage(validOutput(), { input_tokens: 750, output_tokens: 280 });

    await generateDescription({ userId: USER_ID, shopId: shop.id, productId: product.id });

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
      generateDescription({ userId: USER_ID, shopId: shop.id, productId: product.id }),
    ).rejects.toBeInstanceOf(AiOutputError);
    expect(await descriptionsOf(product.id)).toHaveLength(0);
  });

  it("classifies a long description of only &nbsp; as invalid_output: one call, no retry, a failed attempt", async () => {
    mockMessage(validOutput({ longDescription: "<p>&nbsp;</p><p> &nbsp; </p>" }));

    const error = await generateDescription({ userId: USER_ID, shopId: shop.id, productId: product.id }).catch(
      (e: unknown) => e,
    );

    expect(error).toBeInstanceOf(AiOutputError);
    expect((error as AiOutputError).code).toBe("invalid_output");
    expect(stream).toHaveBeenCalledTimes(1);
    expect(await descriptionsOf(product.id)).toHaveLength(0);
    const [attempt] = await db.select().from(generationAttempts);
    expect(attempt).toMatchObject({ status: "failed", errorCode: "invalid_output", apiCalls: 1, descriptionId: null });
  });

  it("throws ProductNotFoundError for another shop's product without calling Claude", async () => {
    await createUser("other-owner");
    const [otherShop] = await db
      .insert(shops)
      .values({ name: "Alt magazin", ownerId: "other-owner" })
      .returning();

    await expect(
      generateDescription({ userId: "other-owner", shopId: otherShop.id, productId: product.id }),
    ).rejects.toBeInstanceOf(ProductNotFoundError);
    expect(stream).not.toHaveBeenCalled();
    expect(await attempts()).toHaveLength(0);
  });

  it("throws ProductNotFoundError for an unknown product without calling Claude", async () => {
    await expect(
      generateDescription({
        userId: USER_ID,
        shopId: shop.id,
        productId: "00000000-0000-4000-8000-000000000000",
      }),
    ).rejects.toBeInstanceOf(ProductNotFoundError);
    expect(stream).not.toHaveBeenCalled();
    expect(await attempts()).toHaveLength(0);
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

    const saved = await generateDescription({ userId: USER_ID, shopId: shop.id, productId: product.id });

    expect(saved).toMatchObject({ version: 2, status: "draft" });
    const rows = await descriptionsOf(product.id);
    expect(rows[0]).toEqual(approved);
  });

  describe("usage tracking", () => {
    it("records one succeeded attempt linked to the saved description", async () => {
      mockStream({
        chunks: chunked(JSON.stringify(validOutput())),
        inputTokens: 400,
        outputTokens: 300,
        thinkingTokens: 120,
      });

      const saved = await generateDescription({ userId: USER_ID, shopId: shop.id, productId: product.id });

      const rows = await attempts();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        userId: USER_ID,
        shopId: shop.id,
        productId: product.id,
        status: "succeeded",
        model: MODEL,
        inputTokens: 400,
        outputTokens: 300,
        thinkingTokens: 120,
        apiCalls: 1,
        stopReason: "end_turn",
        errorCode: null,
        descriptionId: saved.id,
      });
      expect(rows[0].finishedAt).toBeInstanceOf(Date);
    });

    it("records a failed attempt with the tokens of both calls on invalid output", async () => {
      mockMessage("nu este JSON", { input_tokens: 400, output_tokens: 30 });
      mockMessage("tot nu", { input_tokens: 450, output_tokens: 20 });

      await expect(
        generateDescription({ userId: USER_ID, shopId: shop.id, productId: product.id }),
      ).rejects.toBeInstanceOf(AiOutputError);

      const [row] = await attempts();
      expect(row).toMatchObject({
        status: "failed",
        errorCode: "invalid_output",
        inputTokens: 850,
        outputTokens: 50,
        apiCalls: 2,
        descriptionId: null,
      });
    });

    it.each([
      [
        "the workspace spend limit",
        new BadRequestError(
          400,
          {
            type: "error",
            error: {
              type: "invalid_request_error",
              message: "You have reached your specified workspace API usage limits. You will regain access on 2026-12-01 at 00:00 UTC.",
            },
          },
          undefined,
          new Headers(),
        ),
        "spend_limit_workspace",
      ],
      [
        "a rate limit",
        new RateLimitError(
          429,
          { type: "error", error: { type: "rate_limit_error", message: "Too many requests" } },
          undefined,
          new Headers(),
        ),
        "rate_limited",
      ],
    ])("records a failed attempt with the error code for %s and saves nothing", async (_label, error, code) => {
      mockStream({ error });

      await expect(
        generateDescription({ userId: USER_ID, shopId: shop.id, productId: product.id }),
      ).rejects.toMatchObject({ code });

      const [row] = await attempts();
      expect(row).toMatchObject({ status: "failed", errorCode: code, apiCalls: 1 });
      expect(await descriptionsOf(product.id)).toHaveLength(0);
      expect(stream).toHaveBeenCalledTimes(1);
    });

    it("does not call Claude or record anything when the user's quota is used up", async () => {
      for (let i = 0; i < 10; i++) await addAttempt({ userId: USER_ID });

      await expect(
        generateDescription({ userId: USER_ID, shopId: shop.id, productId: product.id }),
      ).rejects.toBeInstanceOf(QuotaExceededError);

      expect(stream).not.toHaveBeenCalled();
      expect(await attempts()).toHaveLength(10);
    });
  });
});

describe("startDescriptionGeneration", () => {
  let shop: ShopRow;
  let product: ProductRow;

  beforeEach(async () => {
    stream.mockReset();
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    await createUser(USER_ID);
    shop = await createShop();
    product = await createProduct(shop.id);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  async function collect(events: AsyncIterable<GenerationEvent>) {
    const collected: GenerationEvent[] = [];
    for await (const event of events) collected.push(event);
    return collected;
  }

  function rebuild(events: GenerationEvent[]): PartialDescription {
    return events.reduce<PartialDescription>(
      (partial, event) => (event.type === "delta" ? applyDeltas(partial, event.deltas) : partial),
      {},
    );
  }

  it("ends with an invalid_output error event when the long description has no text after sanitizing", async () => {
    mockMessage(validOutput({ longDescription: "<p>&nbsp;</p>" }));

    const run = await startDescriptionGeneration({ userId: USER_ID, shopId: shop.id, productId: product.id });
    const events = await collect(run.events);

    expect(events.at(-1)).toEqual({ type: "error", code: "invalid_output" });
    expect(events.some((event) => event.type === "done")).toBe(false);
    expect(await descriptionsOf(product.id)).toHaveLength(0);
  });

  it("streams started, deltas that rebuild the output, and done with the saved description", async () => {
    mockMessage(validOutput());

    const run = await startDescriptionGeneration({ userId: USER_ID, shopId: shop.id, productId: product.id });
    expect(run.quota.remaining).toBe(9);
    const events = await collect(run.events);

    expect(events[0]).toEqual({ type: "started", remaining: 9 });
    expect(events.filter((event) => event.type === "delta").length).toBeGreaterThanOrEqual(1);
    expect(rebuild(events)).toEqual(validOutput());

    const done = events.at(-1);
    const [saved] = await descriptionsOf(product.id);
    expect(done).toEqual({
      type: "done",
      remaining: 9,
      description: {
        id: saved.id,
        productId: product.id,
        version: 1,
        status: "draft",
        title: saved.title,
        shortDescription: saved.shortDescription,
        longDescription: saved.longDescription,
        bullets: saved.bullets,
        metaDescription: saved.metaDescription,
        language: "ro",
        source: "generated",
        parentId: null,
        model: MODEL,
        photoUsed: false,
        createdAt: saved.createdAt.toISOString(),
      },
    });
  });

  it("announces the retry and streams the corrected output after it", async () => {
    mockMessage(validOutput({ metaDescription: "a".repeat(161) }));
    mockMessage(validOutput({ title: "Cană albastră" }));

    const run = await startDescriptionGeneration({ userId: USER_ID, shopId: shop.id, productId: product.id });
    const events = await collect(run.events);

    const retryIndex = events.findIndex((event) => event.type === "retrying");
    expect(retryIndex).toBeGreaterThan(0);
    expect(rebuild(events.slice(retryIndex + 1))).toEqual(validOutput({ title: "Cană albastră" }));
    expect(events.at(-1)).toMatchObject({ type: "done", description: { title: "Cană albastră" } });
  });

  it("ends with an error event (public code) instead of throwing", async () => {
    mockStream({
      error: new BadRequestError(
        400,
        {
          type: "error",
          error: {
            type: "invalid_request_error",
            message: "You have reached your specified API usage limits. You will regain access on 2026-12-01 at 00:00 UTC.",
          },
        },
        undefined,
        new Headers(),
      ),
    });

    const run = await startDescriptionGeneration({ userId: USER_ID, shopId: shop.id, productId: product.id });
    const events = await collect(run.events);

    expect(events.at(-1)).toEqual({ type: "error", code: "spend_limit" });
    const [row] = await attempts();
    expect(row).toMatchObject({ status: "failed", errorCode: "spend_limit_org" });
  });

  it("records a cancelled attempt and saves nothing when the signal aborts mid-stream", async () => {
    mockMessage(validOutput());
    const controller = new AbortController();

    const run = await startDescriptionGeneration({
      userId: USER_ID,
      shopId: shop.id,
      productId: product.id,
      signal: controller.signal,
    });
    const events: GenerationEvent[] = [];
    for await (const event of run.events) {
      events.push(event);
      if (event.type === "delta") controller.abort();
    }

    expect(events.map((event) => event.type)).toEqual(["started", "delta"]);
    expect(await descriptionsOf(product.id)).toHaveLength(0);
    const [row] = await attempts();
    expect(row).toMatchObject({ status: "cancelled", errorCode: "cancelled", inputTokens: 400 });
  });

  it("records a cancelled attempt when the consumer stops reading early", async () => {
    mockMessage(validOutput());

    const run = await startDescriptionGeneration({ userId: USER_ID, shopId: shop.id, productId: product.id });
    for await (const event of run.events) {
      if (event.type === "started") break;
    }

    expect(await descriptionsOf(product.id)).toHaveLength(0);
    const [row] = await attempts();
    expect(row).toMatchObject({ status: "cancelled" });
  });

  it("throws QuotaExceededError before streaming when the global cap is reached", async () => {
    vi.stubEnv("GENERATION_DAILY_LIMIT_GLOBAL", "1");
    await addAttempt({ userId: null });

    await expect(
      startDescriptionGeneration({ userId: USER_ID, shopId: shop.id, productId: product.id }),
    ).rejects.toMatchObject({ scope: "global" });
    expect(stream).not.toHaveBeenCalled();
  });
});

// Task 5: the product photo as an optional input.
describe("photo input", () => {
  let shop: ShopRow;
  const IMAGE_URL = "https://cdn.shopify.com/s/files/1/cana-albastra.jpg";
  const PHOTO = {
    url: IMAGE_URL,
    mediaType: "image/jpeg" as const,
    base64: "/9j/4AAQSkZJRgABAQ==",
    width: 1024,
    height: 768,
    bytes: 81234,
    tokens: 37 * 28,
  };

  beforeEach(async () => {
    stream.mockReset();
    loadProductPhoto.mockReset();
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    await createUser(USER_ID);
    shop = await createShop();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  async function productWithImage(imageUrl: string | null) {
    const product = await createProduct(shop.id);
    await db.update(products).set({ imageUrl }).where(eq(products.id, product.id));
    return product;
  }

  async function run(productId: string, input: { usePhoto?: boolean; signal?: AbortSignal } = {}) {
    const generation = await startDescriptionGeneration({ userId: USER_ID, shopId: shop.id, productId, ...input });
    const events: GenerationEvent[] = [];
    for await (const event of generation.events) events.push(event);
    return events;
  }

  const firstCall = (call = 0) => stream.mock.calls[call][0];
  const userContent = (call = 0) => firstCall(call).messages[0].content;

  it("sends the photo before the text, with the photo rules, and records it on the attempt and the version", async () => {
    const product = await productWithImage(IMAGE_URL);
    loadProductPhoto.mockResolvedValueOnce({ ok: true, photo: PHOTO });
    mockMessage(validOutput());

    const events = await run(product.id, { usePhoto: true });

    expect(loadProductPhoto).toHaveBeenCalledTimes(1);
    expect(loadProductPhoto.mock.calls[0][0]).toBe(IMAGE_URL);
    expect(events.some((event) => event.type === "notice")).toBe(false);
    const content = userContent();
    expect(content[0]).toEqual({
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: PHOTO.base64 },
    });
    expect(content[1]).toMatchObject({ type: "text" });
    expect(content[1].text).toMatch(/Fotografia produsului este atașată/);
    expect(firstCall().system.startsWith(DESCRIPTION_SYSTEM_PROMPT)).toBe(true);
    expect(firstCall().system).toMatch(/\nFotografie:\n/);

    expect(events.at(-1)).toMatchObject({ type: "done", description: { photoUsed: true } });
    const [saved] = await descriptionsOf(product.id);
    expect(saved.photoUsed).toBe(true);
    const [attempt] = await attempts();
    expect(attempt).toMatchObject({
      status: "succeeded",
      descriptionId: saved.id,
      photoStatus: "used",
      photoUrl: IMAGE_URL,
      photoError: null,
      photoWidth: 1024,
      photoHeight: 768,
      photoBytes: 81234,
      photoTokens: 37 * 28,
    });
  });

  it("continues text-only with a notice when the photo can't be loaded, in one attempt", async () => {
    const product = await productWithImage(IMAGE_URL);
    loadProductPhoto.mockResolvedValueOnce({ ok: false, reason: "timeout" });
    mockMessage(validOutput());

    const events = await run(product.id, { usePhoto: true });

    expect(events[1]).toEqual({ type: "notice", code: "photo_unreachable" });
    expect(typeof userContent()).toBe("string");
    expect(firstCall().system).toBe(DESCRIPTION_SYSTEM_PROMPT);
    expect(events.at(-1)).toMatchObject({ type: "done", description: { photoUsed: false } });

    const [saved] = await descriptionsOf(product.id);
    expect(saved.photoUsed).toBe(false);
    const rows = await attempts();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      status: "succeeded",
      photoStatus: "failed",
      photoUrl: IMAGE_URL,
      photoError: "timeout",
      photoWidth: null,
      photoTokens: null,
    });
  });

  it.each([
    ["unsupported_type", "photo_unsupported"],
    ["too_many_pixels", "photo_too_large"],
  ] as const)("shows the %s failure as the notice %s", async (reason, code) => {
    const product = await productWithImage(IMAGE_URL);
    loadProductPhoto.mockResolvedValueOnce({ ok: false, reason });
    mockMessage(validOutput());

    const events = await run(product.id, { usePhoto: true });

    expect(events.find((event) => event.type === "notice")).toEqual({ type: "notice", code });
    expect(events.at(-1)).toMatchObject({ type: "done" });
  });

  it("doesn't load anything when the product has no image", async () => {
    const product = await productWithImage(null);
    mockMessage(validOutput());

    const events = await run(product.id, { usePhoto: true });

    expect(loadProductPhoto).not.toHaveBeenCalled();
    expect(events.some((event) => event.type === "notice")).toBe(false);
    expect(typeof userContent()).toBe("string");
    const [attempt] = await attempts();
    expect(attempt).toMatchObject({ status: "succeeded", photoStatus: "off", photoUrl: null });
  });

  it("doesn't load the photo when the owner didn't ask for it", async () => {
    const product = await productWithImage(IMAGE_URL);
    mockMessage(validOutput());
    await run(product.id, { usePhoto: false });
    mockMessage(validOutput());
    await run(product.id);

    expect(loadProductPhoto).not.toHaveBeenCalled();
    expect(firstCall(0).system).toBe(DESCRIPTION_SYSTEM_PROMPT);
    expect(firstCall(1).system).toBe(DESCRIPTION_SYSTEM_PROMPT);
    const rows = await attempts();
    expect(rows.map((row) => row.photoStatus)).toEqual(["off", "off"]);
    expect((await descriptionsOf(product.id)).map((row) => row.photoUsed)).toEqual([false, false]);
  });

  // Until Task 7.5 the demo shop's images are random picsum photos.
  it("treats a picsum placeholder as no image, even when asked to use the photo", async () => {
    const product = await productWithImage("https://picsum.photos/seed/cana-albastra/800/800");
    mockMessage(validOutput());

    const events = await run(product.id, { usePhoto: true });

    expect(loadProductPhoto).not.toHaveBeenCalled();
    expect(events.some((event) => event.type === "notice")).toBe(false);
    expect(typeof userContent()).toBe("string");
    const [attempt] = await attempts();
    expect(attempt).toMatchObject({ status: "succeeded", photoStatus: "off", photoUrl: null });
  });

  it("keeps the photo record on an attempt that fails after the photo was sent", async () => {
    const product = await productWithImage(IMAGE_URL);
    loadProductPhoto.mockResolvedValueOnce({ ok: true, photo: PHOTO });
    mockStream({
      error: new RateLimitError(
        429,
        { type: "error", error: { type: "rate_limit_error", message: "Too many requests" } },
        undefined,
        new Headers(),
      ),
    });

    const events = await run(product.id, { usePhoto: true });

    expect(events.at(-1)).toEqual({ type: "error", code: "rate_limited" });
    const [attempt] = await attempts();
    expect(attempt).toMatchObject({
      status: "failed",
      errorCode: "rate_limited",
      photoStatus: "used",
      photoUrl: IMAGE_URL,
      photoTokens: 37 * 28,
    });
  });

  it("records a cancel during the photo load as a cancelled attempt, without calling Claude", async () => {
    const product = await productWithImage(IMAGE_URL);
    const controller = new AbortController();
    loadProductPhoto.mockImplementationOnce(async () => {
      controller.abort();
      throw new ImageFetchError("cancelled", "The fetch was cancelled");
    });

    const events = await run(product.id, { usePhoto: true, signal: controller.signal });

    expect(events.map((event) => event.type)).toEqual(["started"]);
    expect(stream).not.toHaveBeenCalled();
    expect(await descriptionsOf(product.id)).toHaveLength(0);
    const [attempt] = await attempts();
    expect(attempt).toMatchObject({ status: "cancelled", errorCode: "cancelled", apiCalls: 0, photoStatus: "off" });
  });

  it("passes the photo flag through the non-streaming door too", async () => {
    const product = await productWithImage(IMAGE_URL);
    loadProductPhoto.mockResolvedValueOnce({ ok: true, photo: PHOTO });
    mockMessage(validOutput());

    const saved = await generateDescription({
      userId: USER_ID,
      shopId: shop.id,
      productId: product.id,
      usePhoto: true,
    });

    expect(saved.photoUsed).toBe(true);
  });
});
