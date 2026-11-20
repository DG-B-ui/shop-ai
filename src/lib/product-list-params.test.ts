import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRODUCT_LIST_PARAMS,
  MAX_QUERY_LENGTH,
  parseProductListParams,
  parseVersionParam,
  productDetailHref,
  productListHref,
  productListQuery,
} from "./product-list-params";

describe("parseProductListParams", () => {
  it("returns the defaults for empty params", () => {
    expect(parseProductListParams({})).toEqual({
      q: undefined,
      status: "all",
      page: 1,
      sort: "updated",
    });
    expect(DEFAULT_PRODUCT_LIST_PARAMS).toEqual({ status: "all", page: 1, sort: "updated" });
  });

  it("passes valid values through", () => {
    expect(
      parseProductListParams({ q: "săpun", status: "draft", page: "3", sort: "price-desc" }),
    ).toEqual({ q: "săpun", status: "draft", page: 3, sort: "price-desc" });
  });

  it.each(["none", "draft", "approved", "all"] as const)("accepts status %s", (status) => {
    expect(parseProductListParams({ status }).status).toBe(status);
  });

  it.each(["updated", "name", "price-asc", "price-desc"] as const)("accepts sort %s", (sort) => {
    expect(parseProductListParams({ sort }).sort).toBe(sort);
  });

  it("falls back per field: an invalid status or sort keeps the other values", () => {
    expect(
      parseProductListParams({ q: "cana", status: "deleted", page: "2", sort: "random" }),
    ).toEqual({ q: "cana", status: "all", page: 2, sort: "updated" });
  });

  it.each(["0", "-1", "abc", "1.5", "", "1e3", " 2"])("falls back to page 1 for %j", (page) => {
    expect(parseProductListParams({ page }).page).toBe(1);
  });

  it("parses a valid page number", () => {
    expect(parseProductListParams({ page: "3" }).page).toBe(3);
  });

  it("trims q", () => {
    expect(parseProductListParams({ q: "  cana  " }).q).toBe("cana");
  });

  it("treats an empty or whitespace-only q as no search", () => {
    expect(parseProductListParams({ q: "" }).q).toBeUndefined();
    expect(parseProductListParams({ q: "   " }).q).toBeUndefined();
  });

  it("truncates a long q", () => {
    const q = parseProductListParams({ q: "a".repeat(MAX_QUERY_LENGTH + 50) }).q;
    expect(q).toBe("a".repeat(MAX_QUERY_LENGTH));
  });

  it("takes the first value of repeated params", () => {
    expect(
      parseProductListParams({ q: ["cana", "sapun"], status: ["draft", "approved"], page: ["2", "5"] }),
    ).toEqual({ q: "cana", status: "draft", page: 2, sort: "updated" });
  });

  it("ignores unknown params", () => {
    expect(parseProductListParams({ foo: "bar" })).toEqual(parseProductListParams({}));
  });
});

describe("productListQuery", () => {
  it("omits default values", () => {
    expect(productListQuery({ status: "all", page: 1, sort: "updated" })).toEqual({});
  });

  it("includes non-default values", () => {
    expect(productListQuery({ q: "cana", status: "draft", page: 2, sort: "name" })).toEqual({
      q: "cana",
      status: "draft",
      page: "2",
      sort: "name",
    });
  });

  it("applies a page override and keeps the other values", () => {
    expect(productListQuery({ q: "cana", status: "draft", page: 2, sort: "name" }, { page: 3 })).toEqual({
      q: "cana",
      status: "draft",
      page: "3",
      sort: "name",
    });
  });

  it("resets the page when the status changes", () => {
    expect(productListQuery({ q: "cana", status: "draft", page: 4, sort: "name" }, { status: "approved" })).toEqual({
      q: "cana",
      status: "approved",
      sort: "name",
    });
  });

  it("resets the page when the search or sort changes", () => {
    const params = { q: "cana", status: "all", page: 4, sort: "updated" } as const;
    expect(productListQuery(params, { q: "sapun" })).toEqual({ q: "sapun" });
    expect(productListQuery(params, { sort: "price-asc" })).toEqual({ q: "cana", sort: "price-asc" });
  });

  it("clears the search with q: undefined", () => {
    expect(productListQuery({ q: "cana", status: "none", page: 2, sort: "updated" }, { q: undefined })).toEqual({
      status: "none",
    });
  });
});

describe("productDetailHref / productListHref", () => {
  const id = "3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b";

  it("links to the product with the list's search, filter, page and sort", () => {
    expect(productDetailHref(id, { q: "săpun", status: "draft", page: 3, sort: "name" })).toEqual({
      pathname: `/dashboard/products/${id}`,
      query: { q: "săpun", status: "draft", page: "3", sort: "name" },
    });
  });

  it("leaves default values out, so an unfiltered list links to the plain product URL", () => {
    expect(productDetailHref(id, DEFAULT_PRODUCT_LIST_PARAMS)).toEqual({
      pathname: `/dashboard/products/${id}`,
      query: {},
    });
  });

  it("the back link restores the list the user came from", () => {
    const fromList = { q: "cana", status: "approved", page: 2, sort: "price-asc" } as const;
    const detailQuery = productDetailHref(id, fromList).query;
    expect(productListHref(parseProductListParams(detailQuery))).toEqual({
      pathname: "/dashboard/products",
      query: { q: "cana", status: "approved", page: "2", sort: "price-asc" },
    });
  });

  it("the back link drops junk params and keeps the valid ones", () => {
    expect(
      productListHref(parseProductListParams({ status: "deleted", page: "-4", sort: "name", utm: "x" })),
    ).toEqual({ pathname: "/dashboard/products", query: { sort: "name" } });
  });

  it("the back link is the plain list without params", () => {
    expect(productListHref(parseProductListParams({}))).toEqual({ pathname: "/dashboard/products", query: {} });
  });
});

describe("product page versions (?v=)", () => {
  const id = "3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b";

  it("links to one version, keeping the list state", () => {
    expect(productDetailHref(id, { q: "cana", status: "approved", page: 2, sort: "name" }, 3)).toEqual({
      pathname: `/dashboard/products/${id}`,
      query: { q: "cana", status: "approved", page: "2", sort: "name", v: "3" },
    });
  });

  it("links to the latest version without v", () => {
    expect(productDetailHref(id, DEFAULT_PRODUCT_LIST_PARAMS, null).query).toEqual({});
  });

  it.each([
    [{ v: "3" }, 3],
    [{ v: ["2", "5"] }, 2],
    [{}, null],
    [{ v: "0" }, null],
    [{ v: "-1" }, null],
    [{ v: "1.5" }, null],
    [{ v: "abc" }, null],
    [{ v: "99999999999" }, null],
  ])("parses %j as version %j", (searchParams, expected) => {
    expect(parseVersionParam(searchParams)).toBe(expected);
  });

  it("is ignored by the list params", () => {
    expect(parseProductListParams({ v: "3", status: "draft" })).toEqual({ ...DEFAULT_PRODUCT_LIST_PARAMS, status: "draft" });
  });
});
