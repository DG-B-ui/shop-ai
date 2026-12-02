import { headers } from "next/headers";
import { z } from "zod";
import { apiTranslator, localeFromCookieHeader } from "@/i18n/api-locale";
import { auth } from "@/server/auth";
import { AiError, type AiErrorCode } from "@/server/services/ai";
import { ProductNotFoundError } from "@/server/services/descriptions";
import { QuotaExceededError } from "@/server/services/generation-quota";
import { DemoShopReadOnlyError } from "@/server/services/shop-errors";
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
  /** From the optional JSON body; false when absent (task 5). */
  usePhoto: boolean;
}

const paramsSchema = z.object({ productId: z.uuid() });

// The optional body: { usePhoto?: boolean }. No body means no photo, so doors
// other than the product page (REST, MCP) opt in explicitly.
const bodySchema = z.strictObject({ usePhoto: z.boolean().optional() });

async function readBody(request: Request): Promise<z.infer<typeof bodySchema> | null> {
  const text = await request.text().catch(() => null);
  if (text === null) return null;
  if (text.trim() === "") return {};
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  const parsed = bodySchema.safeParse(json);
  return parsed.success ? parsed.data : null;
}

function jsonError(status: number, message: string, extra: Record<string, unknown> = {}) {
  return Response.json({ error: message, ...extra }, { status });
}

// The signed-in user's request for one product id, or the error response.
export async function readDescriptionRequest(
  request: Request,
  params: Promise<{ productId: string }>,
): Promise<DescriptionRequest | Response> {
  const requestHeaders = await headers();
  const t = apiTranslator(localeFromCookieHeader(requestHeaders.get("cookie")));

  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) return jsonError(401, t("unauthorized"));

  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) return jsonError(400, t("invalidProductId"));

  const body = await readBody(request);
  if (!body) return jsonError(400, t("invalidRequest"));

  // shopId always comes from the session, never from the request.
  const shop = await getShopForOwner(session.user.id);
  if (!shop) return jsonError(404, t("productNotFound"));

  return {
    t,
    userId: session.user.id,
    shopId: shop.id,
    productId: parsed.data.productId,
    usePhoto: body.usePhoto ?? false,
  };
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
  if (error instanceof DemoShopReadOnlyError) return jsonError(403, t("demoReadOnly"));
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
