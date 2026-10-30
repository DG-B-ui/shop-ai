import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  AiOutputError,
  AiRefusalError,
  DEFAULT_MODEL,
  generateObject,
  generateText,
} from "./ai";

// The real SDK is never called: the default export is replaced with a fake client.
const { create, constructorArgs } = vi.hoisted(() => ({
  create: vi.fn(),
  constructorArgs: [] as unknown[],
}));

vi.mock("@anthropic-ai/sdk", () => ({
  default: class FakeAnthropic {
    messages = { create };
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
