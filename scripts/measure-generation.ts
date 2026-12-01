import { loadEnvConfig } from "@next/env";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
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
// Photo input (task 5): --images=off,512,768,1024 runs every config once per
// image size (the longest side, resized like the service does), with the
// photo prompt rules; "off" is text-only. The report adds the image size, the
// estimated visual tokens, the measured input-token increase over text-only,
// the cost per run and, for fixtures, which visible details were used and
// which forbidden ones appeared.
//
// Usage: npm run ai:measure [-- [--configs=A,B] [--runs=N] [--label=v2] [--out=<file>] [--images=off,768] <productId> ...]
//        npm run ai:measure -- --fixtures=vision [--images=off,512,768,1024] [--runs=N] [--out=<file>] [<fixtureId> ...]
//   --runs      runs per product, config and image size (default 1)
//   --label     the prompt version, for the report header
//   --out       writes the report to <file> as UTF-8 (default: stdout)
//   --images    image sizes (default: off); with database products the
//               product's own image is fetched (picsum placeholders are skipped)
//   --fixtures  "vision": the products and local photos in
//               scripts/data/vision-fixtures/ (no database needed); config B
//               only unless --configs says otherwise
// Without ids or fixtures it takes 3 products of the seed shop: the shortest,
// median and longest original description. Localhost DATABASE_URL only.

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

// USD per million tokens, for the cost column only (Pricing,
// https://platform.claude.com/docs/en/about-claude/pricing). Haiku 5.5 is
// the price for prompts up to 100,000 tokens.
const PRICES_CHECKED_AT = "2026-12-01";
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-opus-5-5": { input: 4, output: 20 },
};

interface MeasuredProduct {
  key: string;
  name: string;
  brand: string | null;
  category: string | null;
  tags: string[];
  currentDescription: string | null;
  sku: string | null;
  price: string | null;
  language: "ro" | "en";
  /** Database products: the product's image URL. */
  imageUrl: string | null;
  /** Fixtures: the local photo and the strings the checks look for. */
  fixture?: VisionFixture;
}

interface VisionFixture {
  id: string;
  rule: string;
  image: string;
  source: { url: string; author: string; license: string };
  expectVisible: string[];
  mustNotMention: string[];
  product: { name: string; brand: string | null; category: string | null; tags: string[]; currentDescription: string | null };
  language: "ro" | "en";
}

interface ImageInfo {
  width: number;
  height: number;
  bytes: number;
  tokens: number;
}

interface Result {
  product: string;
  config: string;
  image: string;
  run: number;
  imageInfo: ImageInfo | null;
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

const FIXTURES_DIR = path.resolve("scripts/data/vision-fixtures");

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const ids = args.filter((arg) => !arg.startsWith("--"));
  const option = (name: string) => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  const fixtures = option("fixtures");
  const usesDatabase = fixtures === undefined;

  if (fixtures !== undefined && fixtures !== "vision") {
    console.error(`Unknown fixtures "${fixtures}" (only "vision").`);
    return 1;
  }
  if (usesDatabase) {
    const refusal = localDatabaseError("ai:measure");
    if (refusal) {
      console.error(refusal);
      return 1;
    }
  }

  const { AiError, resolveModel, streamObject } = await import("../src/server/services/ai");
  const { descriptionOutputSchema } = await import("../src/lib/description-output");
  const { buildDescriptionPrompt, descriptionSystemPrompt } = await import("../src/server/prompts/description");
  const { checkDescription } = await import("../src/server/prompts/description-checks");
  const { prepareImage } = await import("../src/server/services/image-prepare");
  const { loadProductPhoto } = await import("../src/server/services/product-photo");
  const { usablePhotoUrl } = await import("../src/lib/photo-url");
  const db = usesDatabase ? await import("../src/server/db/index") : null;

