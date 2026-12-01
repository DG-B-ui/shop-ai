import { generateDescription } from "@/server/services/descriptions";
import { readDescriptionRequest, serviceErrorResponse } from "./door";

// Generates a new draft description for one of the signed-in owner's
// products and returns it when done (the streaming variant is ./stream).
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/products/[productId]/descriptions">,
) {
  const req = await readDescriptionRequest(request, ctx.params);
  if (req instanceof Response) return req;

  try {
    const description = await generateDescription({
      userId: req.userId,
      shopId: req.shopId,
      productId: req.productId,
      usePhoto: req.usePhoto,
      signal: request.signal,
    });
    return Response.json(description, { status: 201 });
  } catch (err) {
    const response = serviceErrorResponse(req.t, err);
    if (response) return response;
    throw err;
  }
}
