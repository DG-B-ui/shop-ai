import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_MODEL, generateText } from "./ai";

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
