import Anthropic, {
  APIConnectionError,
  APIError,
  APIUserAbortError,
} from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

// The only module that talks to the Anthropic API (see CLAUDE.md, rule 2).

export const DEFAULT_MODEL = "claude-haiku-5-5";
const DEFAULT_MAX_TOKENS = 16000;

// Why an AI call failed. Spend limits are reported as 400 (workspace or
// organization limit you set) or as a 429 with
// error_code "enforced_spend_limit_reached" (the tier's monthly cap):
// https://platform.claude.com/docs/en/api/rate-limits#setting-your-own-spend-limit
export type AiErrorCode =
  | "spend_limit_workspace"
  | "spend_limit_org"
  | "spend_limit_tier"
  | "rate_limited"
  | "overloaded"
  | "api_error"
  | "network"
  | "refusal"
  | "max_tokens"
  | "invalid_output"
  | "cancelled"
  | "config";

export interface AiUsage {
  inputTokens: number;
  outputTokens: number;
}

// Usage of a streamed call. thinkingTokens is part of outputTokens; null when
// the API did not report it.
export interface StreamUsage extends AiUsage {
  thinkingTokens: number | null;
}

// Every AI failure carries a code and the tokens used before it happened.
export class AiError extends Error {
  name = "AiError";
  readonly code: AiErrorCode;
  readonly usage: StreamUsage;

  constructor(
    message: string,
    code: AiErrorCode,
    usage: StreamUsage = { inputTokens: 0, outputTokens: 0, thinkingTokens: null },
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.code = code;
    this.usage = usage;
  }
}

// Claude declined to answer (stop_reason "refusal").
export class AiRefusalError extends AiError {
  name = "AiRefusalError";

  constructor(message: string, usage?: StreamUsage) {
    super(message, "refusal", usage);
  }
}

// Claude answered, but the answer is unusable: cut off, not JSON, or not
// matching the expected schema.
export class AiOutputError extends AiError {
  name = "AiOutputError";

  constructor(message: string, code: "invalid_output" | "max_tokens" = "invalid_output", usage?: StreamUsage) {
    super(message, code, usage);
  }
}

export interface GenerateTextOptions {
  model?: string;
  maxTokens?: number;
  system?: string;
}

export interface GenerateObjectResult<T> {
  data: T;
  // The model id reported by the API (may be more specific than the one requested).
  model: string;
  // Summed over every call made, including the retry.
  usage: AiUsage;
}

// An explicit option wins, then ANTHROPIC_MODEL, then the default.
export function resolveModel(model?: string): string {
  return model ?? (process.env.ANTHROPIC_MODEL || DEFAULT_MODEL);
}

function createClient(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new AiError("ANTHROPIC_API_KEY is not set; add it to .env.local", "config");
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

// The two extra messages of the single retry: Claude's answer and the errors.
function retryMessages(previous: string, errors: string): Anthropic.MessageParam[] {
  return [
    { role: "assistant", content: previous },
    {
      role: "user",
      content:
        "Your previous response does not match the required JSON schema:\n" +
        `${errors}\n\n` +
        "Reply only with the corrected JSON object, following every rule from the instructions.",
    },
  ];
}

function structuredOutputConfig<T>(schema: z.ZodType<T>) {
  return { format: { type: "json_schema" as const, schema: zodOutputFormat(schema).schema } };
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
    output_config: structuredOutputConfig(schema),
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
        "max_tokens",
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

    messages.push(...retryMessages(text, result.error));
  }
}

const WORKSPACE_SPEND_LIMIT = "You have reached your specified workspace API usage limits";
const ORG_SPEND_LIMIT = "You have reached your specified API usage limits";

interface ErrorBody {
  type?: string;
  message?: string;
  details?: { error_code?: string };
}

// The `error` object of the API's JSON error body, if there is one.
function errorBodyOf(error: APIError): ErrorBody {
  const body = error.error as { error?: ErrorBody } | undefined;
  return body?.error ?? {};
}

function codeFor(error: unknown, signal: AbortSignal | undefined): AiErrorCode | null {
  if (error instanceof APIUserAbortError || signal?.aborted) return "cancelled";
  // Includes APIConnectionTimeoutError.
  if (error instanceof APIConnectionError) return "network";
  if (!(error instanceof APIError)) return null;

  const body = errorBodyOf(error);
  const message = body.message ?? "";
  if (error.status === 400 && body.type === "invalid_request_error") {
    if (message.startsWith(WORKSPACE_SPEND_LIMIT)) return "spend_limit_workspace";
    if (message.startsWith(ORG_SPEND_LIMIT)) return "spend_limit_org";
  }
  if (error.status === 429) {
    return body.details?.error_code === "enforced_spend_limit_reached" ? "spend_limit_tier" : "rate_limited";
  }
  // 529, or an overloaded_error event in the middle of a stream (no status).
  if (error.status === 529 || body.type === "overloaded_error" || error.type === "overloaded_error") {
    return "overloaded";
  }
  if (error.status === 401 || error.status === 403) return "config";
  return "api_error";
}

