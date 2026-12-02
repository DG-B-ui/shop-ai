// The 50-product acceptance run (scripts/acceptance-run.ts, Phase 1 task 8):
// sample selection, statistics, cost and the markdown report. Pure, so it is
// unit-tested; the script does the API calls and the database reads.

export interface SampleCandidate {
  id: string;
  name: string;
  /** Length of the product's source description (0 when it has none). */
  descriptionLength: number;
}

const byId = (a: SampleCandidate, b: SampleCandidate) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// Up to `maxEmpty` products without a source description, then the rest
// spread evenly over the products with one, from the shortest to the longest
// (both always included). Deterministic: the same products give the same
// sample in any order.
export function selectSample(products: SampleCandidate[], size = 50, maxEmpty = 10): SampleCandidate[] {
  const empty = products.filter((p) => p.descriptionLength === 0).sort(byId);
  const withText = products
    .filter((p) => p.descriptionLength > 0)
    .sort((a, b) => a.descriptionLength - b.descriptionLength || byId(a, b));

  const emptyTaken = empty.slice(0, Math.min(maxEmpty, size));
  const wanted = Math.max(size - emptyTaken.length, 0);
  let textTaken: SampleCandidate[];
  if (withText.length <= wanted) {
    textTaken = withText;
  } else if (wanted === 1) {
    textTaken = [withText[withText.length - 1]];
  } else {
    textTaken = Array.from({ length: wanted }, (_, i) => withText[Math.round((i * (withText.length - 1)) / (wanted - 1))]);
  }
  return [...emptyTaken, ...textTaken];
}

// Nearest-rank percentile; null without values.
export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(Math.ceil((p / 100) * sorted.length), 1);
  return sorted[rank - 1];
}

export interface Price {
  /** USD per million input tokens. */
  input: number;
  /** USD per million output tokens (thinking tokens are billed as output). */
  output: number;
}

export function costUsd(inputTokens: number, outputTokens: number, price: Price): number {
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
}

export function estimateCost({
  products,
  inputTokens,
  outputTokens: [outputLow, outputHigh],
  price,
}: {
  products: number;
  inputTokens: number;
  outputTokens: [number, number];
  price: Price;
}): { low: number; high: number } {
  return {
    low: products * costUsd(inputTokens, outputLow, price),
    high: products * costUsd(inputTokens, outputHigh, price),
  };
}

export interface AcceptanceFlag {
  id: string;
  problem: number | null;
  field: string;
  detail: string;
}

export interface AcceptanceRun {
  productId: string;
  name: string;
  sourceLength: number;
  status: "succeeded" | "failed" | "cancelled" | "pending";
  /** The code the UI would show (GenerationErrorCode). */
  publicError: string | null;
  /** generation_attempts.error_code (AiErrorCode or "internal"). */
  errorCode: string | null;
  stopReason: string | null;
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number | null;
  apiCalls: number | null;
  /** Time from the request to the first delta event; null without one. */
  ttfdMs: number | null;
  totalMs: number;
  flags: AcceptanceFlag[];
}

export interface ReportMeta {
  date: string;
  model: string;
  commit: string;
  command: string;
  settings: string;
  price: Price | null;
  pricesCheckedAt: string;
}

const int = (n: number) => n.toLocaleString("en-US");
const seconds = (ms: number | null) => (ms === null ? "—" : `${(ms / 1000).toFixed(1)} s`);
const usd = (n: number) => `$${n.toFixed(5)}`;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const cell = (text: string) => text.replaceAll("|", "\\|").replaceAll("\n", " ");

