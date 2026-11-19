import type messages from "../../messages/ro.json";
import type { GenerationState, QuotaScope, UiErrorCode } from "./generation-state";

// What the product page shows for a generation: the message and whether a
// "Try again" button makes sense, per error code, and the daily quota after
// the latest run.

export type ApiErrorKey = keyof (typeof messages)["ApiErrors"];

export interface ErrorUi {
  /** A key in the ApiErrors messages, shared with the JSON routes. */
  messageKey: ApiErrorKey;
  /** Whether trying again right away can succeed. */
  retry: boolean;
}

export const GENERATION_ERROR_UI: Record<UiErrorCode, ErrorUi> = {
  rate_limited: { messageKey: "rateLimited", retry: true },
  overloaded: { messageKey: "overloaded", retry: true },
  api_error: { messageKey: "unavailable", retry: true },
  network: { messageKey: "network", retry: true },
  invalid_output: { messageKey: "generationFailed", retry: true },
  max_tokens: { messageKey: "maxTokens", retry: true },
  // Retrying can't help: the monthly budget, the daily limits, the same
  // product refused again, or a configuration problem.
  spend_limit: { messageKey: "spendLimit", retry: false },
  quota_user: { messageKey: "quotaUser", retry: false },
  quota_global: { messageKey: "quotaGlobal", retry: false },
  refusal: { messageKey: "refusal", retry: false },
  unavailable: { messageKey: "unavailable", retry: false },
  not_found: { messageKey: "productNotFound", retry: false },
  unauthorized: { messageKey: "unauthorized", retry: false },
};

// The daily quota as the client gets it from the page.
export interface QuotaView {
  remaining: number;
  /** The limit that is reached, the user's first; null when one is left. */
  blockedBy: QuotaScope | null;
  /** ISO time of the next reset (midnight in Bucharest). */
  resetsAt: string;
}

// The quota to show: the server's (from the page, fresh after
// router.refresh()) combined with what the latest run reported. Both only go
// down during a day, so the lower count is the newer one.
export function effectiveQuota(
  server: QuotaView,
  state: Pick<GenerationState, "remaining" | "quotaBlock">,
): QuotaView {
  if (state.quotaBlock) {
    return { remaining: 0, blockedBy: state.quotaBlock.scope, resetsAt: state.quotaBlock.resetsAt };
  }
  const remaining = state.remaining === null ? server.remaining : Math.min(server.remaining, state.remaining);
  return {
    remaining,
    blockedBy: server.blockedBy ?? (remaining === 0 ? "user" : null),
    resetsAt: server.resetsAt,
  };
}