// Maps an SDK error onto an AiError with a code; returns null for errors that
// are not about the API call (bugs), which callers rethrow as they are.
export function classifyAiError(
  error: unknown,
  usage: StreamUsage,
  signal?: AbortSignal,
): AiError | null {
  if (error instanceof AiError) return error;
  const code = codeFor(error, signal);
  if (code === null) return null;
  const message = error instanceof Error ? error.message : String(error);
  return new AiError(`Claude API call failed (${code}): ${message}`, code, usage, { cause: error });
}

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

// An image sent along with the prompt (task 5), already base64-encoded.
export interface AiImage {
  mediaType: "image/jpeg" | "image/png" | "image/gif" | "image/webp";
  base64: string;
}

// The first user message: the prompt alone, or the images before it, as the
// vision guide recommends (images first, then the text).
function userContent(prompt: string, images: AiImage[]): Anthropic.MessageParam["content"] {
  if (images.length === 0) return prompt;
  return [
    ...images.map(
      (image): Anthropic.ImageBlockParam => ({
        type: "image",
        source: { type: "base64", media_type: image.mediaType, data: image.base64 },
      }),
    ),
    { type: "text", text: prompt },
  ];
}

export interface StreamObjectOptions extends GenerateTextOptions {
  signal?: AbortSignal;
  // output_config.effort; the model's default when omitted.
  effort?: Effort;
  // Sent only when given; "disabled" is rejected by some models (Sonnet 5.5,
  // Opus 5.5), so production code leaves it unset.
  thinking?: "adaptive" | "disabled";
  // Sent before the prompt in the first user message, and again in the retry.
  images?: AiImage[];
}

export type StreamObjectEvent<T> =
  | { type: "text"; text: string }
  | { type: "retry"; reason: string }
  | {
      type: "final";
      data: T;
      model: string;
      usage: StreamUsage;
      stopReason: string | null;
      apiCalls: number;
    };

function addUsage(total: StreamUsage, call: StreamUsage): void {
  total.inputTokens += call.inputTokens;
  total.outputTokens += call.outputTokens;
  if (call.thinkingTokens !== null) {
    total.thinkingTokens = (total.thinkingTokens ?? 0) + call.thinkingTokens;
  }
}

// generateObject, streamed: yields the raw JSON text as Claude writes it,
// then the validated object. Same rules: one retry (also streamed, announced
// by a "retry" event) on a validation failure, none on refusal or max_tokens.
// Every failure is an AiError carrying the tokens used so far; aborting
// `signal` aborts the request and fails with code "cancelled".
export async function* streamObject<T>(
  prompt: string,
  schema: z.ZodType<T>,
  options: StreamObjectOptions = {},
): AsyncGenerator<StreamObjectEvent<T>> {
  const { signal } = options;
  const usage: StreamUsage = { inputTokens: 0, outputTokens: 0, thinkingTokens: null };
  const client = createClient();
  const params = {
    model: resolveModel(options.model),
    max_tokens: options.maxTokens ?? DEFAULT_MAX_TOKENS,
    ...(options.system !== undefined && { system: options.system }),
    output_config: {
      ...structuredOutputConfig(schema),
      ...(options.effort !== undefined && { effort: options.effort }),
    },
    ...(options.thinking !== undefined && { thinking: { type: options.thinking } }),
  };
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: userContent(prompt, options.images ?? []) }];

  const MAX_ATTEMPTS = 2;
  for (let attempt = 1; ; attempt++) {
    const callUsage: StreamUsage = { inputTokens: 0, outputTokens: 0, thinkingTokens: null };
    let response: Anthropic.Message;
    try {
      const stream = client.messages.stream({ ...params, messages: [...messages] }, { signal });
      for await (const event of stream) {
        if (event.type === "message_start") {
          callUsage.inputTokens = event.message.usage.input_tokens;
          callUsage.outputTokens = event.message.usage.output_tokens;
        } else if (event.type === "message_delta") {
          callUsage.outputTokens = event.usage.output_tokens;
          callUsage.thinkingTokens = event.usage.output_tokens_details?.thinking_tokens ?? null;
        } else if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
          yield { type: "text", text: event.delta.text };
        }
      }
      response = await stream.finalMessage();
    } catch (error) {
      addUsage(usage, callUsage);
      throw classifyAiError(error, usage, signal) ?? error;
    }

    addUsage(usage, {
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      thinkingTokens: response.usage.output_tokens_details?.thinking_tokens ?? null,
    });

    if (response.stop_reason === "refusal") {
      throw new AiRefusalError("Claude refused to answer this prompt", usage);
    }
    if (response.stop_reason === "max_tokens") {
      throw new AiOutputError(
        `Claude's response was cut off at ${params.max_tokens} tokens`,
        "max_tokens",
        usage,
      );
    }

    const text = response.content
      .flatMap((block) => (block.type === "text" ? [block.text] : []))
      .join("");
    const result = parseOutput(text, schema);
    if (result.success) {
      yield {
        type: "final",
        data: result.data,
        model: response.model,
        usage,
        stopReason: response.stop_reason,
        apiCalls: attempt,
      };
      return;
    }
    if (attempt === MAX_ATTEMPTS) {
      throw new AiOutputError(
        `Claude's response failed validation after ${MAX_ATTEMPTS} attempts:\n${result.error}`,
        "invalid_output",
        usage,
      );
    }

    yield { type: "retry", reason: result.error };
    messages.push(...retryMessages(text, result.error));
  }
}