function countBy<T>(items: T[], key: (item: T) => string): [string, number][] {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export function acceptanceReport(meta: ReportMeta, runs: AcceptanceRun[]): string {
  const lines: string[] = [];
  const print = (line = "") => lines.push(line);
  const succeeded = runs.filter((r) => r.status === "succeeded");
  const failed = runs.filter((r) => r.status !== "succeeded");
  const cost = (r: AcceptanceRun) => (meta.price ? costUsd(r.inputTokens, r.outputTokens, meta.price) : null);
  const stat = (values: number[], format: (n: number | null) => string) =>
    `${format(percentile(values, 50))} | ${format(percentile(values, 95))}`;

  print(`# Acceptance run: ${runs.length} products\n`);
  print(`- Date: ${meta.date}`);
  print(`- Model: ${meta.model}`);
  print(`- Commit: \`${meta.commit}\``);
  print(`- Settings: ${meta.settings}`);
  print(`- Command: \`${meta.command}\``);
  print(
    `- Price: ${meta.price ? `$${meta.price.input} / $${meta.price.output} per MTok input / output (checked ${meta.pricesCheckedAt})` : "no price for this model"}`,
  );
  print("- Path: `startDescriptionGeneration` (the service behind the stream route), quota limits raised for this process only; tokens, stop reason and error code from `generation_attempts`; checks from `description-checks.ts`.");
  print();

  print("## Outcome\n");
  print("| | Runs |");
  print("| --- | ---: |");
  print(`| Succeeded | ${succeeded.length} |`);
  print(`| Failed | ${failed.length} |`);
  print();
  if (failed.length > 0) {
    print("| Public code | Internal code | Runs |");
    print("| --- | --- | ---: |");
    for (const [key, count] of countBy(failed, (r) => `${r.publicError ?? "—"} | ${r.errorCode ?? "—"}`)) {
      print(`| ${key} | ${count} |`);
    }
    print();
  }

  print("### Stop reasons\n");
  print("| Stop reason | Runs |");
  print("| --- | ---: |");
  for (const [reason, count] of countBy(runs, (r) => r.stopReason ?? "— (failed before a stop)")) {
    print(`| ${reason} | ${count} |`);
  }
  print();

  print("## Tokens\n");
  print("| Tokens | Sum | Median | p95 |");
  print("| --- | ---: | ---: | ---: |");
  const tokenRow = (label: string, values: number[]) =>
    print(`| ${label} | ${int(sum(values))} | ${stat(values, (n) => (n === null ? "—" : int(n)))} |`);
  tokenRow("Input", runs.map((r) => r.inputTokens));
  tokenRow("Output", runs.map((r) => r.outputTokens));
  tokenRow("Thinking (part of output)", runs.flatMap((r) => (r.thinkingTokens === null ? [] : [r.thinkingTokens])));
  print();
  print("Medians and p95 are over every run (a failed run counts the tokens it used).\n");

  print("## Cost\n");
  if (meta.price) {
    const costs = runs.map((r) => cost(r)!);
    print(`- Total cost: ${usd(sum(costs))}`);
    print(`- Per product: mean ${usd(sum(costs) / Math.max(runs.length, 1))}, median ${usd(percentile(costs, 50) ?? 0)}, p95 ${usd(percentile(costs, 95) ?? 0)}`);
  } else {
    print("- No price for this model.");
  }
  print();

  print("## Timing\n");
  print("| | Median | p95 |");
  print("| --- | ---: | ---: |");
  print(`| Time to first delta | ${stat(succeeded.flatMap((r) => (r.ttfdMs === null ? [] : [r.ttfdMs])), seconds)} |`);
  print(`| Total time | ${stat(succeeded.map((r) => r.totalMs), seconds)} |`);
  print();
  print("Successful runs only. Measured in the script around the service: from the call to the first `delta` event and to `done` (including the database save).\n");

  print("## Adaptive thinking and retries\n");
  const thinking = succeeded.filter((r) => (r.thinkingTokens ?? 0) > 0);
  const withoutThinking = succeeded.filter((r) => (r.thinkingTokens ?? 0) === 0);
  const ttfds = (list: AcceptanceRun[]) => list.flatMap((r) => (r.ttfdMs === null ? [] : [r.ttfdMs]));
  print(`- Adaptive thinking switched on in ${thinking.length} of ${succeeded.length} successful runs (thinking_tokens > 0).`);
  if (thinking.length > 0) {
    print(`  - Products: ${thinking.map((r) => `${r.name} (${int(r.thinkingTokens!)})`).join(", ")}`);
    print(
      `  - Median time to first delta: ${seconds(percentile(ttfds(thinking), 50))} with thinking, ${seconds(percentile(ttfds(withoutThinking), 50))} without`,
    );
  }
  print(`- Retried (api_calls > 1): ${runs.filter((r) => (r.apiCalls ?? 0) > 1).length}`);
  print();

  print("## Check flags\n");
  print("Outputs flagged per check (an output counts once per check, however many fields it flags). Heuristics: read the outputs before drawing conclusions.\n");
  const flagged = new Map<string, { problem: number | null; names: string[] }>();
  for (const r of succeeded) {
    for (const id of new Set(r.flags.map((f) => f.id))) {
      const entry = flagged.get(id) ?? { problem: r.flags.find((f) => f.id === id)!.problem, names: [] };
      entry.names.push(r.name);
      flagged.set(id, entry);
    }
  }
  if (flagged.size === 0) {
    print("No output was flagged.");
  } else {
    print("| Check | Problem (task 6b) | Outputs | Products |");
    print("| --- | ---: | ---: | --- |");
    for (const [id, { problem, names }] of [...flagged.entries()].sort((a, b) => b[1].names.length - a[1].names.length)) {
      print(`| ${id} | ${problem ?? "—"} | ${names.length} | ${names.map(cell).join(", ")} |`);
    }
  }
  print();

  print("## Per product\n");
  print("| Product | Source chars | Status | Stop | Input | Output | Thinking | Calls | TTFD | Total | Cost | Flags |");
  print("| --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |");
  for (const r of runs) {
    const status = r.status === "succeeded" ? "ok" : `${r.status}: ${r.publicError ?? "—"} (${r.errorCode ?? "—"})`;
    const flags = [...new Set(r.flags.map((f) => f.id))].join(", ") || "—";
    const runCost = cost(r);
    print(
      `| ${cell(r.name)} | ${r.sourceLength} | ${status} | ${r.stopReason ?? "—"} | ${int(r.inputTokens)} | ${int(r.outputTokens)} | ${r.thinkingTokens === null ? "—" : int(r.thinkingTokens)} | ${r.apiCalls ?? "—"} | ${seconds(r.ttfdMs)} | ${seconds(r.totalMs)} | ${runCost === null ? "—" : usd(runCost)} | ${flags} |`,
    );
  }

  return `${lines.join("\n")}\n`;
}
