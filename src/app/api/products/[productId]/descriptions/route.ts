import { headers } from "next/headers";
import { z } from "zod";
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
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return error(401, "Trebuie să fii autentificat.");
  }

  const params = paramsSchema.safeParse(await ctx.params);
  if (!params.success) {
    return error(400, "Identificatorul produsului nu este valid.");
  }

  const shop = await getShopForOwner(session.user.id);
  if (!shop) {
    return error(404, "Produsul nu a fost găsit.");
  }

  try {
    const description = await generateDescription({
      shopId: shop.id,
      productId: params.data.productId,
    });
    return Response.json(description, { status: 201 });
  } catch (err) {
    if (err instanceof ProductNotFoundError) {
      return error(404, "Produsul nu a fost găsit.");
    }
    if (err instanceof AiOutputError || err instanceof AiRefusalError) {
      return error(
        502,
        "Nu am putut genera o descriere validă. Încearcă din nou.",
      );
    }
    throw err;
  }
}
