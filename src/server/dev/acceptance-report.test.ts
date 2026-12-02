import { describe, expect, it } from "vitest";
import {
  acceptanceReport,
  costUsd,
  estimateCost,
  percentile,
  selectSample,
  type AcceptanceRun,
  type ReportMeta,
  type SampleCandidate,
} from "./acceptance-report";

const candidate = (id: string, descriptionLength: number): SampleCandidate => ({ id, name: `P ${id}`, descriptionLength });

describe("selectSample", () => {
  const empty = Array.from({ length: 15 }, (_, i) => candidate(`e${String(i).padStart(2, "0")}`, 0));
  const withText = Array.from({ length: 100 }, (_, i) => candidate(`t${String(i).padStart(3, "0")}`, 10 + i * 2));

  it("takes up to 10 products with an empty source, then spreads the rest from shortest to longest", () => {
    const sample = selectSample([...withText, ...empty], 50);

    expect(sample).toHaveLength(50);
    expect(sample.filter((p) => p.descriptionLength === 0)).toHaveLength(10);
    const lengths = sample.filter((p) => p.descriptionLength > 0).map((p) => p.descriptionLength);
    expect(lengths).toHaveLength(40);
    expect(lengths[0]).toBe(10); // the shortest
    expect(lengths.at(-1)).toBe(10 + 99 * 2); // the longest
    expect(lengths).toEqual([...lengths].sort((a, b) => a - b));
    expect(new Set(sample.map((p) => p.id)).size).toBe(50);
  });

  it("is the same for the same products in any order", () => {
    const shuffled = [...withText, ...empty].reverse();

    expect(selectSample(shuffled, 50).map((p) => p.id)).toEqual(selectSample([...empty, ...withText], 50).map((p) => p.id));
  });

  it("fills with more texts when there are fewer empty sources, and returns everything when the shop is small", () => {
    expect(selectSample([...withText, ...empty.slice(0, 3)], 50).filter((p) => p.descriptionLength > 0)).toHaveLength(47);
    expect(selectSample(withText.slice(0, 20), 50)).toHaveLength(20);
  });
});

describe("percentile (nearest rank)", () => {
  it("gives the median and p95", () => {
    const values = Array.from({ length: 20 }, (_, i) => i + 1); // 1..20

    expect(percentile(values, 50)).toBe(10);
    expect(percentile(values, 95)).toBe(19);
    expect(percentile([7], 95)).toBe(7);
    expect(percentile([3, 1, 2], 50)).toBe(2);
  });

  it("is null without values", () => {
    expect(percentile([], 50)).toBeNull();
  });
});

describe("cost", () => {
  const haiku = { input: 0.1, output: 0.5 };

  it("is USD from tokens and a per-million price", () => {
    expect(costUsd(2_400, 600, haiku)).toBeCloseTo(0.00054, 8);
  });

  it("estimates a range for a number of products", () => {
    const estimate = estimateCost({ products: 50, inputTokens: 2_440, outputTokens: [400, 700], price: haiku });

    expect(estimate.low).toBeCloseTo(50 * (2_440 * 0.1 + 400 * 0.5) / 1e6, 8);
    expect(estimate.high).toBeCloseTo(50 * (2_440 * 0.1 + 700 * 0.5) / 1e6, 8);
  });
});

describe("acceptanceReport", () => {
  const meta: ReportMeta = {
    date: "2026-12-02T12:00:00.000Z",
    model: "claude-haiku-5-5",
    commit: "abc1234",
    command: "npm run ai:acceptance -- --yes",
    settings: "effort low, max_tokens 4000, text only, shop language ro",
    price: { input: 0.1, output: 0.5 },
    pricesCheckedAt: "2026-12-01",
  };
  const run = (overrides: Partial<AcceptanceRun>): AcceptanceRun => ({
    productId: "id",
    name: "Produs",
    sourceLength: 100,
    status: "succeeded",
    publicError: null,
    errorCode: null,
    stopReason: "end_turn",
    inputTokens: 2_400,
    outputTokens: 500,
    thinkingTokens: 0,
    apiCalls: 1,
    ttfdMs: 1_000,
    totalMs: 3_000,
    flags: [],
    ...overrides,
  });
  const runs = [
    run({ productId: "a", name: "Cană", ttfdMs: 1_000 }),
    run({ productId: "b", name: "Lumânare", thinkingTokens: 800, outputTokens: 1_300, ttfdMs: 5_000, apiCalls: 2 }),
    run({
      productId: "c",
      name: "Săpun",
      status: "failed",
      publicError: "overloaded",
      errorCode: "overloaded",
      stopReason: null,
      inputTokens: 0,
      outputTokens: 0,
      thinkingTokens: null,
      ttfdMs: null,
      flags: [],
    }),
    run({
      productId: "d",
      name: "Pernă",
      flags: [
        { id: "nameRepeated", problem: 9, field: "bullets", detail: "x" },
        { id: "nameRepeated", problem: 9, field: "shortDescription", detail: "y" },
        { id: "shopFiller", problem: 3, field: "longDescription", detail: "z" },
      ],
    }),
  ];
  const report = acceptanceReport(meta, runs);

  it("has the header", () => {
    expect(report).toContain("# Acceptance run: 4 products");
    expect(report).toContain("claude-haiku-5-5");
    expect(report).toContain("`abc1234`");
    expect(report).toContain("npm run ai:acceptance -- --yes");
  });

  it("counts successes and failures per error code, and stop reasons", () => {
    expect(report).toContain("| Succeeded | 3 |");
    expect(report).toContain("| Failed | 1 |");
    expect(report).toContain("| overloaded | overloaded | 1 |");
    expect(report).toContain("| end_turn | 3 |");
    expect(report).toContain("| — (failed before a stop) | 1 |");
  });

  it("has token totals, cost and time to first delta", () => {
    // Output: 500 + 1,300 + 0 + 500.
    expect(report).toMatch(/\| Output \| 2,300 \|/);
    expect(report).toContain("Total cost");
    expect(report).toMatch(/Time to first delta \| 1\.0 s \| 5\.0 s \|/);
  });

  it("counts adaptive thinking and retries", () => {
    expect(report).toContain("Adaptive thinking switched on in 1 of 3 successful runs");
    expect(report).toContain("Lumânare");
    expect(report).toContain("Retried (api_calls > 1): 1");
  });

  it("counts check flags per problem, once per output", () => {
    expect(report).toContain("| nameRepeated | 9 | 1 | Pernă |");
    expect(report).toContain("| shopFiller | 3 | 1 | Pernă |");
  });

  it("has one row per product", () => {
    for (const name of ["Cană", "Lumânare", "Săpun", "Pernă"]) expect(report).toContain(`| ${name} |`);
  });
});
