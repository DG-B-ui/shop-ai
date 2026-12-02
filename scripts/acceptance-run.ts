import { loadEnvConfig } from "@next/env";
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { performance } from "node:perf_hooks";
import {
  acceptanceReport,
  estimateCost,
  selectSample,
  type AcceptanceRun,
} from "../src/server/dev/acceptance-report";
import { PRICES_CHECKED_AT, priceFor } from "./pricing";
import { findSeedShop, localDatabaseError } from "./seed-shop";

// The 50-product acceptance run (Phase 1 task 8). Calls the REAL Claude API
// (~$0.03 on Haiku 5.5) through the real generation path: the service behind
// the stream route (startDescriptionGeneration), so every run is a
// generation_attempts row and each success a new draft version in the dev
// seed shop. Runs the description checks on every output and writes a report.
//
// Usage: npm run ai:acceptance                 → the sample and the cost estimate, no API calls
//        npm run ai:acceptance -- --yes        → the real run
//          [--count=50] [--out=docs/measurements/acceptance-50.md]
//
// Needs: the local database (refuses any other), SEED_OWNER_EMAIL with a shop
// (attempts belong to a user), the shop's description language set to "ro",
// and ANTHROPIC_API_KEY for the real run. The daily generation limits are
// raised for this process only (0 would block generation; there is no "off").

loadEnvConfig(process.cwd());

// Prompt v2 means per call (docs/measurements/prompt-v2.md, Haiku 5.5, effort low).
const ESTIMATE_INPUT_TOKENS = 2_440;
const ESTIMATE_OUTPUT_TOKENS: [number, number] = [400, 700];

function argValue(args: string[], name: string): string | undefined {
  return args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
}

