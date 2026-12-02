import { DESCRIPTION_LIMITS } from "@/lib/description-limits";
import type { DescriptionOutput } from "@/lib/description-output";

// The canned description the fake Anthropic server (tests/e2e/fake-anthropic/)
// returns in e2e tests. Test-only: app code must not import this file (an
// ESLint rule enforces it); only the fake server and tests do.

function truncate(text: string, max: number): string {
  return text.length <= max ? text : text.slice(0, max).trimEnd();
}

// `call` counts the generations of this product, so each regenerate differs.
export function fakeDescriptionOutput(productName: string, call: number): DescriptionOutput {
  const suffix = `, varianta ${call}`;
  return {
    title: truncate(productName, DESCRIPTION_LIMITS.title - suffix.length) + suffix,
    shortDescription: `Un produs făcut cu atenție, potrivit pentru casă și pentru cadouri (varianta ${call}).`,
    longDescription:
      `<p>${productName} este gândit pentru folosirea de zi cu zi.</p>` +
      `<p>Detaliile sunt lucrate îngrijit, iar finisajul rămâne frumos în timp (varianta ${call}).</p>`,
    bullets: ["Lucrat îngrijit", "Potrivit pentru cadouri", "Ușor de întreținut", `Varianta ${call}`],
    metaDescription: truncate(`${productName}: un produs lucrat îngrijit, potrivit pentru casă.`, DESCRIPTION_LIMITS.metaDescription),
  };
}

// The product name from the prompt buildDescriptionPrompt builds (<name> section).
export function productNameFromPrompt(prompt: string): string | null {
  const match = prompt.match(/<name>\n([\s\S]*?)\n<\/name>/);
  return match ? match[1].trim() : null;
}
