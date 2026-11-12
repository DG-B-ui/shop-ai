import { APIUserAbortError } from "@anthropic-ai/sdk";

// A stand-in for the SDK's MessageStream (client.messages.stream): async
// iteration over the raw stream events plus finalMessage(). Tests never call
// the real API.

export interface FakeStreamOptions {
  /** Text deltas, in order; joined they form the response text. */
  chunks?: string[];
  stopReason?: string;
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  thinkingTokens?: number | null;
  /** Thrown before any event, like an HTTP error on the initial request. */
  error?: unknown;
  /** Thrown after this many text deltas, like an error event mid-stream. */
  failAfter?: { chunks: number; error: unknown };
}

export const FAKE_MODEL = "claude-haiku-5-5-20261001";

export function fakeMessageStream(options: FakeStreamOptions, signal?: AbortSignal) {
  const {
    chunks = [],
    stopReason = "end_turn",
    model = FAKE_MODEL,
    inputTokens = 400,
    outputTokens = 300,
    thinkingTokens = null,
  } = options;
  const text = chunks.join("");
  const outputTokensDetails = thinkingTokens === null ? null : { thinking_tokens: thinkingTokens };

  let failure: unknown = null;

  async function* events() {
    const checkAbort = () => {
      if (signal?.aborted) throw new APIUserAbortError();
    };
    checkAbort();
    if (options.error) throw options.error;
    yield {
      type: "message_start",
      message: { model, usage: { input_tokens: inputTokens, output_tokens: 1 } },
    };
    yield { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } };
    for (const [i, chunk] of chunks.entries()) {
      if (options.failAfter && i === options.failAfter.chunks) throw options.failAfter.error;
      // Let the consumer run (and possibly abort) between deltas.
      await Promise.resolve();
      checkAbort();
      yield { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: chunk } };
    }
    if (options.failAfter && options.failAfter.chunks >= chunks.length) throw options.failAfter.error;
    yield { type: "content_block_stop", index: 0 };
    yield {
      type: "message_delta",
      delta: { stop_reason: stopReason },
      usage: { output_tokens: outputTokens, output_tokens_details: outputTokensDetails },
    };
    yield { type: "message_stop" };
  }

  let consumed = false;
  return {
    async *[Symbol.asyncIterator]() {
      consumed = true;
      try {
        yield* events();
      } catch (error) {
        failure = error;
        throw error;
      }
    },
    async finalMessage() {
      if (!consumed) {
        for await (const _ of this) void _;
      }
      if (failure) throw failure;
      return {
        model,
        stop_reason: stopReason,
        content: text === "" ? [] : [{ type: "text", text }],
        usage: {
          input_tokens: inputTokens,
          output_tokens: outputTokens,
          output_tokens_details: outputTokensDetails,
        },
      };
    },
  };
}

// Splits a JSON string into small chunks, the way the API streams it.
export function chunked(text: string, size = 7): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < text.length; i += size) chunks.push(text.slice(i, i + size));
  return chunks;
}