function gitCommit(): string {
  try {
    const sha = execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
    const dirty = execFileSync("git", ["status", "--porcelain"], { encoding: "utf8" }).trim() !== "";
    return dirty ? `${sha}-dirty` : sha;
  } catch {
    return "unknown";
  }
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const yes = args.includes("--yes");
  const count = Number(argValue(args, "count") ?? 50);
  const out = argValue(args, "out") ?? "docs/measurements/acceptance-50.md";
  if (!Number.isInteger(count) || count < 1) {
    console.error(`--count must be a positive integer, got ${argValue(args, "count")}`);
    return 1;
  }

  const guard = localDatabaseError("ai:acceptance");
  if (guard) {
    console.error(guard);
    return 1;
  }
  // Before the service (and its quota module) is imported: this process only.
  process.env.GENERATION_DAILY_LIMIT_PER_USER = "100000";
  process.env.GENERATION_DAILY_LIMIT_GLOBAL = "100000";

  const { eq } = await import("drizzle-orm");
  const { client, db } = await import("../src/server/db/index");
  try {
    const { generationAttempts, products } = await import("../src/server/db/schema");

    const { shop, label, ownerEmail } = await findSeedShop({ create: false });
    if (!ownerEmail || !shop || !shop.ownerId) {
      console.error(
        `Refusing to run: the acceptance run needs SEED_OWNER_EMAIL set to an account with a seeded shop (found: ${label}). ` +
          "Attempts belong to a user; run npm run db:seed with SEED_OWNER_EMAIL set.",
      );
      return 1;
    }
    if (shop.descriptionLanguage !== "ro") {
      console.error(
        `Refusing to run: the shop's description language is "${shop.descriptionLanguage}", not "ro". ` +
          "Switch it on the dashboard; this script doesn't change it.",
      );
      return 1;
    }

    const rows = await db.select().from(products).where(eq(products.shopId, shop.id));
    const byId = new Map(rows.map((row) => [row.id, row]));
    const sample = selectSample(
      rows.map((row) => ({ id: row.id, name: row.name, descriptionLength: (row.currentDescription ?? "").trim().length })),
      count,
    );

    const model = process.env.ANTHROPIC_MODEL?.trim() || "claude-haiku-5-5";
    const price = priceFor(model);
    const empty = sample.filter((p) => p.descriptionLength === 0).length;
    const lengths = sample.filter((p) => p.descriptionLength > 0).map((p) => p.descriptionLength);
    console.log(`Shop: ${label}, description language ro`);
    console.log(`Model: ${model} (effort low, max_tokens 4000, text only)`);
    console.log(
      `Sample: ${sample.length} of ${rows.length} products: ${empty} without a source description, ` +
        `${lengths.length} with one (${lengths[0] ?? 0}–${lengths.at(-1) ?? 0} characters)`,
    );
    if (price) {
      const estimate = estimateCost({
        products: sample.length,
        inputTokens: ESTIMATE_INPUT_TOKENS,
        outputTokens: ESTIMATE_OUTPUT_TOKENS,
        price,
      });
      console.log(
        `Estimated cost: $${estimate.low.toFixed(3)}–$${estimate.high.toFixed(3)} ` +
          `(~${ESTIMATE_INPUT_TOKENS} input and ${ESTIMATE_OUTPUT_TOKENS.join("–")} output tokens per product, Prompt v2 measurements; ` +
          `$${price.input} / $${price.output} per MTok, checked ${PRICES_CHECKED_AT}). Thinking or retries add to it.`,
      );
    } else {
      console.log(`Estimated cost: unknown, no price for ${model}`);
    }
    console.log(`Writes ${sample.length} drafts and attempts to the seed shop, and the report to ${out}.`);

    if (!yes) {
      console.log("\nDry run: no API calls. Add --yes to run it:  npm run ai:acceptance -- --yes");
      return 0;
    }
    if (!process.env.ANTHROPIC_API_KEY) {
      console.error("ANTHROPIC_API_KEY is not set; add it to .env.local");
      return 1;
    }

    const { startDescriptionGeneration } = await import("../src/server/services/descriptions");
    const { checkDescription } = await import("../src/server/prompts/description-checks");

    const runs: AcceptanceRun[] = [];
    const modelsSeen = new Set<string>();
    for (const [index, candidate] of sample.entries()) {
      const product = byId.get(candidate.id)!;
      const started = performance.now();
      let ttfdMs: number | null = null;
      let description: Parameters<typeof checkDescription>[0] | null = null;
      let publicError: string | null = null;

      const generation = await startDescriptionGeneration({
        userId: shop.ownerId,
        shopId: shop.id,
        productId: product.id,
        usePhoto: false,
      });
      for await (const event of generation.events) {
        if (event.type === "delta" && ttfdMs === null) ttfdMs = performance.now() - started;
        if (event.type === "done") description = event.description;
        if (event.type === "error") publicError = event.code;
      }
      const totalMs = performance.now() - started;

      const [attempt] = await db.select().from(generationAttempts).where(eq(generationAttempts.id, generation.attemptId));
      if (attempt.status === "succeeded") modelsSeen.add(attempt.model);
      const flags = description
        ? checkDescription(
            description,
            { name: product.name, category: product.category, sku: product.sku, price: product.price },
            "ro",
          )
        : [];
      runs.push({
        productId: product.id,
        name: product.name,
        sourceLength: candidate.descriptionLength,
        status: attempt.status,
        publicError,
        errorCode: attempt.errorCode,
        stopReason: attempt.stopReason,
        inputTokens: attempt.inputTokens,
        outputTokens: attempt.outputTokens,
        thinkingTokens: attempt.thinkingTokens,
        apiCalls: attempt.apiCalls,
        ttfdMs: description ? ttfdMs : null,
        totalMs,
        flags,
      });
      console.error(
        `[${index + 1}/${sample.length}] ${attempt.status} ${product.name}: ` +
          `${attempt.inputTokens}/${attempt.outputTokens} tokens, ${((ttfdMs ?? 0) / 1000).toFixed(1)} s to first delta` +
          (publicError ? `, error ${publicError} (${attempt.errorCode})` : "") +
          (flags.length ? `, flags ${[...new Set(flags.map((f) => f.id))].join(",")}` : ""),
      );
    }

    // The model the API reported (attempts store it once known).
    const reportModel = [...modelsSeen].join(", ") || model;
    const report = acceptanceReport(
      {
        date: new Date().toISOString(),
        model: reportModel,
        commit: gitCommit(),
        command: `npm run ai:acceptance -- ${args.join(" ")}`,
        settings: "effort low, max_tokens 4000, text only, shop description language ro, sequential",
        price: priceFor([...modelsSeen][0] ?? model),
        pricesCheckedAt: PRICES_CHECKED_AT,
      },
      runs,
    );
    await mkdir(path.dirname(out), { recursive: true });
    await writeFile(out, report, "utf8");
    console.log(`Report written to ${out}`);
    return 0;
  } finally {
    await client.end();
  }
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
