import { z } from "zod";
import { createEventStreamParser, InvalidStreamEventError } from "./generation-events";
import type { GenerationAction, UiErrorCode } from "./generation-state";

// Browser side of a streamed generation: POSTs to the stream route, reads the
// server-sent events and dispatches them into generationReducer. Every way a
// run can end becomes exactly one terminal action (an event, "failed",
// "quotaExceeded" or "cancelled"); it never throws.

export function generationStreamUrl(productId: string): string {
  return `/api/products/${productId}/descriptions/stream`;
}

// The 429 body of the stream route (src/app/api/products/[productId]/descriptions/door.ts).
const quotaBodySchema = z.object({
  code: z.enum(["quota_user", "quota_global"]),
  resetsAt: z.iso.datetime(),
});

const STATUS_CODES: Record<number, UiErrorCode> = {
  401: "unauthorized",
  404: "not_found",
};

export interface RunGenerationInput {
  productId: string;
  /** Aborting it cancels the run (and, on the server, the Claude request). */
  signal: AbortSignal;
  /** Send the product photo to Claude too (task 5); the server ignores it without a usable photo. */
  usePhoto?: boolean;
  dispatch: (action: GenerationAction) => void;
  fetch?: typeof fetch;
}

export async function runGeneration({
  productId,
  signal,
  usePhoto = false,
  dispatch,
  fetch: fetchFn = fetch,
}: RunGenerationInput): Promise<void> {
  const cancelled = () => dispatch({ type: "cancelled" });

  let response: Response;
  try {
    response = await fetchFn(generationStreamUrl(productId), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usePhoto }),
      signal,
    });
  } catch {
    if (signal.aborted) cancelled();
    else dispatch({ type: "failed", code: "network" });
    return;
  }
  if (signal.aborted) {
    await response.body?.cancel().catch(() => {});
    cancelled();
    return;
  }

  if (!response.ok) {
    if (response.status === 429) {
      const body = quotaBodySchema.safeParse(await response.json().catch(() => null));
      if (body.success) {
        dispatch({
          type: "quotaExceeded",
          scope: body.data.code === "quota_user" ? "user" : "global",
          resetsAt: body.data.resetsAt,
        });
        return;
      }
    }
    dispatch({ type: "failed", code: STATUS_CODES[response.status] ?? "unavailable" });
    return;
  }

  if (!response.body) {
    dispatch({ type: "failed", code: "network" });
    return;
  }

  const reader = response.body.getReader();
  // A pending read only ends when the reader is cancelled.
  const onAbort = () => void reader.cancel().catch(() => {});
  signal.addEventListener("abort", onAbort, { once: true });
  const decoder = new TextDecoder();
  const parser = createEventStreamParser();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (signal.aborted) return cancelled();
      if (done) break;
      for (const event of parser.push(decoder.decode(value, { stream: true }))) {
        dispatch({ type: "event", event });
        if (signal.aborted) return cancelled();
        if (event.type === "done" || event.type === "error") {
          await reader.cancel().catch(() => {});
          return;
        }
      }
    }
    // The connection closed before the server said how the run ended.
    dispatch({ type: "failed", code: "network" });
  } catch (error) {
    if (signal.aborted) cancelled();
    else dispatch({ type: "failed", code: error instanceof InvalidStreamEventError ? "unavailable" : "network" });
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}
