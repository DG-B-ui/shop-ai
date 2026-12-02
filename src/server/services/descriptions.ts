import { and, eq, sql } from "drizzle-orm";
import { hasDescriptionText, sanitizeDescriptionHtml } from "@/lib/description-html";
import { usablePhotoUrl } from "@/lib/photo-url";
import { descriptionOutputSchema, type DescriptionOutput } from "@/lib/description-output";
import {
  diffPartial,
  toPartialDescription,
  type PartialDescription,
} from "@/lib/description-stream";
import type {
  DescriptionDto,
  GenerationErrorCode,
  GenerationEvent,
} from "@/lib/generation-events";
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
import {
  AiError,
  AiOutputError,
  resolveModel,
  streamObject,
  type AiErrorCode,
  type Effort,
  type StreamUsage,
} from "./ai";
import {
  finishGenerationAttempt,
  reserveGenerationAttempt,
  type AttemptPhoto,
  type GenerationQuota,
} from "./generation-quota";
import { ImageFetchError } from "./image-fetch";
import { parsePartialJson } from "./partial-json";
import { assertShopWritable } from "./shops";
import { loadProductPhoto, photoNoticeCode, type ProductPhoto } from "./product-photo";

// Room for adaptive thinking plus ~250 words of HTML and the other fields
// (the first real call used 1,776 output tokens; thinking counts toward this
// cap). Low effort: the model thinks less, so the first field appears sooner.
// See docs/plans/task-4-product-page.md §0.
const MAX_TOKENS = 4000;
const EFFORT: Effort = "low";

// Deltas are batched so the client gets at most ~20 updates a second.
const DELTA_INTERVAL_MS = 50;

// The product does not exist or belongs to another shop; callers cannot tell
// which, so product ids from other shops are not revealed.
export class ProductNotFoundError extends Error {
  name = "ProductNotFoundError";
}

export interface GenerateDescriptionInput {
  /** The signed-in user; the daily limits are per user. */
  userId: string;
  shopId: string;
  productId: string;
  /** Aborting it stops the Claude request; nothing is saved. */
  signal?: AbortSignal;
  /**
   * Send the product's photo to Claude too (task 5). Ignored when the product
   * has no usable image; a photo that can't be loaded never fails the
   * generation: it continues from the text, with a "notice" event.
   */
  usePhoto?: boolean;
}

export interface DescriptionGeneration {
  attemptId: string;
  /** Today's quota, including this attempt. */
  quota: GenerationQuota;
  /** Ends with "done" or "error" (none after a cancel); never throws. */
  events: AsyncIterable<GenerationEvent>;
}

export function toDescriptionDto(row: ProductDescriptionRow): DescriptionDto {
  return {
    id: row.id,
    productId: row.productId,
    version: row.version,
    status: row.status,
    title: row.title,
    shortDescription: row.shortDescription,
    longDescription: row.longDescription,
    bullets: row.bullets,
    metaDescription: row.metaDescription,
    language: row.language,
    source: row.source,
    parentId: row.parentId,
    model: row.model,
    photoUsed: row.photoUsed,
    createdAt: row.createdAt.toISOString(),
  };
}

const PUBLIC_ERROR_CODES: Record<Exclude<AiErrorCode, "cancelled">, GenerationErrorCode> = {
  spend_limit_workspace: "spend_limit",
  spend_limit_org: "spend_limit",
  spend_limit_tier: "spend_limit",
  rate_limited: "rate_limited",
  overloaded: "overloaded",
  api_error: "api_error",
  network: "network",
  refusal: "refusal",
  max_tokens: "max_tokens",
  invalid_output: "invalid_output",
  config: "unavailable",
};

// The code a client gets for an AI error (spend limits are one message).
export function publicErrorCode(code: Exclude<AiErrorCode, "cancelled">): GenerationErrorCode {
  return PUBLIC_ERROR_CODES[code];
}

const NO_USAGE: StreamUsage = { inputTokens: 0, outputTokens: 0, thinkingTokens: null };

interface Prepared {
  attemptId: string;
  quota: GenerationQuota;
  core: AsyncGenerator<GenerationEvent>;
}

