import { describe, expect, it } from "vitest";
import { importMappingSchema, mappedFields, suggestMapping } from "./import-mapping";

describe("suggestMapping", () => {
  it("maps Shopify export headers", () => {
    expect(
      suggestMapping([
        "Handle",
        "Title",
        "Body (HTML)",
        "Vendor",
        "Type",
        "Tags",
        "Published",
        "Option1 Value",
        "Variant SKU",
        "Variant Price",
        "Image Src",
      ]),
    ).toEqual([
      "handle",
      "name",
      "currentDescription",
      "brand",
      "category",
      "tags",
      null,
      null,
      "sku",
      "price",
      "imageUrl",
    ]);
  });

  // Column names of Shopify's current product CSV (the official sample,
  // https://help.shopify.com/csv/product_template.csv).
  it("maps the current Shopify export headers (URL handle, Description, Product image URL)", () => {
    expect(
      suggestMapping([
        "Title",
        "URL handle",
        "Description",
        "Vendor",
        "Product category",
        "Type",
        "Tags",
        "SKU",
        "Option1 value",
        "Price",
        "Product image URL",
        "SEO title",
      ]),
    ).toEqual([
      "name",
      "handle",
      "currentDescription",
      "brand",
      null,
      "category",
      "tags",
      "sku",
      null,
      "price",
      "imageUrl",
      null,
    ]);
  });

  it("maps Romanian aliases regardless of case, spacing and diacritics", () => {
    expect(
      suggestMapping(["  DENUMIRE ", "Preț", "Marcă", "Categorie", "Cod produs", "Descriere", "Imagine", "Etichete"]),
    ).toEqual(["name", "price", "brand", "category", "sku", "currentDescription", "imageUrl", "tags"]);
  });

  it("treats the cedilla and comma-below forms of ș/ț the same in headers", () => {
    expect(suggestMapping(["Preţ", "Pret"])).toEqual(["price", null]);
  });

  it("maps English aliases", () => {
    expect(
      suggestMapping(["Name", "Description", "Brand", "Category", "SKU", "Price", "Image URL", "Slug"]),
    ).toEqual(["name", "currentDescription", "brand", "category", "sku", "price", "imageUrl", "handle"]);
  });

  it("leaves unknown headers unmapped", () => {
    expect(suggestMapping(["Stoc", "Greutate", ""])).toEqual([null, null, null]);
  });

  it("maps a field to the first matching column only", () => {
    expect(suggestMapping(["Nume", "Title", "Denumire"])).toEqual(["name", null, null]);
  });
});

describe("importMappingSchema", () => {
  it("accepts fields and nulls", () => {
    expect(importMappingSchema.safeParse(["name", null, "price"]).success).toBe(true);
  });

  it("rejects a field used twice", () => {
    expect(importMappingSchema.safeParse(["name", "price", "name"]).success).toBe(false);
  });

  it("rejects unknown fields", () => {
    expect(importMappingSchema.safeParse(["name", "shopId"]).success).toBe(false);
  });
});

describe("mappedFields", () => {
  it("lists the mapped fields in column order", () => {
    expect(mappedFields([null, "sku", "name", null])).toEqual(["sku", "name"]);
  });
});
