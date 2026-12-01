import {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  APIUserAbortError,
  AuthenticationError,
  BadRequestError,
  InternalServerError,
  RateLimitError,
} from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { chunked, FAKE_MODEL, fakeMessageStream } from "./__fixtures__/anthropic-stream";
import {
  AiError,
  AiOutputError,
  AiRefusalError,
  DEFAULT_MODEL,
  generateObject,
  generateText,
  streamObject,
  type StreamObjectEvent,
} from "./ai";

// The real SDK is never called: the default export is replaced with a fake
// client; the SDK's error classes stay real.
const { create, stream, constructorArgs } = vi.hoisted(() => ({
  create: vi.fn(),
  stream: vi.fn(),
  constructorArgs: [] as unknown[],
}));

vi.mock("@anthropic-ai/sdk", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@anthropic-ai/sdk")>()),
  default: class FakeAnthropic {
    messages = { create, stream };
    constructor(options: unknown) {
      constructorArgs.push(options);
    }
  },
}));

function mockResponse(
  content: Array<Record<string, unknown>>,
  stop_reason = "end_turn",
) {
  create.mockResolvedValueOnce({ content, stop_reason });
}

describe("generateText", () => {
  beforeEach(() => {
    create.mockReset();
    constructorArgs.length = 0;
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns the text from the response", async () => {
    mockResponse([{ type: "text", text: "Descriere produs" }]);

    await expect(generateText("Scrie o descriere")).resolves.toBe(
      "Descriere produs",
    );
  });

  it("sends the prompt as one user message with the default model and max tokens", async () => {
    mockResponse([{ type: "text", text: "ok" }]);

    await generateText("Scrie o descriere");

    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({
      model: DEFAULT_MODEL,
      max_tokens: 16000,
      messages: [{ role: "user", content: "Scrie o descriere" }],
    });
  });

  it("passes model, maxTokens and system overrides through", async () => {
    mockResponse([{ type: "text", text: "ok" }]);

    await generateText("Scrie o descriere", {
      model: "claude-sonnet-5-5",
      maxTokens: 500,
      system: "Ești un copywriter.",
    });

    expect(create).toHaveBeenCalledWith({
      model: "claude-sonnet-5-5",
      max_tokens: 500,
      system: "Ești un copywriter.",
      messages: [{ role: "user", content: "Scrie o descriere" }],
    });
  });

  it("joins multiple text blocks and ignores non-text blocks", async () => {
    mockResponse([
      { type: "thinking", thinking: "", signature: "sig" },
      { type: "text", text: "Prima parte. " },
      { type: "text", text: "A doua parte." },
    ]);

    await expect(generateText("prompt")).resolves.toBe(
      "Prima parte. A doua parte.",
    );
  });

  it("passes the API key from the environment to the SDK client", async () => {
    mockResponse([{ type: "text", text: "ok" }]);

    await generateText("prompt");

    expect(constructorArgs).toEqual([{ apiKey: "test-key" }]);
  });

  it("throws without calling the SDK when ANTHROPIC_API_KEY is missing", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");

    await expect(generateText("prompt")).rejects.toThrow(/ANTHROPIC_API_KEY/);
    expect(create).not.toHaveBeenCalled();
  });

  it("throws when the model refuses", async () => {
    mockResponse([], "refusal");

    await expect(generateText("prompt")).rejects.toThrow(/refus/i);
  });

  it("throws when the response has no text", async () => {
    mockResponse([{ type: "thinking", thinking: "", signature: "sig" }]);

    await expect(generateText("prompt")).rejects.toThrow(/no text/i);
  });
});

