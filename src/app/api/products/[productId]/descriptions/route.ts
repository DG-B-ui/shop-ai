import { headers } from "next/headers";
import { z } from "zod";
import { apiTranslator, localeFromCookieHeader } from "@/i18n/api-locale";
import { auth } from "@/server/auth";
import { AiOutputError, AiRefusalError } from "@/server/services/ai";
import {
  generateDescription,
  ProductNotFoundError,
} from "@/server/services/descriptions";
import { getShopForOwner } from "@/server/services/shops";

const paramsSchema = z.object({ productId: z.uuid() });

function error(status: number, message: string) {
  return Response.json({ error: message }, { status });
}

// Generates a new draft description for one of the signed-in owner's products.
export async function POST(
  _request: Request,
  ctx: RouteContext<"/api/products/[productId]/descriptions">,
) {
  const requestHeaders = await headers();
  const t = apiTranslator(localeFromCookieHeader(requestHeaders.get("cookie")));

  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) {
    return error(401, t("unauthorized"));
  }

  const params = paramsSchema.safeParse(await ctx.params);
  if (!params.success) {
    return error(400, t("invalidProductId"));
  }

  const shop = await getShopForOwner(session.user.id);
  if (!shop) {
    return error(404, t("productNotFound"));
  }

  try {
    const description = await generateDescription({
      shopId: shop.id,
      productId: params.data.productId,
    });
    return Response.json(description, { status: 201 });
  } catch (err) {
    if (err instanceof ProductNotFoundError) {
      return error(404, t("productNotFound"));
    }
    if (err instanceof AiOutputError || err instanceof AiRefusalError) {
      return error(502, t("generationFailed"));
    }
    throw err;
  }
}
