import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

// The only module that talks to the Anthropic API (see CLAUDE.md, rule 2).

export const DEFAULT_MODEL = "claude-haiku-5-5";
const DEFAULT_MAX_TOKENS = 16000;

// Claude declined to answer (stop_reason "refusal").
export class AiRefusalError extends Error {
  name = "AiRefusalError";
}

// Claude answered, but the answer is unusable: cut off, not JSON, or not
// matching the expected schema.
export class AiOutputError extends Error {
  name = "AiOutputError";
}

export interface GenerateTextOptions {
  model?: string;
  maxTokens?: number;
  system?: string;
}

export interface AiUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface GenerateObjectResult<T> {
  data: T;
  // The model id reported by the API (may be more specific than the one requested).
  model: string;
  // Summed over every call made, including the retry.
  usage: AiUsage;
}

// An explicit option wins, then ANTHROPIC_MODEL, then the default.
function resolveModel(model: string | undefined): string {
  return model ?? (process.env.ANTHROPIC_MODEL || DEFAULT_MODEL);
}

function createClient(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not set; add it to .env.local");
  }
  return new Anthropic({ apiKey });
}

function textOf(response: Anthropic.Message): string {
  if (response.stop_reason === "refusal") {
    throw new AiRefusalError("Claude refused to answer this prompt");
  }

  const textBlocks = response.content.filter(
    (block): block is Anthropic.TextBlock => block.type === "text",
  );
  if (textBlocks.length === 0) {
    throw new Error("Claude returned no text");
  }

  return textBlocks.map((block) => block.text).join("");
}

export async function generateText(
  prompt: string,
  options: GenerateTextOptions = {},
): Promise<string> {
  const client = createClient();
  const response = await client.messages.create({
    model: resolveModel(options.model),
    max_tokens: options.maxTokens ?? DEFAULT_MAX_TOKENS,
    ...(options.system !== undefined && { system: options.system }),
    messages: [{ role: "user", content: prompt }],
  });

  return textOf(response);
}

type ParseResult<T> = { success: true; data: T } | { success: false; error: string };

function parseOutput<T>(text: string, schema: z.ZodType<T>): ParseResult<T> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    return {
      success: false,
      error: `The response is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
  const result = schema.safeParse(json);
  return result.success
    ? { success: true, data: result.data }
    : { success: false, error: z.prettifyError(result.error) };
}

// Asks for JSON matching `schema` (structured outputs) and validates it with
// Zod, since the API does not enforce every constraint (e.g. max lengths). If
// validation fails, retries once, showing Claude its answer and the errors.
// A refusal or a response cut off at max_tokens is not retried.
export async function generateObject<T>(
  prompt: string,
  schema: z.ZodType<T>,
  options: GenerateTextOptions = {},
): Promise<GenerateObjectResult<T>> {
  const client = createClient();
  const params = {
    model: resolveModel(options.model),
    max_tokens: options.maxTokens ?? DEFAULT_MAX_TOKENS,
    ...(options.system !== undefined && { system: options.system }),
    output_config: {
      format: { type: "json_schema" as const, schema: zodOutputFormat(schema).schema },
    },
  };
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: prompt }];
  const usage: AiUsage = { inputTokens: 0, outputTokens: 0 };

  const MAX_ATTEMPTS = 2;
  for (let attempt = 1; ; attempt++) {
    const response = await client.messages.create({
      ...params,
      messages: [...messages],
    });
    usage.inputTokens += response.usage.input_tokens;
    usage.outputTokens += response.usage.output_tokens;

    if (response.stop_reason === "max_tokens") {
      throw new AiOutputError(
        `Claude's response was cut off at ${params.max_tokens} tokens`,
      );
    }
    const text = textOf(response);
    const result = parseOutput(text, schema);
    if (result.success) {
      return { data: result.data, model: response.model, usage };
    }
    if (attempt === MAX_ATTEMPTS) {
      throw new AiOutputError(
        `Claude's response failed validation after ${MAX_ATTEMPTS} attempts:\n${result.error}`,
      );
    }

    messages.push(
      { role: "assistant", content: text },
      {
        role: "user",
        content:
          "Your previous response does not match the required JSON schema:\n" +
          `${result.error}\n\n` +
          "Reply only with the corrected JSON object, following every rule from the instructions.",
      },
    );
  }
}
