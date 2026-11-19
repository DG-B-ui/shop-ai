import { describe, expect, it } from "vitest";
import { bulletsCount, DESCRIPTION_LIMITS, fieldCount, LIMITED_FIELDS } from "./description-limits";
import { descriptionOutputSchema } from "./description-output";

const valid = {
  title: "Titlu",
  shortDescription: "Scurt",
  longDescription: "<p>Lung</p>",
  bullets: ["Unu", "Doi", "Trei"],
  metaDescription: "Meta",
};

describe("fieldCount", () => {
  it.each(LIMITED_FIELDS)("%s: at the limit is fine, one over is over", (field) => {
    const limit = DESCRIPTION_LIMITS[field];
    expect(fieldCount(field, "a".repeat(limit))).toEqual({ count: limit, limit, over: false });
    expect(fieldCount(field, "a".repeat(limit + 1))).toEqual({ count: limit + 1, limit, over: true });
    expect(fieldCount(field, "").over).toBe(false);
  });

  it("ignores surrounding whitespace, like the validator", () => {
    expect(fieldCount("title", `  ${"a".repeat(70)}\n`)).toMatchObject({ count: 70, over: false });
  });

  it("counts each Romanian diacritic as one character", () => {
    expect(fieldCount("title", "ăâîșț ĂÂÎȘȚ").count).toBe(11);
  });

  it.each(LIMITED_FIELDS)("%s matches what descriptionOutputSchema accepts", (field) => {
    const limit = DESCRIPTION_LIMITS[field];
    const at = "ș".repeat(limit);
    const over = "ș".repeat(limit + 1);
    expect(descriptionOutputSchema.safeParse({ ...valid, [field]: at }).success).toBe(!fieldCount(field, at).over);
    expect(descriptionOutputSchema.safeParse({ ...valid, [field]: over }).success).toBe(
      !fieldCount(field, over).over,
    );
  });
});

describe("bulletsCount", () => {
  it.each([
    [2, true],
    [3, false],
    [6, false],
    [7, true],
  ])("%i bullets → out of range %s", (count, outOfRange) => {
    expect(bulletsCount(count)).toEqual({ count, min: 3, max: 6, outOfRange });
  });

  it("matches what descriptionOutputSchema accepts", () => {
    for (const count of [2, 3, 6, 7]) {
      const bullets = Array.from({ length: count }, (_, i) => `Punct ${i}`);
      expect(descriptionOutputSchema.safeParse({ ...valid, bullets }).success).toBe(!bulletsCount(count).outOfRange);
    }
  });
});
