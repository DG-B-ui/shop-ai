import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../db/index";
import { generationAttempts } from "../db/schema";
import { addAttempt, addDescription, createProduct, createShop, createUser } from "../db/test/fixtures";
import {
  finishGenerationAttempt,
  getGenerationQuota,
  QuotaExceededError,
  quotaLimitsFromEnv,
  reserveGenerationAttempt,
  type QuotaLimits,
} from "./generation-quota";

// 2026-11-12 14:00 in Bucharest (UTC+2): the day runs 2026-11-11T22:00Z to 2026-11-12T22:00Z.
const NOW = new Date("2026-11-12T12:00:00Z");
const TODAY = new Date("2026-11-12T08:00:00Z");
const YESTERDAY_LATE = new Date("2026-11-11T21:59:00Z"); // 23:59 local, the previous day
const LIMITS: QuotaLimits = { perUser: 10, global: 200 };

async function addAttempts(count: number, values: Parameters<typeof addAttempt>[0]) {
  if (count === 0) return;
  await db.insert(generationAttempts).values(
    Array.from({ length: count }, () => ({
      status: "succeeded" as const,
      model: "test-model",
      createdAt: TODAY,
      ...values,
    })),
  );
}

async function attemptsOf(userId: string) {
  return db.select().from(generationAttempts).where(eq(generationAttempts.userId, userId));
}

describe("quotaLimitsFromEnv", () => {
  it("defaults to 10 per user and 200 in total", () => {
    expect(quotaLimitsFromEnv({})).toEqual({ perUser: 10, global: 200 });
  });

  it("reads both variables, including 0", () => {
    expect(
      quotaLimitsFromEnv({ GENERATION_DAILY_LIMIT_PER_USER: "3", GENERATION_DAILY_LIMIT_GLOBAL: "0" }),
    ).toEqual({ perUser: 3, global: 0 });
  });

  it.each(["-1", "abc", "1.5"])("throws on an invalid value (%s)", (value) => {
    expect(() => quotaLimitsFromEnv({ GENERATION_DAILY_LIMIT_PER_USER: value })).toThrow(
      /GENERATION_DAILY_LIMIT_PER_USER/,
    );
  });
});

describe("reserveGenerationAttempt", () => {
  let shopId: string;
  let productId: string;

  beforeEach(async () => {
    await createUser("ana");
    await createUser("bob");
    shopId = (await createShop()).id;
    productId = (await createProduct(shopId)).id;
  });

  const reserve = (userId = "ana", limits = LIMITS) =>
    reserveGenerationAttempt({ userId, shopId, productId, model: "claude-haiku-5-5", now: NOW, limits });

  it("inserts a pending attempt and returns the quota after it", async () => {
    const { attemptId, quota } = await reserve();

    const [row] = await attemptsOf("ana");
    expect(row).toMatchObject({
      id: attemptId,
      userId: "ana",
      shopId,
      productId,
      status: "pending",
      model: "claude-haiku-5-5",
      createdAt: NOW,
    });
    expect(quota).toMatchObject({ perUser: { limit: 10, used: 1 }, remaining: 9, blockedBy: null });
  });

  it("allows the user's 10th attempt and refuses the 11th", async () => {
    await addAttempts(9, { userId: "ana" });
    await reserve();

    const error = await reserve().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(QuotaExceededError);
    expect(error).toMatchObject({ scope: "user", resetsAt: new Date("2026-11-12T22:00:00Z") });
    expect(await attemptsOf("ana")).toHaveLength(10);
  });

  it("counts failed, cancelled and pending attempts too", async () => {
    await addAttempts(4, { userId: "ana", status: "failed" });
    await addAttempts(4, { userId: "ana", status: "cancelled" });
    await addAttempts(2, { userId: "ana", status: "pending" });

    await expect(reserve()).rejects.toMatchObject({ scope: "user" });
  });

  it("does not count other users' attempts against the user", async () => {
    await addAttempts(10, { userId: "bob" });

    await expect(reserve()).resolves.toMatchObject({ quota: { perUser: { used: 1 } } });
  });

  it("allows the 200th attempt of the day and refuses the 201st for everyone", async () => {
    await addAttempts(199, { userId: "bob" });
    await reserve();

    await expect(reserve()).rejects.toMatchObject({ scope: "global" });
  });

  it("counts attempts whose user, shop or product was deleted against the global cap", async () => {
    await addAttempts(200, { userId: null, shopId: null, productId: null });

    await expect(reserve()).rejects.toMatchObject({ scope: "global" });
  });

  it("does not count attempts from the previous Bucharest day", async () => {
    await addAttempts(10, { userId: "ana", createdAt: YESTERDAY_LATE });

    await expect(reserve()).resolves.toMatchObject({ quota: { perUser: { used: 1 } } });
  });

  it("does not count sample descriptions (model \"sample\")", async () => {
    for (let version = 1; version <= 12; version++) {
      await addDescription(productId, version, "draft", { model: "sample" });
    }

    await expect(reserve()).resolves.toMatchObject({ quota: { perUser: { used: 1 } } });
  });

  it("refuses everything when a limit is 0", async () => {
    await expect(reserve("ana", { perUser: 0, global: 200 })).rejects.toMatchObject({ scope: "user" });
    await expect(reserve("ana", { perUser: 10, global: 0 })).rejects.toMatchObject({ scope: "global" });
    expect(await attemptsOf("ana")).toHaveLength(0);
  });

  // Opens pool connections first, so the concurrent requests really overlap
  // instead of being serialized by connection setup.
  const warmPool = () => Promise.all(Array.from({ length: 5 }, () => db.execute(sql`select 1`)));

  it("lets only one of several concurrent requests take the user's last slot", async () => {
    await addAttempts(9, { userId: "ana" });
    await warmPool();

    const results = await Promise.allSettled(Array.from({ length: 5 }, () => reserve()));

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejected = results.filter((result) => result.status === "rejected");
    expect(rejected).toHaveLength(4);
    for (const result of rejected) expect(result.reason).toBeInstanceOf(QuotaExceededError);
    expect(await attemptsOf("ana")).toHaveLength(10);
  });

  it("lets only one of two concurrent users take the last global slot", async () => {
    await addAttempts(199, { userId: null });
    await warmPool();

    const results = await Promise.allSettled([reserve("ana"), reserve("bob")]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await db.$count(generationAttempts)).toBe(200);
  });
});

