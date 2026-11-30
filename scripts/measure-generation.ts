import { loadEnvConfig } from "@next/env";
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { findSeedShop, localDatabaseError } from "./seed-shop";

// Calls the REAL Claude API (costs money, ~$0.01 per run on Haiku): compares
// generation settings on a few products and writes a markdown report —
// input/output/thinking tokens, time to the first streamed text (TTFD),
// total time, stop reason — then automatic checks for the task 6b problems
// (src/server/prompts/description-checks.ts) and the outputs for a quality
// check by eye. Writes nothing to the database and does not touch the usage
// limits.
//
//   A  Task 1 settings: no effort (model default), max_tokens 2000
//   B  shipped settings: effort low, max_tokens 4000
//   C  B + thinking disabled (reference for the fastest first delta; Haiku only)
//
// Usage: npm run ai:measure [-- [--configs=A,B] [--runs=N] [--label=v2] [--out=<file>] <productId> ...]
//   --runs   runs per product and config (default 1)
//   --label  the prompt version, for the report header
//   --out    writes the report to <file> as UTF-8 (default: stdout)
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
  run: number;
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
  const { checkDescription } = await import("../src/server/prompts/description-checks");

  try {
    const args = process.argv.slice(2);
    const ids = args.filter((arg) => !arg.startsWith("--"));
    const option = (name: string) => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
    const only = option("configs")?.toUpperCase().split(",");
    const runs = Math.max(1, Math.trunc(Number(option("runs") ?? 1)) || 1);
    const label = option("label") ?? "unlabelled";
    const outFile = option("out");

    const base = db
      .select({ product: products, language: shops.descriptionLanguage })
      .from(products)
      .innerJoin(shops, eq(shops.id, products.shopId));
    let picked;
    if (ids.length > 0) {
      picked = await base.where(inArray(products.id, ids));
    } else {
      const { shop, label: shopLabel } = await findSeedShop({ create: false });
      if (!shop) {
        console.error(`No seed shop (${shopLabel}); run npm run db:seed first or pass product ids.`);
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
    console.error(`Model ${model}; ${picked.length} products × ${configs.length} configs × ${runs} runs, real API calls…`);

    const results: Result[] = [];
    for (const { product, language } of picked) {
      for (const config of configs) {
        for (let run = 1; run <= runs; run++) {
          const started = performance.now();
          let ttfdMs: number | null = null;
          let retried = false;
          const result: Result = {
            product: product.name,
            config: config.name,
            run,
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
          console.error(`  ${product.name} — ${config.name} — run ${run}: done`);
        }
      }
    }

    const lines: string[] = [];
    const print = (line = "") => lines.push(line);
    const seconds = (ms: number | null) => (ms === null ? "—" : `${(ms / 1000).toFixed(1)} s`);

    print(`# Description measurement: prompt ${label}\n`);
    print(`- Date: ${new Date().toISOString()}`);
    print(`- Model: \`${model}\``);
    print(`- Commit: \`${gitCommit()}\``);
    print(`- Configs: ${configs.map((config) => config.name).join(", ")}; ${runs} run(s) per product`);
    print("- Products:");
    for (const { product, language } of picked) print(`  - ${product.name} (\`${product.id}\`, ${language})`);

    print("\n## Tokens and timing\n");
    print("| Product | Config | Run | Input | Output | Thinking | TTFD | Total | Stop | Valid | Retry |");
    print("|---|---|---:|---:|---:|---:|---:|---:|---|---|---|");
    for (const r of results) {
      print(
        `| ${r.product} | ${r.config} | ${r.run} | ${r.inputTokens} | ${r.outputTokens} | ${r.thinkingTokens ?? "—"} | ` +
          `${seconds(r.ttfdMs)} | ${seconds(r.totalMs)} | ${r.stopReason} | ${r.valid ? "yes" : "no"} | ${r.retried ? "yes" : "no"} |`,
      );
    }

    // Heuristics: grammar and invented facts still need a reader.
    print("\n## Automatic checks\n");
    print("| Product | Config | Run | Flags (problem: check, field, match) |");
    print("|---|---|---:|---|");
    const flagged = new Map<string, number>();
    for (const r of results) {
      const source = picked.find(({ product }) => product.name === r.product);
      const flags =
        r.valid && source
          ? checkDescription(r.output as Parameters<typeof checkDescription>[0], source.product, source.language)
          : [];
      for (const id of new Set(flags.map((flag) => flag.id))) flagged.set(id, (flagged.get(id) ?? 0) + 1);
      const text = flags.map((flag) => `${flag.problem ?? "–"}: ${flag.id}, ${flag.field}, ${flag.detail}`).join("<br>");
      print(`| ${r.product} | ${r.config} | ${r.run} | ${r.valid ? text || "none" : "invalid output"} |`);
    }
    const summary = [...flagged].map(([id, n]) => `${id} ${n}`).join(", ") || "none";
    print(`\nOutputs flagged per check (of ${results.length}): ${summary}.`);

    for (const { product } of picked) {
      print(`\n## ${product.name}\n`);
      for (const r of results.filter((result) => result.product === product.name)) {
        print(`### ${r.config}, run ${r.run}\n\n\`\`\`json\n${JSON.stringify(r.output, null, 2)}\n\`\`\`\n`);
      }
    }

    const report = `${lines.join("\n")}\n`;
    if (outFile) {
      await mkdir(path.dirname(path.resolve(outFile)), { recursive: true });
      await writeFile(outFile, report, "utf8");
      console.error(`Wrote ${outFile}`);
    } else {
      process.stdout.write(report);
    }
    return 0;
  } finally {
    await client.end();
  }
}

// The commit the report was made from; "-dirty" with uncommitted changes.
function gitCommit(): string {
  try {
    const sha = execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
    const dirty = execFileSync("git", ["status", "--porcelain"], { encoding: "utf8" }).trim() !== "";
    return dirty ? `${sha}-dirty` : sha;
  } catch {
    return "unknown";
  }
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
