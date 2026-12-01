import { encodeEvent } from "@/lib/generation-events";
import { startDescriptionGeneration } from "@/server/services/descriptions";
import { readDescriptionRequest, serviceErrorResponse } from "../door";

// A generation takes ~5–20 s; this leaves room for the validation retry.
export const maxDuration = 60;

// Generates a new draft description and streams its progress as server-sent
// events (src/lib/generation-events.ts). Errors before the stream starts
// (auth, not found, daily limits) are JSON responses; later ones arrive as
// an "error" event. Closing the connection aborts the Claude request.
export async function POST(
  request: Request,
  ctx: RouteContext<"/api/products/[productId]/descriptions/stream">,
) {
  const req = await readDescriptionRequest(request, ctx.params);
  if (req instanceof Response) return req;

  // Aborted when the client disconnects or the response stream is cancelled.
  const abort = new AbortController();
  if (request.signal.aborted) abort.abort();
  request.signal.addEventListener("abort", () => abort.abort(), { once: true });

  let run;
  try {
    run = await startDescriptionGeneration({
      userId: req.userId,
      shopId: req.shopId,
      productId: req.productId,
      usePhoto: req.usePhoto,
      signal: abort.signal,
    });
  } catch (err) {
    const response = serviceErrorResponse(req.t, err);
    if (response) return response;
    throw err;
  }

  const events = run.events[Symbol.asyncIterator]();
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await events.next();
        if (next.done) controller.close();
        else controller.enqueue(encoder.encode(encodeEvent(next.value)));
      } catch (error) {
        controller.error(error);
      }
    },
    async cancel() {
      abort.abort();
      await events.return?.(undefined);
    },
  });

  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