describe("getGenerationQuota", () => {
  beforeEach(async () => {
    await createUser("ana");
  });

  it("reports usage, remaining and the reset time", async () => {
    await addAttempts(3, { userId: "ana" });
    await addAttempts(50, { userId: null });

    await expect(getGenerationQuota({ userId: "ana", now: NOW, limits: LIMITS })).resolves.toEqual({
      perUser: { limit: 10, used: 3 },
      global: { limit: 200, used: 53 },
      remaining: 7,
      blockedBy: null,
      resetsAt: new Date("2026-11-12T22:00:00Z"),
    });
  });

  it("takes the lower of the two remaining counts", async () => {
    await addAttempts(198, { userId: null });

    await expect(getGenerationQuota({ userId: "ana", now: NOW, limits: LIMITS })).resolves.toMatchObject({
      remaining: 2,
      blockedBy: null,
    });
  });

  it("says which limit blocks, the user's first", async () => {
    await addAttempts(10, { userId: "ana" });
    await addAttempts(190, { userId: null });

    await expect(getGenerationQuota({ userId: "ana", now: NOW, limits: LIMITS })).resolves.toMatchObject({
      remaining: 0,
      blockedBy: "user",
    });
  });

  it("reports the global block when only the global cap is reached", async () => {
    await addAttempts(200, { userId: null });

    await expect(getGenerationQuota({ userId: "ana", now: NOW, limits: LIMITS })).resolves.toMatchObject({
      remaining: 0,
      blockedBy: "global",
    });
  });
});

describe("finishGenerationAttempt", () => {
  it("records the outcome, usage and finish time", async () => {
    await createUser("ana");
    const attempt = await addAttempt({ userId: "ana", status: "pending", apiCalls: 0 });

    await finishGenerationAttempt(attempt.id, {
      status: "failed",
      model: "claude-haiku-5-5-20261001",
      usage: { inputTokens: 120, outputTokens: 7, thinkingTokens: 3 },
      apiCalls: 1,
      stopReason: null,
      errorCode: "overloaded",
    });

    const [row] = await attemptsOf("ana");
    expect(row).toMatchObject({
      status: "failed",
      model: "claude-haiku-5-5-20261001",
      inputTokens: 120,
      outputTokens: 7,
      thinkingTokens: 3,
      apiCalls: 1,
      stopReason: null,
      errorCode: "overloaded",
      descriptionId: null,
    });
    expect(row.finishedAt).toBeInstanceOf(Date);
  });
});
