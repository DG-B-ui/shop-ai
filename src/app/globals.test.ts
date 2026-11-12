import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./globals.css", import.meta.url), "utf8");

// Custom properties declared directly in the first block for the selector.
function tokens(selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`No ${selector} block in globals.css`);
  const body = css.slice(start, css.indexOf("\n}", start)).replace(/\/\*[\s\S]*?\*\//g, "");
  return new Map(
    [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]),
  );
}

// Tokens that are the same in both themes, so dark doesn't redefine them.
const SHARED = new Set(["--radius", "--destructive-solid", "--destructive-foreground"]);

describe("theme tokens", () => {
  const light = tokens(":root");
  const dark = tokens('[data-theme="dark"]');

  it("redefines every theme-dependent token for dark", () => {
    const missing = [...light.keys()].filter((name) => !SHARED.has(name) && !dark.has(name));
    expect(missing).toEqual([]);
  });

  it("gives dark its own status tints, not the light ones", () => {
    for (const name of ["--success-muted", "--info-muted", "--warning-muted", "--destructive-muted"]) {
      expect(dark.get(name)).toBeDefined();
      expect(dark.get(name)).not.toBe(light.get(name));
    }
  });

  it("has no tokens in dark that light lacks", () => {
    const extra = [...dark.keys()].filter((name) => !light.has(name));
    expect(extra).toEqual([]);
  });
});
