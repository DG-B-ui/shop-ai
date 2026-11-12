import { describe, expect, it } from "vitest";
import {
  applyDeltas,
  diffPartial,
  toPartialDescription,
  type PartialDescription,
} from "./description-stream";

describe("toPartialDescription", () => {
  it("keeps only known fields with the right types", () => {
    expect(
      toPartialDescription({
        title: "T",
        shortDescription: 3,
        bullets: ["a", 1, "b"],
        extra: "x",
      }),
    ).toEqual({ title: "T", bullets: ["a", "b"] });
  });

  it("returns an empty object for anything that is not an object", () => {
    expect(toPartialDescription(undefined)).toEqual({});
    expect(toPartialDescription("text")).toEqual({});
    expect(toPartialDescription(["a"])).toEqual({});
  });
});

describe("diffPartial", () => {
  it("emits set for a field that appears, even when empty", () => {
    expect(diffPartial({}, { title: "" })).toEqual([{ field: "title", op: "set", text: "" }]);
  });

  it("emits append for a string that grows", () => {
    expect(diffPartial({ title: "Ca" }, { title: "Cană" })).toEqual([
      { field: "title", op: "append", text: "nă" },
    ]);
  });

  it("emits set when the new value does not extend the old one", () => {
    expect(diffPartial({ title: "Cana" }, { title: "Cană" })).toEqual([
      { field: "title", op: "set", text: "Cană" },
    ]);
  });

  it("emits nothing for unchanged fields", () => {
    const same = { title: "A", bullets: ["x"] };
    expect(diffPartial(same, { ...same, bullets: ["x"] })).toEqual([]);
  });

  it("handles bullets by index", () => {
    expect(diffPartial({ bullets: ["Unu", "D"] }, { bullets: ["Unu", "Doi", ""] })).toEqual([
      { field: "bullets", index: 1, op: "append", text: "oi" },
      { field: "bullets", index: 2, op: "set", text: "" },
    ]);
  });

  it("emits deltas in field order", () => {
    const deltas = diffPartial({}, { metaDescription: "m", title: "t", bullets: ["b"] });
    expect(deltas.map((delta) => delta.field)).toEqual(["title", "bullets", "metaDescription"]);
  });
});

describe("applyDeltas", () => {
  it("rebuilds the final object from a sequence of partials", () => {
    const partials: PartialDescription[] = [
      {},
      { title: "" },
      { title: "Cană" },
      { title: "Cană albă", shortDescription: "Scu" },
      { title: "Cană albă", shortDescription: "Scurt", longDescription: "<p>" },
      { title: "Cană albă", shortDescription: "Scurt", longDescription: "<p>x</p>", bullets: ["U"] },
      { title: "Cană albă", shortDescription: "Scurt", longDescription: "<p>x</p>", bullets: ["Unu", "D"] },
      {
        title: "Cană albă",
        shortDescription: "Scurt",
        longDescription: "<p>x</p>",
        bullets: ["Unu", "Doi"],
        metaDescription: "Meta",
      },
    ];
    let prev: PartialDescription = {};
    let rebuilt: PartialDescription = {};
    for (const next of partials) {
      rebuilt = applyDeltas(rebuilt, diffPartial(prev, next));
      prev = next;
    }
    expect(rebuilt).toEqual(partials.at(-1));
  });

  it("does not mutate its input", () => {
    const start: PartialDescription = { title: "A", bullets: ["x"] };
    applyDeltas(start, [
      { field: "title", op: "append", text: "B" },
      { field: "bullets", index: 0, op: "append", text: "y" },
    ]);
    expect(start).toEqual({ title: "A", bullets: ["x"] });
  });
});
