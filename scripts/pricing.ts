// USD per million tokens, for the cost columns of the measurement scripts
// (ai:measure, ai:acceptance). Pricing:
// https://platform.claude.com/docs/en/about-claude/pricing. Haiku 5.5 is the
// price for prompts up to 100,000 tokens.
export const PRICES_CHECKED_AT = "2026-12-01";
export const PRICES: Record<string, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-opus-5-5": { input: 4, output: 20 },
};

// The price of a model id (also dated ids such as claude-haiku-5-5-20261001).
export function priceFor(model: string): { input: number; output: number } | null {
  return Object.entries(PRICES).find(([prefix]) => model.startsWith(prefix))?.[1] ?? null;
}
