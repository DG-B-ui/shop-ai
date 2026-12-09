import { describe, expect, it } from "vitest";
import { nextAction } from "./next-action";

const counts = (none: number, draft: number, approved: number) => ({
  shopTotal: none + draft + approved,
  none,
  draft,
  approved,
});

describe("nextAction", () => {
  it("is onboarding for a shop without products", () => {
    expect(nextAction(counts(0, 0, 0))).toEqual({ kind: "empty" });
  });

  it("points to the products without a description first", () => {
    expect(nextAction(counts(4, 2, 1))).toEqual({
      kind: "none",
      count: 4,
      href: { pathname: "/dashboard/products", query: { status: "none" } },
    });
  });

  it("then to the drafts waiting for approval", () => {
    expect(nextAction(counts(0, 3, 5))).toEqual({
      kind: "draft",
      count: 3,
      href: { pathname: "/dashboard/products", query: { status: "draft" } },
    });
  });

  it("then to the export once every product is approved", () => {
    expect(nextAction(counts(0, 0, 7))).toEqual({ kind: "export", count: 7, href: "/dashboard/export" });
  });
});