  try {
    const only = option("configs")?.toUpperCase().split(",");
    const runs = Math.max(1, Math.trunc(Number(option("runs") ?? 1)) || 1);
    const label = option("label") ?? (fixtures ? `photo input (${fixtures} fixtures)` : "unlabelled");
    const outFile = option("out");
    const images = (option("images") ?? "off").split(",").map((size) => size.trim().toLowerCase());
    if (images.some((size) => size !== "off" && !(Number(size) > 0))) {
      console.error(`--images takes "off" and pixel sizes, e.g. --images=off,768; got ${option("images")}`);
      return 1;
    }

    const picked = usesDatabase ? await databaseProducts(ids) : await fixtureProducts();
    if (picked === null) return 1;
    if (picked.length === 0) {
      console.error("No products found.");
      return 1;
    }

    const model = resolveModel();
    const defaultConfigs = fixtures ? CONFIGS.filter((config) => config.name.startsWith("B")) : CONFIGS;
    const configs = (model.startsWith("claude-haiku") ? CONFIGS : CONFIGS.slice(0, 2))
      .filter((config) => (only ? only.includes(config.name[0]) : defaultConfigs.includes(config)));
    console.error(
      `Model ${model}; ${picked.length} products × ${configs.length} configs × ${images.length} image settings × ${runs} runs, real API calls…`,
    );

    const results: Result[] = [];
    for (const product of picked) {
      for (const image of images) {
        // The photo for this size, prepared once and reused for every run.
        let photo: { base64: string; info: ImageInfo } | null = null;
        if (image !== "off") {
          photo = await loadPhoto(product, Number(image));
          if (!photo) continue;
        }
        const withPhoto = { photo: photo !== null };
        for (const config of configs) {
          for (let run = 1; run <= runs; run++) {
            const started = performance.now();
            let ttfdMs: number | null = null;
            let retried = false;
            const result: Result = {
              product: product.name,
              config: config.name,
              image,
              run,
              imageInfo: photo?.info ?? null,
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
                buildDescriptionPrompt(product, product.language, withPhoto),
                descriptionOutputSchema,
                {
                  system: descriptionSystemPrompt(product.language, withPhoto),
                  ...config.options,
                  ...(photo && { images: [{ mediaType: "image/jpeg" as const, base64: photo.base64 }] }),
                },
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
            console.error(`  ${product.name} — ${config.name} — image ${image} — run ${run}: done`);
          }
        }
      }
    }

    const report = buildReport({ label, model, configs, images, runs, picked, results, checkDescription });
    if (outFile) {
      await mkdir(path.dirname(path.resolve(outFile)), { recursive: true });
      await writeFile(outFile, report, "utf8");
      console.error(`Wrote ${outFile}`);
    } else {
      process.stdout.write(report);
    }
    return 0;
  } finally {
    await db?.client.end();
  }

  async function loadPhoto(product: MeasuredProduct, maxEdge: number) {
    if (product.fixture) {
      const bytes = await readFile(path.join(FIXTURES_DIR, product.fixture.image));
      const prepared = await prepareImage(bytes, { maxEdge });
      const { width, height, tokens } = prepared;
      return { base64: prepared.data.toString("base64"), info: { width, height, bytes: prepared.bytes, tokens } };
    }
    const url = usablePhotoUrl(product.imageUrl);
    if (!url) {
      console.error(`  ${product.name}: no usable image (none or a placeholder); skipping image ${maxEdge}`);
      return null;
    }
    const loaded = await loadProductPhoto(url, { maxEdge });
    if (!loaded.ok) {
      console.error(`  ${product.name}: the image could not be used (${loaded.reason}); skipping image ${maxEdge}`);
      return null;
    }
    const { base64, width, height, bytes, tokens } = loaded.photo;
    return { base64, info: { width, height, bytes, tokens } };
  }

  async function fixtureProducts(): Promise<MeasuredProduct[]> {
    const file = JSON.parse(await readFile(path.join(FIXTURES_DIR, "fixtures.json"), "utf8")) as {
      products: VisionFixture[];
    };
    // Positional arguments pick fixtures by id (e.g. one for a Sonnet check).
    const products = ids.length > 0 ? file.products.filter((fixture) => ids.includes(fixture.id)) : file.products;
    return products.map((fixture) => ({
      key: fixture.id,
      ...fixture.product,
      sku: null,
      price: null,
      language: fixture.language,
      imageUrl: null,
      fixture,
    }));
  }

  async function databaseProducts(productIds: string[]): Promise<MeasuredProduct[] | null> {
    const { db: database } = db!;
    const { products, shops } = await import("../src/server/db/schema");
    const { eq, inArray, sql } = await import("drizzle-orm");
    const base = database
      .select({ product: products, language: shops.descriptionLanguage })
      .from(products)
      .innerJoin(shops, eq(shops.id, products.shopId));
    let rows;
    if (productIds.length > 0) {
      rows = await base.where(inArray(products.id, productIds));
    } else {
      const { shop, label: shopLabel } = await findSeedShop({ create: false });
      if (!shop) {
        console.error(`No seed shop (${shopLabel}); run npm run db:seed first or pass product ids.`);
        return null;
      }
      const all = await base
        .where(eq(products.shopId, shop.id))
        .orderBy(sql`length(coalesce(${products.currentDescription}, ''))`, products.id);
      rows = all.length <= 3 ? all : [all[0], all[Math.floor(all.length / 2)], all[all.length - 1]];
    }
    return rows.map(({ product, language }) => ({
      key: product.id,
      name: product.name,
      brand: product.brand,
      category: product.category,
      tags: product.tags,
      currentDescription: product.currentDescription,
      sku: product.sku,
      price: product.price,
      language,
      imageUrl: product.imageUrl,
    }));
  }
}

// Lower case, without diacritics, so "albastră" matches "albastra".
const normalize = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// A fixture check term in normalized text: "a|b" lists word forms, each
// matched as a whole word ("alb" never matches inside "albastru"); "x*"
// matches any word starting with x. Case- and diacritic-insensitive.
function mentions(text: string, term: string): boolean {
  return term.split("|").some((form) => {
    const prefix = form.endsWith("*");
    const word = escapeRegExp(normalize(prefix ? form.slice(0, -1) : form));
    return new RegExp(`(?<![\\p{L}\\p{N}])${word}${prefix ? "" : "(?![\\p{L}\\p{N}])"}`, "u").test(text);
  });
}

function outputText(output: unknown): string {
  if (!output || typeof output !== "object") return "";
  const fields = output as Record<string, unknown>;
  return normalize(
    [fields.title, fields.shortDescription, fields.longDescription, ...(Array.isArray(fields.bullets) ? fields.bullets : []), fields.metaDescription]
      .filter((value): value is string => typeof value === "string")
      .join("\n")
      .replace(/<[^>]*>/g, " "),
  );
}

function buildReport({
  label,
  model,
  configs,
  images,
  runs,
  picked,
  results,
  checkDescription,
}: {
  label: string;
  model: string;
  configs: Config[];
  images: string[];
  runs: number;
  picked: MeasuredProduct[];
  results: Result[];
  checkDescription: typeof import("../src/server/prompts/description-checks").checkDescription;
}): string {
  const lines: string[] = [];
  const print = (line = "") => lines.push(line);
  const seconds = (ms: number | null) => (ms === null ? "—" : `${(ms / 1000).toFixed(1)} s`);
  const price = Object.entries(PRICES).find(([prefix]) => model.startsWith(prefix))?.[1];
  const cost = (r: Result) =>
    price ? `$${((r.inputTokens * price.input + r.outputTokens * price.output) / 1_000_000).toFixed(5)}` : "—";
  const imageLabel = (r: Result) =>
    r.imageInfo ? `${r.image}: ${r.imageInfo.width}×${r.imageInfo.height}, ${Math.round(r.imageInfo.bytes / 1024)} KB` : "off";

  print(`# Description measurement: prompt ${label}\n`);
  print(`- Date: ${new Date().toISOString()}`);
  print(`- Model: \`${model}\``);
  print(`- Commit: \`${gitCommit()}\``);
  print(`- Configs: ${configs.map((config) => config.name).join(", ")}; images: ${images.join(", ")}; ${runs} run(s) each`);
  print(`- Cost: ${price ? `$${price.input} / $${price.output} per MTok input / output (checked ${PRICES_CHECKED_AT})` : "no price for this model"}`);
  print("- Products:");
  for (const product of picked) {
    const source = product.fixture
      ? ` — ${product.fixture.rule}; photo: [${product.fixture.source.author}](${product.fixture.source.url}), ${product.fixture.source.license}`
      : "";
    print(`  - ${product.name} (\`${product.key}\`, ${product.language})${source}`);
  }

  print("\n## Tokens and timing\n");
  print("| Product | Config | Image | Run | Input | Img tokens (est.) | Output | Thinking | TTFD | Total | Cost | Stop | Valid | Retry |");
  print("|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---|---|");
  for (const r of results) {
    print(
      `| ${r.product} | ${r.config} | ${imageLabel(r)} | ${r.run} | ${r.inputTokens} | ${r.imageInfo?.tokens ?? "—"} | ${r.outputTokens} | ` +
        `${r.thinkingTokens ?? "—"} | ${seconds(r.ttfdMs)} | ${seconds(r.totalMs)} | ${cost(r)} | ${r.stopReason} | ${r.valid ? "yes" : "no"} | ${r.retried ? "yes" : "no"} |`,
    );
  }

  if (images.some((image) => image !== "off")) {
    // The input-token increase of each image over text-only, same product and
    // config: checks the documented ⌈w/28⌉·⌈h/28⌉ estimate against the bill.
    print("\n## Image tokens: estimated vs measured\n");
    print("| Product | Config | Image | Estimated | Measured increase (avg input − text-only avg input) |");
    print("|---|---|---|---:|---:|");
    const average = (rows: Result[]) => rows.reduce((sum, r) => sum + r.inputTokens, 0) / rows.length;
    for (const product of picked) {
      for (const config of configs) {
        const of = (image: string) =>
          results.filter((r) => r.product === product.name && r.config === config.name && r.image === image && r.valid);
        const textOnly = of("off");
        for (const image of images.filter((size) => size !== "off")) {
          const withImage = of(image);
          if (withImage.length === 0) continue;
          const measured = textOnly.length ? Math.round(average(withImage) - average(textOnly)) : "—";
          print(`| ${product.name} | ${config.name} | ${image} | ${withImage[0].imageInfo?.tokens ?? "—"} | ${measured} |`);
        }
      }
    }
  }

  // Heuristics: grammar and invented facts still need a reader.
  print("\n## Automatic checks\n");
  print("| Product | Config | Image | Run | Flags (problem: check, field, match) |");
  print("|---|---|---|---:|---|");
  const flagged = new Map<string, number>();
  for (const r of results) {
    const source = picked.find((product) => product.name === r.product);
    const flags =
      r.valid && source
        ? checkDescription(r.output as Parameters<typeof checkDescription>[0], source, source.language)
        : [];
    for (const id of new Set(flags.map((flag) => flag.id))) flagged.set(id, (flagged.get(id) ?? 0) + 1);
    const text = flags.map((flag) => `${flag.problem ?? "–"}: ${flag.id}, ${flag.field}, ${flag.detail}`).join("<br>");
    print(`| ${r.product} | ${r.config} | ${r.image} | ${r.run} | ${r.valid ? text || "none" : "invalid output"} |`);
  }
  const summary = [...flagged].map(([id, n]) => `${id} ${n}`).join(", ") || "none";
  print(`\nOutputs flagged per check (of ${results.length}): ${summary}.`);

  if (picked.some((product) => product.fixture)) {
    // Per fixture: the visible details it should use, and what must never
    // appear (a brand only on the label, the photo's color when the data
    // says another, a material only the photo suggests).
    print("\n## Photo checks (fixtures)\n");
    print("| Product | Config | Image | Run | Visible details used | Forbidden found |");
    print("|---|---|---|---:|---|---|");
    for (const r of results) {
      const fixture = picked.find((product) => product.name === r.product)?.fixture;
      if (!fixture || !r.valid) continue;
      const text = outputText(r.output);
      const used = fixture.expectVisible.filter((term) => mentions(text, term));
      const forbidden = fixture.mustNotMention.filter((term) => mentions(text, term));
      print(
        `| ${r.product} | ${r.config} | ${r.image} | ${r.run} | ${used.length}/${fixture.expectVisible.length}${used.length ? `: ${used.join(", ")}` : ""} | ${forbidden.join(", ") || "none"} |`,
      );
    }
  }

  for (const product of picked) {
    print(`\n## ${product.name}\n`);
    for (const r of results.filter((result) => result.product === product.name)) {
      print(`### ${r.config}, image ${r.image}, run ${r.run}\n\n\`\`\`json\n${JSON.stringify(r.output, null, 2)}\n\`\`\`\n`);
    }
  }

  return `${lines.join("\n")}\n`;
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
