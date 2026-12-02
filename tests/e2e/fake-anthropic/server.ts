import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { fakeDescriptionOutput, productNameFromPrompt } from "../../../src/server/dev/fake-description-output";

// A local fake of the Anthropic Messages API for e2e tests. The e2e dev server
// runs with ANTHROPIC_BASE_URL pointing here (playwright.config.ts), so
// generation goes through the real route, service and database without a
// real API call. Streams a canned description in the API's event format.
//
// Test controls (tests/e2e/helpers/fake-anthropic.ts):
//   GET    /__health                       → 200
//   GET    /__requests?match=<text>        → requests whose product name contains it
//   POST   /__fail-next {match,status,body} → those requests fail until cleared
//   DELETE /__fail-next?match=<text>       → clears that rule
//
// Run: npx tsx tests/e2e/fake-anthropic/server.ts (port FAKE_ANTHROPIC_PORT, default 3199).

const PORT = Number(process.env.FAKE_ANTHROPIC_PORT ?? 3199);
const CHUNK = 40;
const CHUNK_DELAY_MS = 15;

interface RecordedRequest {
  path: string;
  productName: string | null;
  model: string;
  maxTokens: number;
  effort: string | null;
  stream: boolean;
  status: number;
}

interface FailRule {
  match: string;
  status: number;
  body: unknown;
}

const requests: RecordedRequest[] = [];
const failRules: FailRule[] = [];
const callsByProduct = new Map<string, number>();
let messageCount = 0;

interface MessagesBody {
  model: string;
  max_tokens: number;
  stream?: boolean;
  output_config?: { effort?: string };
  messages: { role: string; content: string | { type: string; text?: string }[] }[];
}

function userText(body: MessagesBody): string {
  const first = body.messages[0]?.content;
  if (typeof first === "string") return first;
  return (first ?? []).flatMap((block) => (block.type === "text" && block.text ? [block.text] : [])).join("\n");
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function sseFrame(event: { type: string }): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

async function handleMessages(req: IncomingMessage, res: ServerResponse, path: string): Promise<void> {
  const body = (await readJson(req)) as MessagesBody;
  const productName = productNameFromPrompt(userText(body));
  const record: RecordedRequest = {
    path,
    productName,
    model: body.model,
    maxTokens: body.max_tokens,
    effort: body.output_config?.effort ?? null,
    stream: body.stream === true,
    status: 200,
  };
  requests.push(record);

  const rule = productName ? failRules.find((r) => productName.includes(r.match)) : undefined;
  if (rule) {
    record.status = rule.status;
    sendJson(res, rule.status, rule.body);
    return;
  }

  const key = productName ?? "";
  const call = (callsByProduct.get(key) ?? 0) + 1;
  callsByProduct.set(key, call);
  const text = JSON.stringify(fakeDescriptionOutput(productName ?? "Produs", call));
  const id = `msg_fake_${++messageCount}`;
  const usage = { input_tokens: 2400, output_tokens: 500 };

  if (!record.stream) {
    sendJson(res, 200, {
      id,
      type: "message",
      role: "assistant",
      model: body.model,
      content: [{ type: "text", text }],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage,
    });
    return;
  }

  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
  res.write(
    sseFrame({
      type: "message_start",
      message: {
        id,
        type: "message",
        role: "assistant",
        model: body.model,
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: usage.input_tokens, output_tokens: 1 },
      },
    } as { type: string }),
  );
  res.write(sseFrame({ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } } as { type: string }));
  for (let i = 0; i < text.length; i += CHUNK) {
    if (res.destroyed) return;
    res.write(
      sseFrame({
        type: "content_block_delta",
        index: 0,
        delta: { type: "text_delta", text: text.slice(i, i + CHUNK) },
      } as { type: string }),
    );
    await sleep(CHUNK_DELAY_MS);
  }
  res.write(sseFrame({ type: "content_block_stop", index: 0 } as { type: string }));
  res.write(
    sseFrame({
      type: "message_delta",
      delta: { stop_reason: "end_turn", stop_sequence: null },
      usage: { output_tokens: usage.output_tokens },
    } as { type: string }),
  );
  res.write(sseFrame({ type: "message_stop" }));
  res.end();
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  const route = `${req.method} ${url.pathname}`;
  const handle = async () => {
    if (route === "GET /__health") return sendJson(res, 200, { ok: true });
    if (route === "GET /__requests") {
      const match = url.searchParams.get("match") ?? "";
      return sendJson(
        res,
        200,
        requests.filter((r) => (r.productName ?? "").includes(match)),
      );
    }
    if (route === "POST /__fail-next") {
      const rule = (await readJson(req)) as FailRule;
      if (!rule.match || !rule.status) return sendJson(res, 400, { error: "match and status are required" });
      failRules.push(rule);
      return sendJson(res, 200, { ok: true });
    }
    if (route === "DELETE /__fail-next") {
      const match = url.searchParams.get("match") ?? "";
      for (let i = failRules.length - 1; i >= 0; i--) if (failRules[i].match === match) failRules.splice(i, 1);
      return sendJson(res, 200, { ok: true });
    }
    if (route === "POST /v1/messages") return handleMessages(req, res, url.pathname);
    return sendJson(res, 404, { type: "error", error: { type: "not_found_error", message: `Fake: no ${route}` } });
  };
  handle().catch((error: unknown) => {
    console.error("[fake-anthropic]", error);
    if (!res.headersSent) sendJson(res, 500, { type: "error", error: { type: "api_error", message: "fake failed" } });
    else res.end();
  });
});

server.listen(PORT, () => {
  console.log(`[fake-anthropic] listening on http://localhost:${PORT}`);
});
