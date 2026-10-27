import Anthropic from "@anthropic-ai/sdk";

// The only module that talks to the Anthropic API (see CLAUDE.md, rule 2).

export const DEFAULT_MODEL = "claude-haiku-5-5";
const DEFAULT_MAX_TOKENS = 16000;

export interface GenerateTextOptions {
  model?: string;
  maxTokens?: number;
  system?: string;
}

export async function generateText(
  prompt: string,
  options: GenerateTextOptions = {},
): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not set; add it to .env.local");
  }

  const client = new Anthropic({ apiKey });
  const response = await client.messages.create({
    model: options.model ?? DEFAULT_MODEL,
    max_tokens: options.maxTokens ?? DEFAULT_MAX_TOKENS,
    ...(options.system !== undefined && { system: options.system }),
    messages: [{ role: "user", content: prompt }],
  });

  if (response.stop_reason === "refusal") {
    throw new Error("Claude refused to answer this prompt");
  }

  const textBlocks = response.content.filter(
    (block): block is Anthropic.TextBlock => block.type === "text",
  );
  if (textBlocks.length === 0) {
    throw new Error("Claude returned no text");
  }

  return textBlocks.map((block) => block.text).join("");
}
