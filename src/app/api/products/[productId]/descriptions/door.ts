import { headers } from "next/headers";
import { z } from "zod";
import { apiTranslator, localeFromCookieHeader } from "@/i18n/api-locale";
import { auth } from "@/server/auth";
import { AiError, type AiErrorCode } from "@/server/services/ai";
import { ProductNotFoundError } from "@/server/services/descriptions";
import { QuotaExceededError } from "@/server/services/generation-quota";
import { getShopForOwner } from "@/server/services/shops";

// Shared by the JSON and the streaming description routes: the session, the
// product id and the shop come from the request; service errors become
// translated JSON responses. No business logic here.

type Translator = ReturnType<typeof apiTranslator>;

export interface DescriptionRequest {
  t: Translator;
  userId: string;
  shopId: string;
  productId: string;
}

const paramsSchema = z.object({ productId: z.uuid() });

function jsonError(status: number, message: string, extra: Record<string, unknown> = {}) {
  return Response.json({ error: message, ...extra }, { status });
}

// The signed-in user's request for one product id, or the error response.
export async function readDescriptionRequest(
  params: Promise<{ productId: string }>,
): Promise<DescriptionRequest | Response> {
  const requestHeaders = await headers();
  const t = apiTranslator(localeFromCookieHeader(requestHeaders.get("cookie")));

  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) return jsonError(401, t("unauthorized"));

  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) return jsonError(400, t("invalidProductId"));

  // shopId always comes from the session, never from the request.
  const shop = await getShopForOwner(session.user.id);
  if (!shop) return jsonError(404, t("productNotFound"));

  return { t, userId: session.user.id, shopId: shop.id, productId: parsed.data.productId };
}

type ApiErrorKey = Parameters<Translator>[0];

const AI_ERRORS: Record<AiErrorCode, { status: number; key: ApiErrorKey }> = {
  spend_limit_workspace: { status: 503, key: "spendLimit" },
  spend_limit_org: { status: 503, key: "spendLimit" },
  spend_limit_tier: { status: 503, key: "spendLimit" },
  rate_limited: { status: 503, key: "rateLimited" },
  overloaded: { status: 503, key: "overloaded" },
  network: { status: 503, key: "network" },
  config: { status: 503, key: "unavailable" },
  api_error: { status: 502, key: "unavailable" },
  refusal: { status: 502, key: "refusal" },
  max_tokens: { status: 502, key: "maxTokens" },
  invalid_output: { status: 502, key: "generationFailed" },
  // The client went away; nobody reads this.
  cancelled: { status: 499, key: "unavailable" },
};

// The JSON response for an error the services throw, or null if it is not
// one of theirs (callers rethrow it).
export function serviceErrorResponse(t: Translator, error: unknown): Response | null {
  if (error instanceof ProductNotFoundError) return jsonError(404, t("productNotFound"));
  if (error instanceof QuotaExceededError) {
    return jsonError(429, t(error.scope === "user" ? "quotaUser" : "quotaGlobal"), {
      code: error.scope === "user" ? "quota_user" : "quota_global",
      resetsAt: error.resetsAt.toISOString(),
    });
  }
  if (error instanceof AiError) {
    const { status, key } = AI_ERRORS[error.code];
    return jsonError(status, t(key));
  }
  return null;
}
