import { describe, expect, it } from "vitest";
import { modelDisplayName } from "./model-name";

describe("modelDisplayName", () => {
  it.each([
    ["claude-haiku-5-5", "Claude Haiku 5.5"],
    ["claude-sonnet-5-5", "Claude Sonnet 5.5"],
    ["claude-opus-5-5", "Claude Opus 5.5"],
    ["claude-fable-5-2", "Claude Fable 5.2"],
  ])("%s → %s", (id, name) => {
    expect(modelDisplayName(id)).toBe(name);
  });

  it("keeps an id it doesn't recognize as it is", () => {
    expect(modelDisplayName("some-model")).toBe("some-model");
    expect(modelDisplayName("claude-haiku-5-5-20261001")).toBe("claude-haiku-5-5-20261001");
  });
});
