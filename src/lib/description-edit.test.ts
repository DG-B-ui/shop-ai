import { describe, expect, it } from "vitest";
import {
  BULLET_MAX_LENGTH,
  editedDescriptionSchema,
  editIssues,
  LONG_DESCRIPTION_MAX_LENGTH,
} from "./description-edit";
import { fieldCount } from "./description-limits";

function values(overrides: Record<string, unknown> = {}) {
  return {
    title: "Cană ceramică albastră 350 ml",
    shortDescription: "Cană din ceramică albastră de 350 ml.",
    longDescription: "<p>O cană de <strong>350 ml</strong>.</p>",
    bullets: ["Capacitate 350 ml", "Ceramică", "Lavabilă"],
    metaDescription: "Cană ceramică albastră de 350 ml.",
    ...overrides,
  };
}

const issuesOf = (input: unknown) => {
  const result = editedDescriptionSchema.safeParse(input);
  return result.success ? {} : editIssues(result.error);
};

describe("editedDescriptionSchema", () => {
  it("accepts a valid description and trims every text", () => {
    const parsed = editedDescriptionSchema.parse(
      values({ title: "  Titlu  ", bullets: [" Unu ", "Doi", "Trei "] }),
    );
    expect(parsed.title).toBe("Titlu");
    expect(parsed.bullets).toEqual(["Unu", "Doi", "Trei"]);
  });

  it("has the same visible limits as generation", () => {
    expect(issuesOf(values({ title: "a".repeat(70) }))).toEqual({});
    expect(issuesOf(values({ shortDescription: "a".repeat(300) }))).toEqual({});
    expect(issuesOf(values({ metaDescription: "a".repeat(160) }))).toEqual({});
    expect(issuesOf(values({ bullets: ["1", "2", "3", "4", "5", "6"] }))).toEqual({});
  });

  it("caps the long description and each bullet on the server", () => {
    expect(issuesOf(values({ longDescription: `<p>${"a".repeat(LONG_DESCRIPTION_MAX_LENGTH)}</p>` }))).toEqual({
      longDescription: "tooLong",
    });
    expect(issuesOf(values({ bullets: ["a".repeat(BULLET_MAX_LENGTH + 1), "Doi", "Trei"] }))).toEqual({
      "bullets.0": "tooLong",
    });
  });
});

describe("editIssues", () => {
  it("reports a text over its limit as tooLong", () => {
    expect(issuesOf(values({ title: "a".repeat(71) }))).toEqual({ title: "tooLong" });
    expect(issuesOf(values({ shortDescription: "a".repeat(301) }))).toEqual({ shortDescription: "tooLong" });
    expect(issuesOf(values({ metaDescription: "a".repeat(161) }))).toEqual({ metaDescription: "tooLong" });
  });

  it("reports an empty or blank field as required", () => {
    expect(issuesOf(values({ title: "" }))).toEqual({ title: "required" });
    expect(issuesOf(values({ shortDescription: "   " }))).toEqual({ shortDescription: "required" });
    expect(issuesOf(values({ longDescription: "" }))).toEqual({ longDescription: "required" });
  });

  it("reports a missing or mistyped field as required", () => {
    const withoutMeta: Partial<ReturnType<typeof values>> = values();
    delete withoutMeta.metaDescription;
    expect(issuesOf(withoutMeta)).toEqual({ metaDescription: "required" });
    expect(issuesOf(values({ title: 42 }))).toEqual({ title: "required" });
  });

  it("reports the number of bullets as tooFew or tooMany", () => {
    expect(issuesOf(values({ bullets: ["Unu", "Doi"] }))).toEqual({ bullets: "tooFew" });
    expect(issuesOf(values({ bullets: ["1", "2", "3", "4", "5", "6", "7"] }))).toEqual({ bullets: "tooMany" });
  });

  it("reports an empty bullet at its index", () => {
    expect(issuesOf(values({ bullets: ["Unu", "  ", "Trei"] }))).toEqual({ "bullets.1": "required" });
  });

  it("collects every issue at once", () => {
    expect(issuesOf(values({ title: "", metaDescription: "a".repeat(161), bullets: ["Unu", ""] }))).toEqual({
      title: "required",
      metaDescription: "tooLong",
      bullets: "tooFew",
      "bullets.1": "required",
    });
  });

  it("agrees with the character counter about surrounding spaces", () => {
    const title = `  ${"a".repeat(70)}   `;
    expect(fieldCount("title", title).over).toBe(false);
    expect(issuesOf(values({ title }))).toEqual({});

    const over = `${"a".repeat(71)} `;
    expect(fieldCount("title", over).over).toBe(true);
    expect(issuesOf(values({ title: over }))).toEqual({ title: "tooLong" });
  });
});