// Ownership check, then the quota reservation. Throws ProductNotFoundError
// (before anything is recorded) or QuotaExceededError.
async function prepare({
  userId,
  shopId,
  productId,
  signal,
  usePhoto = false,
}: GenerateDescriptionInput): Promise<Prepared> {
  // Before the quota: a request for the demo shop reserves no attempt.
  await assertShopWritable(shopId);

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

  const { attemptId, quota } = await reserveGenerationAttempt({
    userId,
    shopId,
    productId,
    model: resolveModel(),
  });

  async function* core(): AsyncGenerator<GenerationEvent> {
    let finished = false;
    let retries = 0;
    // Claude is called only after the photo step; before that nothing is billed.
    let claudeCalled = false;
    // Recorded with every outcome, so a failed attempt keeps it too.
    let photoRecord: AttemptPhoto = { status: "off" };
    const finish = async (...args: Parameters<typeof finishGenerationAttempt>) => {
      finished = true;
      await finishGenerationAttempt(...args);
    };

    try {
      yield { type: "started", remaining: quota.remaining };

      // The product photo, when asked for and the product has a usable one.
      let photo: ProductPhoto | null = null;
      const photoUrl = usePhoto ? usablePhotoUrl(product.imageUrl) : null;
      if (photoUrl) {
        const loaded = await loadProductPhoto(photoUrl, { signal }).catch((error: unknown) => {
          if (error instanceof ImageFetchError && error.code === "cancelled") {
            throw new AiError("The generation was cancelled while loading the photo", "cancelled");
          }
          throw error;
        });
        if (loaded.ok) {
          photo = loaded.photo;
          photoRecord = {
            status: "used",
            url: photoUrl,
            width: photo.width,
            height: photo.height,
            bytes: photo.bytes,
            tokens: photo.tokens,
          };
        } else {
          photoRecord = { status: "failed", url: photoUrl, error: loaded.reason };
          yield { type: "notice", code: photoNoticeCode(loaded.reason) };
        }
      }
      const withPhoto = { photo: photo !== null };

      let buffer = "";
      let sent: PartialDescription = {};
      let lastSentAt = 0;
      const flush = function* (): Generator<GenerationEvent> {
        const partial = toPartialDescription(parsePartialJson(buffer));
        const deltas = diffPartial(sent, partial);
        if (deltas.length === 0) return;
        sent = partial;
        lastSentAt = Date.now();
        yield { type: "delta", deltas };
      };

      claudeCalled = true;
      const generation = streamObject(buildDescriptionPrompt(product, language, withPhoto), descriptionOutputSchema, {
        system: descriptionSystemPrompt(language, withPhoto),
        maxTokens: MAX_TOKENS,
        effort: EFFORT,
        signal,
        ...(photo && { images: [{ mediaType: photo.mediaType, base64: photo.base64 }] }),
      });
      for await (const event of generation) {
        if (event.type === "text") {
          buffer += event.text;
          if (Date.now() - lastSentAt >= DELTA_INTERVAL_MS) yield* flush();
        } else if (event.type === "retry") {
          yield* flush();
          retries++;
          buffer = "";
          sent = {};
          yield { type: "retrying" };
        } else {
          yield* flush();
          const saved = await save(event.data, {
            usage: event.usage,
            model: event.model,
            stopReason: event.stopReason,
            apiCalls: event.apiCalls,
            photoUsed: photo !== null,
          });
          finished = true;
          yield { type: "done", description: toDescriptionDto(saved), remaining: quota.remaining };
        }
      }
    } catch (error) {
      if (!finished) {
        const code = error instanceof AiError ? error.code : "internal";
        await finish(attemptId, {
          status: code === "cancelled" ? "cancelled" : "failed",
          usage: error instanceof AiError ? error.usage : NO_USAGE,
          apiCalls: code === "config" || !claudeCalled ? 0 : retries + 1,
          errorCode: code,
          photo: photoRecord,
        }).catch((finishError: unknown) => console.error("Could not record the failed attempt", finishError));
      }
      throw error;
    } finally {
      // The consumer stopped reading (e.g. the client went away) before the end.
      if (!finished) {
        await finish(attemptId, {
          status: "cancelled",
          usage: NO_USAGE,
          apiCalls: claudeCalled ? retries + 1 : 0,
          errorCode: "cancelled",
          photo: photoRecord,
        }).catch((finishError: unknown) => console.error("Could not record the cancelled attempt", finishError));
      }
    }

    // Sanitizes and saves the output as the next draft version; the attempt is
    // marked succeeded in the same transaction.
    async function save(
      data: DescriptionOutput,
      call: { usage: StreamUsage; model: string; stopReason: string | null; apiCalls: number; photoUsed: boolean },
    ): Promise<ProductDescriptionRow> {
      const longDescription = sanitizeDescriptionHtml(data.longDescription);
      if (!hasDescriptionText(longDescription)) {
        throw new AiOutputError("longDescription has no text after sanitizing", "invalid_output", call.usage);
      }

      return db.transaction(async (tx) => {
        const [saved] = await tx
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
            photoUsed: call.photoUsed,
            model: call.model,
            inputTokens: call.usage.inputTokens,
            outputTokens: call.usage.outputTokens,
          })
          .returning();
        await finishGenerationAttempt(
          attemptId,
          {
            status: "succeeded",
            model: call.model,
            usage: call.usage,
            apiCalls: call.apiCalls,
            stopReason: call.stopReason,
            descriptionId: saved.id,
            photo: photoRecord,
          },
          tx,
        );
        return saved;
      });
    }
  }

  return { attemptId, quota, core: core() };
}

// Turns failures into a final "error" event, so a streaming door never has to
// handle exceptions mid-stream. A cancel ends silently: nobody is listening.
async function* safeEvents(core: AsyncGenerator<GenerationEvent>): AsyncGenerator<GenerationEvent> {
  try {
    yield* core;
  } catch (error) {
    if (error instanceof AiError) {
      if (error.code !== "cancelled") yield { type: "error", code: publicErrorCode(error.code) };
      return;
    }
    console.error("Description generation failed", error);
    yield { type: "error", code: "unavailable" };
  }
}

// Starts a streamed generation of one of the shop's products, in the shop's
// description language. Ownership and the daily limits are checked before
// anything streams (ProductNotFoundError, QuotaExceededError); everything
// after that arrives as events. The result is saved as a new draft version;
// existing versions, including an approved one, are untouched.
export async function startDescriptionGeneration(
  input: GenerateDescriptionInput,
): Promise<DescriptionGeneration> {
  const { attemptId, quota, core } = await prepare(input);
  return { attemptId, quota, events: safeEvents(core) };
}

// The same generation without streaming, for doors that just want the saved
// row. Throws ProductNotFoundError, QuotaExceededError, or an AiError
// (AiOutputError, AiRefusalError, …) whose code says what went wrong.
export async function generateDescription(input: GenerateDescriptionInput): Promise<ProductDescriptionRow> {
  const { core } = await prepare(input);
  for await (const event of core) {
    if (event.type === "done") {
      const [saved] = await db
        .select()
        .from(productDescriptions)
        .where(eq(productDescriptions.id, event.description.id));
      return saved;
    }
  }
  throw new Error("Description generation ended without a result");
}