describe("model selection", () => {
  beforeEach(() => {
    create.mockReset();
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses ANTHROPIC_MODEL when it is set", async () => {
    vi.stubEnv("ANTHROPIC_MODEL", "claude-sonnet-5-5");
    mockResponse([{ type: "text", text: "ok" }]);

    await generateText("prompt");

    expect(create.mock.calls[0][0].model).toBe("claude-sonnet-5-5");
  });

  it("falls back to DEFAULT_MODEL when ANTHROPIC_MODEL is empty", async () => {
    vi.stubEnv("ANTHROPIC_MODEL", "");
    mockResponse([{ type: "text", text: "ok" }]);

    await generateText("prompt");

    expect(create.mock.calls[0][0].model).toBe(DEFAULT_MODEL);
  });

  it("prefers an explicit model option over ANTHROPIC_MODEL", async () => {
    vi.stubEnv("ANTHROPIC_MODEL", "claude-sonnet-5-5");
    mockResponse([{ type: "text", text: "ok" }]);

    await generateText("prompt", { model: "claude-opus-5-5" });

    expect(create.mock.calls[0][0].model).toBe("claude-opus-5-5");
  });
});

describe("generateObject", () => {
  const schema = z.object({
    title: z.string().min(1).max(10),
    count: z.number().int(),
  });

  function mockMessage({
    text,
    stop_reason = "end_turn",
    model = "claude-haiku-5-5-20261001",
    input_tokens = 100,
    output_tokens = 50,
  }: {
    text?: string;
    stop_reason?: string;
    model?: string;
    input_tokens?: number;
    output_tokens?: number;
  }) {
    create.mockResolvedValueOnce({
      content: text === undefined ? [] : [{ type: "text", text }],
      stop_reason,
      model,
      usage: { input_tokens, output_tokens },
    });
  }

  beforeEach(() => {
    create.mockReset();
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.stubEnv("ANTHROPIC_MODEL", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns the parsed data, the response model and the token usage", async () => {
    mockMessage({ text: JSON.stringify({ title: "Cană", count: 3 }) });

    await expect(generateObject("prompt", schema)).resolves.toEqual({
      data: { title: "Cană", count: 3 },
      model: "claude-haiku-5-5-20261001",
      usage: { inputTokens: 100, outputTokens: 50 },
    });
  });

  it("requests structured output with the schema, system prompt and max tokens", async () => {
    mockMessage({ text: JSON.stringify({ title: "Cană", count: 3 }) });

    await generateObject("Scrie JSON", schema, {
      system: "Ești un copywriter.",
      maxTokens: 2000,
    });

    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({
      model: DEFAULT_MODEL,
      max_tokens: 2000,
      system: "Ești un copywriter.",
      messages: [{ role: "user", content: "Scrie JSON" }],
      output_config: {
        format: {
          type: "json_schema",
          schema: expect.objectContaining({ type: "object" }),
        },
      },
    });
  });

  it("retries once with the previous output and the validation errors", async () => {
    const invalid = JSON.stringify({ title: "Un titlu mult prea lung", count: 3 });
    mockMessage({ text: invalid });
    mockMessage({ text: JSON.stringify({ title: "Cană", count: 3 }) });

    await generateObject("Scrie JSON", schema);

    expect(create).toHaveBeenCalledTimes(2);
    const retry = create.mock.calls[1][0];
    expect(retry.messages).toHaveLength(3);
    expect(retry.messages[0]).toEqual({ role: "user", content: "Scrie JSON" });
    expect(retry.messages[1]).toEqual({ role: "assistant", content: invalid });
    expect(retry.messages[2].role).toBe("user");
    expect(retry.messages[2].content).toContain("title");
    expect(retry.output_config).toEqual(create.mock.calls[0][0].output_config);
  });

  it("sums the token usage of both calls when the retry succeeds", async () => {
    mockMessage({ text: "nu este JSON", input_tokens: 100, output_tokens: 50 });
    mockMessage({
      text: JSON.stringify({ title: "Cană", count: 3 }),
      input_tokens: 180,
      output_tokens: 40,
    });

    await expect(generateObject("prompt", schema)).resolves.toEqual({
      data: { title: "Cană", count: 3 },
      model: "claude-haiku-5-5-20261001",
      usage: { inputTokens: 280, outputTokens: 90 },
    });
  });

  it("throws AiOutputError when the retry is also invalid", async () => {
    mockMessage({ text: "nu este JSON" });
    mockMessage({ text: JSON.stringify({ title: "Cană" }) });

    await expect(generateObject("prompt", schema)).rejects.toBeInstanceOf(
      AiOutputError,
    );
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("throws AiOutputError without retrying when the output hits max_tokens", async () => {
    mockMessage({ text: '{"title": "Ca', stop_reason: "max_tokens" });

    await expect(generateObject("prompt", schema)).rejects.toBeInstanceOf(
      AiOutputError,
    );
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("throws AiOutputError when the retry hits max_tokens", async () => {
    mockMessage({ text: "nu este JSON" });
    mockMessage({ text: '{"title": "Ca', stop_reason: "max_tokens" });

    await expect(generateObject("prompt", schema)).rejects.toBeInstanceOf(
      AiOutputError,
    );
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("throws AiRefusalError without retrying when the model refuses", async () => {
    mockMessage({ stop_reason: "refusal" });

    await expect(generateObject("prompt", schema)).rejects.toBeInstanceOf(
      AiRefusalError,
    );
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("throws without calling the SDK when ANTHROPIC_API_KEY is missing", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");

    await expect(generateObject("prompt", schema)).rejects.toThrow(
      /ANTHROPIC_API_KEY/,
    );
    expect(create).not.toHaveBeenCalled();
  });
});

describe("streamObject", () => {
  const schema = z.object({
    title: z.string().min(1).max(10),
    count: z.number().int(),
  });
  const valid = JSON.stringify({ title: "Cană", count: 3 });
  const tooLong = JSON.stringify({ title: "Un titlu mult prea lung", count: 3 });

  type Options = Parameters<typeof fakeMessageStream>[0];
  function mockStream(options: Options) {
    stream.mockImplementationOnce((_params: unknown, requestOptions?: { signal?: AbortSignal }) =>
      fakeMessageStream(options, requestOptions?.signal),
    );
  }

  async function collect<T>(generator: AsyncGenerator<StreamObjectEvent<T>>) {
    const events: StreamObjectEvent<T>[] = [];
    try {
      for await (const event of generator) events.push(event);
      return { events, error: undefined };
    } catch (error) {
      return { events, error };
    }
  }

  const errorBody = (type: string, message: string, details?: Record<string, unknown>) => ({
    type: "error",
    error: { type, message, ...(details && { details }) },
  });

  beforeEach(() => {
    create.mockReset();
    stream.mockReset();
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.stubEnv("ANTHROPIC_MODEL", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("yields the text deltas, then the parsed data with model and usage", async () => {
    mockStream({ chunks: chunked(valid), inputTokens: 100, outputTokens: 50, thinkingTokens: 20 });

    const { events, error } = await collect(streamObject("prompt", schema));

    expect(error).toBeUndefined();
    const texts = events.flatMap((event) => (event.type === "text" ? [event.text] : []));
    expect(texts.join("")).toBe(valid);
    expect(events.at(-1)).toEqual({
      type: "final",
      data: { title: "Cană", count: 3 },
      model: FAKE_MODEL,
      usage: { inputTokens: 100, outputTokens: 50, thinkingTokens: 20 },
      stopReason: "end_turn",
      apiCalls: 1,
    });
  });

  it("streams the same request as generateObject, with the abort signal", async () => {
    mockStream({ chunks: [valid] });
    const controller = new AbortController();

    await collect(
      streamObject("Scrie JSON", schema, {
        system: "Ești un copywriter.",
        maxTokens: 2000,
        signal: controller.signal,
      }),
    );

    expect(stream).toHaveBeenCalledTimes(1);
    expect(stream).toHaveBeenCalledWith(
      {
        model: DEFAULT_MODEL,
        max_tokens: 2000,
        system: "Ești un copywriter.",
        messages: [{ role: "user", content: "Scrie JSON" }],
        output_config: {
          format: { type: "json_schema", schema: expect.objectContaining({ type: "object" }) },
        },
      },
      { signal: controller.signal },
    );
  });

  it("sends effort inside output_config and the thinking mode when given", async () => {
    mockStream({ chunks: [valid] });

    await collect(streamObject("prompt", schema, { effort: "low", thinking: "disabled" }));

    const params = stream.mock.calls[0][0];
    expect(params.output_config.effort).toBe("low");
    expect(params.thinking).toEqual({ type: "disabled" });
  });

  describe("with images", () => {
    const image = { mediaType: "image/jpeg" as const, base64: "/9j/4AAQSkZJRg==" };
    const imageBlock = {
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: "/9j/4AAQSkZJRg==" },
    };

    it("sends each image as a base64 block before the text, in one user message", async () => {
      mockStream({ chunks: [valid] });

      await collect(streamObject("Scrie JSON", schema, { images: [image] }));

      expect(stream.mock.calls[0][0].messages).toEqual([
        { role: "user", content: [imageBlock, { type: "text", text: "Scrie JSON" }] },
      ]);
    });

    it("sends the image again in the validation retry", async () => {
      mockStream({ chunks: [tooLong] });
      mockStream({ chunks: [valid] });

      await collect(streamObject("Scrie JSON", schema, { images: [image] }));

      const retry = stream.mock.calls[1][0];
      expect(retry.messages[0]).toEqual({
        role: "user",
        content: [imageBlock, { type: "text", text: "Scrie JSON" }],
      });
      expect(retry.messages).toHaveLength(3);
    });

    it("keeps the plain string content when there are no images", async () => {
      mockStream({ chunks: [valid] });

      await collect(streamObject("Scrie JSON", schema, { images: [] }));

      expect(stream.mock.calls[0][0].messages).toEqual([{ role: "user", content: "Scrie JSON" }]);
    });
  });

  it("retries once with the previous output and the errors, streaming again", async () => {
    mockStream({ chunks: chunked(tooLong), inputTokens: 100, outputTokens: 50, thinkingTokens: 10 });
    mockStream({ chunks: chunked(valid), inputTokens: 180, outputTokens: 40, thinkingTokens: 5 });

    const { events, error } = await collect(streamObject("Scrie JSON", schema));

    expect(error).toBeUndefined();
    expect(stream).toHaveBeenCalledTimes(2);
    const retry = stream.mock.calls[1][0];
    expect(retry.messages).toHaveLength(3);
    expect(retry.messages[0]).toEqual({ role: "user", content: "Scrie JSON" });
    expect(retry.messages[1]).toEqual({ role: "assistant", content: tooLong });
    expect(retry.messages[2].role).toBe("user");
    expect(retry.messages[2].content).toContain("title");
    expect(retry.output_config).toEqual(stream.mock.calls[0][0].output_config);

    const retryIndex = events.findIndex((event) => event.type === "retry");
    expect(retryIndex).toBeGreaterThan(0);
    const afterRetry = events.slice(retryIndex + 1).flatMap((event) => (event.type === "text" ? [event.text] : []));
    expect(afterRetry.join("")).toBe(valid);
    expect(events.at(-1)).toMatchObject({
      type: "final",
      usage: { inputTokens: 280, outputTokens: 90, thinkingTokens: 15 },
      apiCalls: 2,
    });
  });

  it("fails with invalid_output when the retry is also invalid", async () => {
    mockStream({ chunks: ["nu este JSON"], inputTokens: 100, outputTokens: 50 });
    mockStream({ chunks: [JSON.stringify({ title: "Cană" })], inputTokens: 150, outputTokens: 30 });

    const { error } = await collect(streamObject("prompt", schema));

    expect(error).toBeInstanceOf(AiOutputError);
    expect(error).toMatchObject({ code: "invalid_output", usage: { inputTokens: 250, outputTokens: 80 } });
    expect(stream).toHaveBeenCalledTimes(2);
  });

  it("fails with max_tokens without retrying", async () => {
    mockStream({ chunks: ['{"title": "Ca'], stopReason: "max_tokens" });

    const { error } = await collect(streamObject("prompt", schema));

    expect(error).toBeInstanceOf(AiOutputError);
    expect(error).toMatchObject({ code: "max_tokens" });
    expect(stream).toHaveBeenCalledTimes(1);
  });

  it("fails with refusal without retrying", async () => {
    mockStream({ chunks: [], stopReason: "refusal" });

    const { error } = await collect(streamObject("prompt", schema));

    expect(error).toBeInstanceOf(AiRefusalError);
    expect(error).toMatchObject({ code: "refusal" });
    expect(stream).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      "the workspace spend limit (400)",
      new BadRequestError(
        400,
        errorBody(
          "invalid_request_error",
          "You have reached your specified workspace API usage limits. You will regain access on 2026-12-01 at 00:00 UTC.",
        ),
        undefined,
        new Headers(),
      ),
      "spend_limit_workspace",
    ],
    [
      "the organization spend limit (400)",
      new BadRequestError(
        400,
        errorBody(
          "invalid_request_error",
          "You have reached your specified API usage limits. You will regain access on 2026-12-01 at 00:00 UTC.",
        ),
        undefined,
        new Headers(),
      ),
      "spend_limit_org",
    ],
    [
      "the tier spend cap (429 enforced_spend_limit_reached)",
      new RateLimitError(
        429,
        errorBody(
          "rate_limit_error",
          "You have reached your API usage limits: your organization has crossed its monthly API usage threshold.",
          { error_code: "enforced_spend_limit_reached" },
        ),
        undefined,
        new Headers(),
      ),
      "spend_limit_tier",
    ],
    [
      "a rate limit (429)",
      new RateLimitError(429, errorBody("rate_limit_error", "Number of requests exceeded"), undefined, new Headers()),
      "rate_limited",
    ],
    [
      "another 400",
      new BadRequestError(400, errorBody("invalid_request_error", "max_tokens: too large"), undefined, new Headers()),
      "api_error",
    ],
    [
      "overloaded (529)",
      new InternalServerError(529, errorBody("overloaded_error", "Overloaded"), undefined, new Headers()),
      "overloaded",
    ],
    [
      "a server error (500)",
      new InternalServerError(500, errorBody("api_error", "Internal server error"), undefined, new Headers()),
      "api_error",
    ],
    [
      "an invalid API key (401)",
      new AuthenticationError(401, errorBody("authentication_error", "invalid x-api-key"), undefined, new Headers()),
      "config",
    ],
    ["a connection error", new APIConnectionError({ message: "fetch failed" }), "network"],
    ["a timeout", new APIConnectionTimeoutError(), "network"],
    ["an abort", new APIUserAbortError(), "cancelled"],
  ])("classifies %s and never retries it", async (_label, apiError, code) => {
    mockStream({ error: apiError });

    const { error } = await collect(streamObject("prompt", schema));

    expect(error).toBeInstanceOf(AiError);
    expect(error).toMatchObject({ code, usage: { inputTokens: 0, outputTokens: 0 } });
    expect((error as AiError).cause).toBe(apiError);
    expect(stream).toHaveBeenCalledTimes(1);
  });

  it("keeps the partial usage when the stream fails midway", async () => {
    const overloaded = new APIError(
      undefined,
      errorBody("overloaded_error", "Overloaded"),
      undefined,
      undefined,
      "overloaded_error",
    );
    mockStream({ chunks: chunked(valid), inputTokens: 120, failAfter: { chunks: 2, error: overloaded } });

    const { events, error } = await collect(streamObject("prompt", schema));

    expect(events.filter((event) => event.type === "text")).toHaveLength(2);
    expect(error).toMatchObject({ code: "overloaded", usage: { inputTokens: 120, outputTokens: 1 } });
    expect(stream).toHaveBeenCalledTimes(1);
  });

  it("stops with cancelled when the signal is aborted mid-stream", async () => {
    mockStream({ chunks: chunked(valid) });
    const controller = new AbortController();

    const events: StreamObjectEvent<unknown>[] = [];
    let caught: unknown;
    try {
      for await (const event of streamObject("prompt", schema, { signal: controller.signal })) {
        events.push(event);
        controller.abort();
      }
    } catch (error) {
      caught = error;
    }

    expect(events).toHaveLength(1);
    expect(caught).toMatchObject({ code: "cancelled" });
    expect(stream).toHaveBeenCalledTimes(1);
  });

  it("fails with config without calling the SDK when ANTHROPIC_API_KEY is missing", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");

    const { error } = await collect(streamObject("prompt", schema));

    expect(error).toMatchObject({ code: "config", message: expect.stringMatching(/ANTHROPIC_API_KEY/) });
    expect(stream).not.toHaveBeenCalled();
  });
});
