import { and, eq, gte, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { bucharestDayStart, nextBucharestMidnight } from "@/lib/bucharest-day";
import { db } from "../db/index";
import { generationAttempts } from "../db/schema";
import type { AiErrorCode, StreamUsage } from "./ai";

// Daily generation limits that protect the API credits: one per user and one
// for the whole app, per calendar day in Europe/Bucharest. Every attempt
// counts (success, failure, cancel), so failing or cancelling can't be used
// to get around them. The limits live in the service, so every door (UI,
// REST API, MCP) shares them.

export interface QuotaLimits {
  perUser: number;
  global: number;
}

const limit = (name: string, fallback: number) =>
  z
    .string()
    .optional()
    .transform((value, ctx) => {
      if (value === undefined || value.trim() === "") return fallback;
      const parsed = Number(value);
      if (!Number.isInteger(parsed) || parsed < 0) {
        ctx.addIssue({ code: "custom", message: `${name} must be a non-negative integer, got "${value}"` });
        return z.NEVER;
      }
      return parsed;
    });

const limitsSchema = z.object({
  GENERATION_DAILY_LIMIT_PER_USER: limit("GENERATION_DAILY_LIMIT_PER_USER", 10),
  GENERATION_DAILY_LIMIT_GLOBAL: limit("GENERATION_DAILY_LIMIT_GLOBAL", 200),
});

// Reads the limits from the environment; a malformed value throws rather than
// silently falling back, so a misconfiguration is noticed.
export function quotaLimitsFromEnv(env: Record<string, string | undefined> = process.env): QuotaLimits {
  const result = limitsSchema.safeParse(env);
  if (!result.success) throw new Error(z.prettifyError(result.error));
  return {
    perUser: result.data.GENERATION_DAILY_LIMIT_PER_USER,
    global: result.data.GENERATION_DAILY_LIMIT_GLOBAL,
  };
}

export type QuotaScope = "user" | "global";

export interface GenerationQuota {
  perUser: { limit: number; used: number };
  global: { limit: number; used: number };
  /** Generations the user can still start today. */
  remaining: number;
  /** The limit that is reached, the user's first; null when one is left. */
  blockedBy: QuotaScope | null;
  /** When today's counts reset (next midnight in Bucharest). */
  resetsAt: Date;
}

export class QuotaExceededError extends Error {
  name = "QuotaExceededError";

  constructor(
    readonly scope: QuotaScope,
    readonly resetsAt: Date,
  ) {
    super(`Daily generation limit reached (${scope})`);
  }
}

interface QuotaInput {
  userId: string;
  now?: Date;
  limits?: QuotaLimits;
}

type Executor = Pick<typeof db, "select">;

async function countToday(executor: Executor, userId: string, now: Date) {
  const [counts] = await executor
    .select({
      user: sql<number>`(count(*) filter (where ${eq(generationAttempts.userId, userId)}))::int`,
      global: sql<number>`count(*)::int`,
    })
    .from(generationAttempts)
    .where(
      and(
        gte(generationAttempts.createdAt, bucharestDayStart(now)),
        lt(generationAttempts.createdAt, nextBucharestMidnight(now)),
      ),
    );
  return counts;
}

function toQuota(used: { user: number; global: number }, limits: QuotaLimits, now: Date): GenerationQuota {
  const userLeft = Math.max(limits.perUser - used.user, 0);
  const globalLeft = Math.max(limits.global - used.global, 0);
  return {
    perUser: { limit: limits.perUser, used: used.user },
    global: { limit: limits.global, used: used.global },
    remaining: Math.min(userLeft, globalLeft),
    blockedBy: userLeft === 0 ? "user" : globalLeft === 0 ? "global" : null,
    resetsAt: nextBucharestMidnight(now),
  };
}

export async function getGenerationQuota({
  userId,
  now = new Date(),
  limits = quotaLimitsFromEnv(),
}: QuotaInput): Promise<GenerationQuota> {
  return toQuota(await countToday(db, userId, now), limits, now);
}

// One key for every reservation: the global cap involves all users, so a
// per-user lock would not protect it.
const QUOTA_LOCK = sql`hashtext('shop-ai:generation-quota')`;

export interface ReserveInput extends QuotaInput {
  shopId: string;
  productId: string;
  model: string;
}

// Checks both limits and records a pending attempt, atomically: a
// transaction-scoped advisory lock serializes the count-and-insert (held for
// milliseconds, never during the API call), so two concurrent requests can't
// both take the last free slot. Throws QuotaExceededError when a limit is
// reached. Returns the new attempt's id and the quota including it.
export async function reserveGenerationAttempt({
  userId,
  shopId,
  productId,
  model,
  now = new Date(),
  limits = quotaLimitsFromEnv(),
}: ReserveInput): Promise<{ attemptId: string; quota: GenerationQuota }> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${QUOTA_LOCK})`);
    const used = await countToday(tx, userId, now);
    const before = toQuota(used, limits, now);
    if (before.blockedBy) throw new QuotaExceededError(before.blockedBy, before.resetsAt);

    const [attempt] = await tx
      .insert(generationAttempts)
      .values({ userId, shopId, productId, model, status: "pending", createdAt: now })
      .returning({ id: generationAttempts.id });
    return {
      attemptId: attempt.id,
      quota: toQuota({ user: used.user + 1, global: used.global + 1 }, limits, now),
    };
  });
}

// The product photo of an attempt (task 5); see generation_attempts.
export interface AttemptPhoto {
  status: "off" | "used" | "failed";
  url?: string | null;
  error?: string | null;
  width?: number | null;
  height?: number | null;
  bytes?: number | null;
  tokens?: number | null;
}

export interface AttemptOutcome {
  status: "succeeded" | "failed" | "cancelled";
  model?: string;
  usage: StreamUsage;
  apiCalls: number;
  stopReason?: string | null;
  errorCode?: AiErrorCode | "internal" | null;
  descriptionId?: string | null;
  /** Left as it is (off) when not given. */
  photo?: AttemptPhoto;
}

type Updater = Pick<typeof db, "update">;

// Records how an attempt ended. `executor` lets the caller do it inside the
// transaction that saves the description.
export async function finishGenerationAttempt(
  attemptId: string,
  outcome: AttemptOutcome,
  executor: Updater = db,
): Promise<void> {
  await executor
    .update(generationAttempts)
    .set({
      status: outcome.status,
      ...(outcome.model !== undefined && { model: outcome.model }),
      inputTokens: outcome.usage.inputTokens,
      outputTokens: outcome.usage.outputTokens,
      thinkingTokens: outcome.usage.thinkingTokens,
      apiCalls: outcome.apiCalls,
      stopReason: outcome.stopReason ?? null,
      errorCode: outcome.errorCode ?? null,
      descriptionId: outcome.descriptionId ?? null,
      ...(outcome.photo && {
        photoStatus: outcome.photo.status,
        photoUrl: outcome.photo.url ?? null,
        photoError: outcome.photo.error ?? null,
        photoWidth: outcome.photo.width ?? null,
        photoHeight: outcome.photo.height ?? null,
        photoBytes: outcome.photo.bytes ?? null,
        photoTokens: outcome.photo.tokens ?? null,
      }),
      finishedAt: new Date(),
    })
    .where(eq(generationAttempts.id, attemptId));
}
