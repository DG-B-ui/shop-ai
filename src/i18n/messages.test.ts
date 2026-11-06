import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import ro from "../../messages/ro.json";

type Tree = { [key: string]: string | Tree };

// Every leaf as a dotted path, e.g. "ApiErrors.unauthorized".
function leafPaths(tree: Tree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string"
      ? [`${prefix}${key}`]
      : leafPaths(value, `${prefix}${key}.`),
  );
}

function leafValues(tree: Tree): string[] {
  return Object.values(tree).flatMap((value) =>
    typeof value === "string" ? [value] : leafValues(value),
  );
}

describe("message files", () => {
  it("ro and en have exactly the same keys", () => {
    expect(leafPaths(en).sort()).toEqual(leafPaths(ro).sort());
  });

  it.each([
    ["ro", ro],
    ["en", en],
  ])("%s has no empty messages", (_locale, messages) => {
    for (const value of leafValues(messages)) {
      expect(value.trim()).not.toBe("");
    }
  });
});
