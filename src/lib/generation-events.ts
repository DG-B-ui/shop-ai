import { z } from "zod";
import { DESCRIPTION_LANGUAGES } from "./description-language";
import { DESCRIPTION_SOURCES } from "./description-source";
import { fieldDeltaSchema } from "./description-stream";

// Events of a streamed description generation, sent as server-sent events by
// POST /api/products/[productId]/descriptions/stream. Shared by the route
// (encode) and the browser (parse), so it stays free of server code.

// Error codes the client can show a message for. The service maps its
// internal AI error codes onto these.
export const GENERATION_ERROR_CODES = [
  "spend_limit",
  "rate_limited",
  "overloaded",
  "api_error",
  "network",
  "refusal",
  "max_tokens",
  "invalid_output",
  "unavailable",
] as const;
export type GenerationErrorCode = (typeof GENERATION_ERROR_CODES)[number];

// Why the product photo was not used (task 5). Not errors: the generation
// continues from the text alone, and the owner is told why.
export const PHOTO_NOTICE_CODES = ["photo_unreachable", "photo_unsupported", "photo_too_large"] as const;
export type PhotoNoticeCode = (typeof PHOTO_NOTICE_CODES)[number];

// The saved description as the client receives it.
export const descriptionDtoSchema = z.object({
  id: z.uuid(),
  productId: z.uuid(),
  version: z.number().int().positive(),
  status: z.enum(["draft", "approved"]),
  title: z.string(),
  shortDescription: z.string(),
  longDescription: z.string(),
  bullets: z.array(z.string()),
  metaDescription: z.string(),
  language: z.enum(DESCRIPTION_LANGUAGES),
  source: z.enum(DESCRIPTION_SOURCES),
  /** The version an edit was based on; null unless source is "edited". */
  parentId: z.uuid().nullable(),
  /** Null for edited versions. */
  model: z.string().nullable(),
  /** The product photo was sent to Claude (task 5); false for edits. */
  photoUsed: z.boolean(),
  createdAt: z.iso.datetime(),
});
export type DescriptionDto = z.infer<typeof descriptionDtoSchema>;

const remaining = z.number().int().min(0);

export const generationEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("started"), remaining }),
  z.object({ type: z.literal("delta"), deltas: z.array(fieldDeltaSchema) }),
  z.object({ type: z.literal("retrying") }),
  z.object({ type: z.literal("notice"), code: z.enum(PHOTO_NOTICE_CODES) }),
  z.object({ type: z.literal("done"), description: descriptionDtoSchema, remaining }),
  z.object({ type: z.literal("error"), code: z.enum(GENERATION_ERROR_CODES) }),
]);
export type GenerationEvent = z.infer<typeof generationEventSchema>;

export function encodeEvent(event: GenerationEvent): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

export class InvalidStreamEventError extends Error {
  name = "InvalidStreamEventError";
}

function parseFrame(frame: string): GenerationEvent | null {
  let name: string | null = null;
  const data: string[] = [];
  for (const line of frame.split("\n")) {
    if (line === "" || line.startsWith(":")) continue;
    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    const value = colon === -1 ? "" : line.slice(colon + 1).replace(/^ /, "");
    if (field === "event") name = value;
    else if (field === "data") data.push(value);
  }
  if (name === null && data.length === 0) return null; // comments only

  let json: unknown;
  try {
    json = JSON.parse(data.join("\n"));
  } catch {
    throw new InvalidStreamEventError(`Event "${name}" has data that is not JSON`);
  }
  const result = generationEventSchema.safeParse(json);
  if (!result.success) {
    throw new InvalidStreamEventError(`Invalid "${name}" event: ${z.prettifyError(result.error)}`);
  }
  if (name !== null && name !== result.data.type) {
    throw new InvalidStreamEventError(`Event name "${name}" does not match type "${result.data.type}"`);
  }
  return result.data;
}

// Incremental parser: push decoded text chunks as they arrive; complete events
// come back in order, and an unfinished event is held until its blank line.
export function createEventStreamParser() {
  let buffer = "";
  // A "\r" at the end of a chunk may be the first half of "\r\n".
  let heldCarriageReturn = false;
  return {
    push(chunk: string): GenerationEvent[] {
      let text = (heldCarriageReturn ? "\r" : "") + chunk;
      heldCarriageReturn = text.endsWith("\r");
      if (heldCarriageReturn) text = text.slice(0, -1);
      buffer += text.replace(/\r\n?/g, "\n");
      const events: GenerationEvent[] = [];
      let end: number;
      while ((end = buffer.indexOf("\n\n")) !== -1) {
        const frame = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const event = parseFrame(frame);
        if (event) events.push(event);
      }
      return events;
    },
  };
}
