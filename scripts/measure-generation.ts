import { loadEnvConfig } from "@next/env";
import { findSeedShop, localDatabaseError } from "./seed-shop";

// Calls the REAL Claude API (costs money, ~$0.01 per run on Haiku): compares
// generation settings on a few products and prints a markdown table for the
// PR — input/output/thinking tokens, time to the first streamed text (TTFD),
// total time, stop reason — followed by the outputs for a quality check by
// eye. Writes nothing to the database and does not touch the usage limits.
//
//   A  Task 1 settings: no effort (model default), max_tokens 2000
//   B  shipped settings: effort low, max_tokens 4000
//   C  B + thinking disabled (reference for the fastest first delta; Haiku only)
//
// Usage: npm run ai:measure [-- [--configs=A,B] <productId> ...]
// Without ids it takes 3 products of the seed shop: the shortest, median and
// longest original description. Localhost DATABASE_URL only.

loadEnvConfig(process.cwd());

interface Config {
  name: string;
  options: { maxTokens: number; effort?: "low"; thinking?: "disabled" };
}

const CONFIGS: Config[] = [
  { name: "A (default effort, 2000)", options: { maxTokens: 2000 } },
  { name: "B (effort low, 4000)", options: { maxTokens: 4000, effort: "low" } },
  { name: "C (low, thinking off)", options: { maxTokens: 4000, effort: "low", thinking: "disabled" } },
];

interface Result {
  product: string;
  config: string;
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number | null;
  ttfdMs: number | null;
  totalMs: number;
  stopReason: string;
  valid: boolean;
  retried: boolean;
  output: unknown;
}

async function main(): Promise<number> {
  const refusal = localDatabaseError("ai:measure");
  if (refusal) {
    console.error(refusal);
    return 1;
  }

  const { client, db } = await import("../src/server/db/index");
  const { products, shops } = await import("../src/server/db/schema");
  const { eq, inArray, sql } = await import("drizzle-orm");
  const { AiError, resolveModel, streamObject } = await import("../src/server/services/ai");
  const { descriptionOutputSchema } = await import("../src/lib/description-output");
  const { buildDescriptionPrompt, descriptionSystemPrompt } = await import("../src/server/prompts/description");

  try {
    const args = process.argv.slice(2);
    const ids = args.filter((arg) => !arg.startsWith("--"));
    const only = args
      .find((arg) => arg.startsWith("--configs="))
      ?.slice("--configs=".length)
      .toUpperCase()
      .split(",");
    const base = db
      .select({ product: products, language: shops.descriptionLanguage })
      .from(products)
      .innerJoin(shops, eq(shops.id, products.shopId));
    let picked;
    if (ids.length > 0) {
      picked = await base.where(inArray(products.id, ids));
    } else {
      const { shop, label } = await findSeedShop({ create: false });
      if (!shop) {
        console.error(`No seed shop (${label}); run npm run db:seed first or pass product ids.`);
        return 1;
      }
      const all = await base
        .where(eq(products.shopId, shop.id))
        .orderBy(sql`length(coalesce(${products.currentDescription}, ''))`, products.id);
      picked = all.length <= 3 ? all : [all[0], all[Math.floor(all.length / 2)], all[all.length - 1]];
    }
    if (picked.length === 0) {
      console.error("No products found.");
      return 1;
    }

    const model = resolveModel();
    const configs = (model.startsWith("claude-haiku") ? CONFIGS : CONFIGS.slice(0, 2)).filter(
      (config) => !only || only.includes(config.name[0]),
    );
    console.error(`Model ${model}; ${picked.length} products × ${configs.length} configs, real API calls…`);

    const results: Result[] = [];
    for (const { product, language } of picked) {
      for (const config of configs) {
        const started = performance.now();
        let ttfdMs: number | null = null;
        let retried = false;
        const result: Result = {
          product: product.name,
          config: config.name,
          inputTokens: 0,
          outputTokens: 0,
          thinkingTokens: null,
          ttfdMs: null,
          totalMs: 0,
          stopReason: "",
          valid: false,
          retried: false,
          output: null,
        };
        try {
          for await (const event of streamObject(
            buildDescriptionPrompt(product, language),
            descriptionOutputSchema,
            { system: descriptionSystemPrompt(language), ...config.options },
          )) {
            if (event.type === "text" && ttfdMs === null) ttfdMs = performance.now() - started;
            if (event.type === "retry") retried = true;
            if (event.type === "final") {
              Object.assign(result, event.usage, { stopReason: event.stopReason ?? "", valid: true, output: event.data });
            }
          }
        } catch (error) {
          if (!(error instanceof AiError)) throw error;
          Object.assign(result, error.usage, { stopReason: `error: ${error.code}` });
        }
        Object.assign(result, { ttfdMs, retried, totalMs: performance.now() - started });
        results.push(result);
        console.error(`  ${product.name} — ${config.name}: done`);
      }
    }

    const seconds = (ms: number | null) => (ms === null ? "—" : `${(ms / 1000).toFixed(1)} s`);
    console.log(`Model: \`${model}\`\n`);
    console.log("| Product | Config | Input | Output | Thinking | TTFD | Total | Stop | Valid | Retry |");
    console.log("|---|---|---:|---:|---:|---:|---:|---|---|---|");
    for (const r of results) {
      console.log(
        `| ${r.product} | ${r.config} | ${r.inputTokens} | ${r.outputTokens} | ${r.thinkingTokens ?? "—"} | ` +
          `${seconds(r.ttfdMs)} | ${seconds(r.totalMs)} | ${r.stopReason} | ${r.valid ? "yes" : "no"} | ${r.retried ? "yes" : "no"} |`,
      );
    }
    for (const { product } of picked) {
      console.log(`\n## ${product.name}\n`);
      for (const r of results.filter((result) => result.product === product.name)) {
        console.log(`### ${r.config}\n\n\`\`\`json\n${JSON.stringify(r.output, null, 2)}\n\`\`\`\n`);
      }
    }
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
