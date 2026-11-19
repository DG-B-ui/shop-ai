import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import ro from "../../messages/ro.json";
import { GENERATION_ERROR_CODES } from "./generation-events";
import { INITIAL_GENERATION_STATE, UI_ERROR_CODES } from "./generation-state";
import { effectiveQuota, GENERATION_ERROR_UI, type QuotaView } from "./generation-ui";

describe("GENERATION_ERROR_UI", () => {
  it("covers every error code the stream and the client can produce", () => {
    expect(new Set(Object.keys(GENERATION_ERROR_UI))).toEqual(new Set(UI_ERROR_CODES));
    for (const code of GENERATION_ERROR_CODES) expect(UI_ERROR_CODES).toContain(code);
  });

  it("every code has a message in both languages", () => {
    for (const { messageKey } of Object.values(GENERATION_ERROR_UI)) {
      expect(en.ApiErrors).toHaveProperty(messageKey);
      expect(ro.ApiErrors).toHaveProperty(messageKey);
    }
  });

  it.each(["rate_limited", "overloaded", "api_error", "network", "invalid_output", "max_tokens"] as const)(
    "%s offers a retry",
    (code) => {
      expect(GENERATION_ERROR_UI[code].retry).toBe(true);
    },
  );

  it.each([
    "spend_limit",
    "quota_user",
    "quota_global",
    "refusal",
    "unavailable",
    "not_found",
    "unauthorized",
  ] as const)("%s offers no retry", (code) => {
    expect(GENERATION_ERROR_UI[code].retry).toBe(false);
  });

  it("maps codes onto the existing API error messages", () => {
    expect(GENERATION_ERROR_UI.spend_limit.messageKey).toBe("spendLimit");
    expect(GENERATION_ERROR_UI.invalid_output.messageKey).toBe("generationFailed");
    expect(GENERATION_ERROR_UI.quota_global.messageKey).toBe("quotaGlobal");
  });
});

describe("effectiveQuota", () => {
  const server: QuotaView = { remaining: 5, blockedBy: null, resetsAt: "2026-11-12T22:00:00.000Z" };

  it("uses the server's quota before any run", () => {
    expect(effectiveQuota(server, INITIAL_GENERATION_STATE)).toEqual(server);
  });

  it("takes the lower of the server's and the latest event's remaining count", () => {
    expect(effectiveQuota(server, { remaining: 4, quotaBlock: null }).remaining).toBe(4);
    // After router.refresh() the server value is newer and lower.
    expect(effectiveQuota({ ...server, remaining: 3 }, { remaining: 4, quotaBlock: null }).remaining).toBe(3);
  });

  it("is blocked by the user's limit when nothing is left and the server doesn't say why", () => {
    expect(effectiveQuota(server, { remaining: 0, quotaBlock: null })).toMatchObject({
      remaining: 0,
      blockedBy: "user",
    });
  });

  it("keeps the server's reason", () => {
    expect(effectiveQuota({ ...server, remaining: 0, blockedBy: "global" }, INITIAL_GENERATION_STATE)).toMatchObject({
      blockedBy: "global",
    });
  });

  it("a 429 before the stream wins, with its own reset time", () => {
    const resetsAt = "2026-11-13T22:00:00.000Z";
    expect(
      effectiveQuota(server, { remaining: 0, quotaBlock: { scope: "global", resetsAt } }),
    ).toEqual({ remaining: 0, blockedBy: "global", resetsAt });
  });
});
