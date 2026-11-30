import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAX_FILE_BYTES, MAX_ROWS } from "@/lib/import-issues";
import { parseProductCsv, type ParsedCsv } from "./csv";

function fixture(name: string): Buffer {
  return readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url));
}

function bytes(text: string): Buffer {
  return Buffer.from(text, "utf8");
}

function productsOf(result: ParsedCsv) {
  return result.rows.flatMap((row) => (row.product ? [row.product] : []));
}

function rowErrorsOf(result: ParsedCsv) {
  return result.rows.flatMap((row) => row.errors);
}

// Inline Shopify CSVs for cases that don't need a fixture file.
const COLUMNS = [
  "Handle",
  "Title",
  "Body (HTML)",
  "Vendor",
  "Type",
  "Tags",
  "Option1 Value",
  "Variant SKU",
  "Variant Price",
  "Image Src",
] as const;
type Column = (typeof COLUMNS)[number];

function quote(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function line(fields: Partial<Record<Column, string>>): string {
  return COLUMNS.map((column) => quote(fields[column] ?? "")).join(",");
}

function shopifyCsv(rows: Partial<Record<Column, string>>[], eol = "\n"): Buffer {
  return bytes([COLUMNS.join(","), ...rows.map(line)].join(eol) + eol);
}

function variant(handle: string, price: string, sku = `${handle}-sku`) {
  return { Handle: handle, "Option1 Value": "Default Title", "Variant SKU": sku, "Variant Price": price };
}

describe("parseProductCsv: generic files", () => {
  it("parses a comma-separated file with English headers", () => {
    const result = parseProductCsv(fixture("comma.csv"));

    expect(result.fileErrors).toEqual([]);
    expect(result.source).toBe("csv");
    expect(result.headers).toEqual([
      "Name",
      "Description",
      "Brand",
      "Category",
      "SKU",
      "Price",
      "Image URL",
      "Stock",
    ]);
    expect(result.mappedFields).toEqual([
      "name",
      "currentDescription",
      "brand",
      "category",
      "sku",
      "price",
      "imageUrl",
    ]);
    expect(rowErrorsOf(result)).toEqual([]);
    expect(result.rows.map((row) => [row.row, row.generatedHandleBase])).toEqual([
      [2, "cana-alba"],
      [3, "farfurie-adanca"],
    ]);
    expect(productsOf(result)).toEqual([
      {
        handle: "cana-alba",
        name: "Cană albă",
        currentDescription: "<p>Cană de 300 ml.</p>",
        brand: "Lut & Foc",
        category: "Căni",
        tags: [],
        sku: "CANA-01",
        price: "45.50",
        imageUrl: "https://cdn.example.com/cana.jpg",
        source: "csv",
        shopifyHandle: null,
        shopifyTitle: null,
        raw: [
          {
            Name: "Cană albă",
            Description: "<p>Cană de 300 ml.</p>",
            Brand: "Lut & Foc",
            Category: "Căni",
            SKU: "CANA-01",
            Price: "45.5",
            "Image URL": "https://cdn.example.com/cana.jpg",
            Stock: "12",
          },
        ],
      },
      expect.objectContaining({
        handle: "farfurie-adanca",
        name: "Farfurie adâncă",
        currentDescription: null,
        imageUrl: null,
        price: "60.00",
      }),
    ]);
  });

  it("parses a semicolon-separated file with a UTF-8 BOM and comma decimals", () => {
    const result = parseProductCsv(fixture("semicolon-bom.csv"));

    expect(result.fileErrors).toEqual([]);
    // The BOM must not end up in the first header.
    expect(result.headers[0]).toBe("Denumire");
    expect(result.mapping).toEqual([
      "name",
      "currentDescription",
      "brand",
      "category",
      "sku",
      "price",
      "tags",
    ]);
    expect(rowErrorsOf(result)).toEqual([]);
    expect(productsOf(result)).toEqual([
      expect.objectContaining({
        handle: "sapun-cu-lavanda",
        name: "Săpun cu lavandă",
        // A comma inside a cell is plain text in a ;-separated file.
        currentDescription: "Mic, parfumat, natural",
        sku: "SAP-01",
        price: "49.90",
        tags: ["lavandă", "natural"],
      }),
      expect.objectContaining({ handle: "sampon-solid", name: "Șampon solid", price: "32.00" }),
    ]);
    for (const product of productsOf(result)) {
      expect(JSON.stringify(product)).not.toContain("\\r");
    }
  });

  it("decodes a windows-1250 file and keeps the cedilla forms", () => {
    const result = parseProductCsv(fixture("win1250.csv"));

    expect(result.fileErrors).toEqual([]);
    expect(result.headers).toEqual(["Nume", "Preţ", "Marcă", "Categorie"]);
    expect(result.mapping).toEqual(["name", "price", "brand", "category"]);
    expect(rowErrorsOf(result)).toEqual([]);
    // Cedilla forms ş U+015F, ţ U+0163, Ş U+015E, Ţ U+0162: never converted.
    expect(productsOf(result)).toEqual([
      expect.objectContaining({
        name: "Pernuţă cu şnur",
        price: "89.00",
        brand: "Şezătoarea",
        category: "Decoraţiuni",
      }),
      expect.objectContaining({
        name: "Încălţăminte din piele",
        price: "249.90",
        brand: "Ţara Bârsei",
        category: "Încălţăminte",
      }),
    ]);
  });

  it("decodes a string and its UTF-8 bytes with a BOM the same way", () => {
    const text = "Nume,Preț\nCană,10\n";
    const withBom = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), bytes(text)]);

    expect(parseProductCsv(withBom)).toEqual(parseProductCsv(bytes(text)));
  });

  it("picks the delimiter from the header, ignoring delimiters inside quotes", () => {
    const result = parseProductCsv(bytes('Nume,Preț,"Marcă; producător"\n"Cană; mare",10,Lut\n'));

    expect(result.headers).toEqual(["Nume", "Preț", "Marcă; producător"]);
    expect(productsOf(result)[0]).toMatchObject({ name: "Cană; mare", price: "10.00" });
  });

  it("applies a mapping override", () => {
    const text = "Cod,Titlu scurt,Denumire\nA-1,Cană,Cană albă de 300 ml\n";
    const suggested = parseProductCsv(bytes(text));
    expect(suggested.mapping).toEqual(["sku", null, "name"]);

    const result = parseProductCsv(bytes(text), ["sku", "name", null]);

    expect(result.mapping).toEqual(["sku", "name", null]);
    expect(result.mappedFields).toEqual(["sku", "name"]);
    expect(productsOf(result)[0]).toMatchObject({ name: "Cană", sku: "A-1", handle: "cana" });
  });

  it("gives products with the same name distinct generated handles", () => {
    const result = parseProductCsv(bytes("Nume\nCană albă\nCană  Albă\nCana alba\n"));

    expect(productsOf(result).map((p) => p.handle)).toEqual(["cana-alba", "cana-alba-2", "cana-alba-3"]);
    expect(result.rows.map((row) => row.generatedHandleBase)).toEqual(["cana-alba", "cana-alba", "cana-alba"]);
  });

  it("falls back to a fixed handle when the name has no letters or digits", () => {
    const result = parseProductCsv(bytes("Nume\n***\n"));

    expect(productsOf(result)[0].handle).toBe("produs");
  });

  it("splits tags on commas, trims them and drops empties", () => {
    const result = parseProductCsv(bytes('Nume,Etichete\nA,"  vară, , bumbac ,Sport,"\nB,\n'));

    expect(productsOf(result).map((p) => p.tags)).toEqual([["vară", "bumbac", "Sport"], []]);
  });

  it("normalises prices with a dot or a comma to two decimals", () => {
    const result = parseProductCsv(bytes('Nume,Preț\nA,49.9\nB,120\nC,"0,5"\nD,"12,50"\nE,\n'));

    expect(rowErrorsOf(result)).toEqual([]);
    expect(productsOf(result).map((p) => p.price)).toEqual(["49.90", "120.00", "0.50", "12.50", null]);
  });

  it("returns the cells shown in the preview for every row, valid or not", () => {
    const result = parseProductCsv(bytes("Nume,Cod,Preț\nCană,C-1,10\n,X-1,abc\n"));

    expect(result.rows.map((row) => row.cells)).toEqual([
      { name: "Cană", sku: "C-1", price: "10" },
      { name: "", sku: "X-1", price: "abc" },
    ]);
  });
});

describe("parseProductCsv: row errors", () => {
  it("reports bad rows with spreadsheet row numbers and keeps the valid ones", () => {
    const result = parseProductCsv(fixture("bad-rows.csv"));

    expect(result.fileErrors).toEqual([]);
    expect(result.rows.map((row) => [row.row, row.errors])).toEqual([
      [2, []],
      [3, [{ code: "nameRequired", row: 3 }]],
      [4, [{ code: "invalidPrice", row: 4, value: "doi lei" }]],
      [5, [{ code: "duplicateSku", row: 5, value: "CANA-01" }]],
      [6, []],
    ]);
    expect(productsOf(result).map((p) => [p.name, p.sku, p.price])).toEqual([
      ["Cană albă", "CANA-01", "45.00"],
      ["Pahar", "PAH-01", "12.50"],
    ]);
  });

  it.each(["abc", "-5", "12.345", "123456789.00", "1e3", "1.299,00"])(
    "reports invalid price %j",
    (price) => {
      const result = parseProductCsv(bytes(`Nume,Preț\nRău,"${price}"\n`));

      expect(rowErrorsOf(result)).toEqual([{ code: "invalidPrice", row: 2, value: price }]);
      expect(productsOf(result)).toEqual([]);
    },
  );

  it("reports a row with both errors once per error", () => {
    const result = parseProductCsv(bytes("Nume,Preț\n,abc\n"));

    expect(rowErrorsOf(result)).toEqual([
      { code: "nameRequired", row: 2 },
      { code: "invalidPrice", row: 2, value: "abc" },
    ]);
  });

  it("reports an empty handle cell when the Handle column is mapped", () => {
    const result = parseProductCsv(fixture("missing-handle.csv"));

    expect(rowErrorsOf(result)).toEqual([{ code: "handleRequired", row: 3 }]);
    expect(productsOf(result).map((p) => p.handle)).toEqual(["sapun-lavanda", "sampon-solid"]);
  });

  it("numbers rows as a spreadsheet does, across multi-line cells and blank lines", () => {
    const input =
      [
        COLUMNS.join(","),
        line({ ...variant("lampa", "10"), Title: "Lampă", "Body (HTML)": "<p>Unu</p>\n<p>Doi</p>\n<p>Trei</p>" }),
        "",
        line({ Title: "Fără handle" }),
        line({ ...variant("rau", "abc"), Title: "Rău" }),
      ].join("\n") + "\n";
    const result = parseProductCsv(bytes(input));

    expect(rowErrorsOf(result)).toEqual([
      { code: "handleRequired", row: 4 },
      { code: "invalidPrice", row: 5, value: "abc" },
    ]);
    expect(productsOf(result).map((p) => p.handle)).toEqual(["lampa"]);
  });
});

describe("parseProductCsv: Shopify exports", () => {
  it("collapses variant rows into one product with the first variant's SKU and price", () => {
    const result = parseProductCsv(fixture("variants.csv"));

    expect(result.source).toBe("shopify-csv");
    expect(result.fileErrors).toEqual([]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({ row: 2, errors: [], generatedHandleBase: null });
    const [product] = productsOf(result);
    expect(product).toMatchObject({
      handle: "tricou-bumbac",
      name: "Tricou din bumbac",
      currentDescription: "<p>Tricou moale din bumbac organic.</p>",
      brand: "Atelier Nord",
      category: "Tricouri",
      tags: ["bumbac", "vară"],
      sku: "TRC-S",
      price: "79.90",
      imageUrl: "https://cdn.example.com/tricou-1.jpg",
      source: "shopify-csv",
    });
    expect(product.raw).toHaveLength(3);
    expect(product.raw[0]).toMatchObject({ "Option1 Value": "S", Published: "TRUE" });
    expect(product.raw[1]).toMatchObject({ "Option1 Value": "M", "Variant SKU": "TRC-M" });
    expect(product.raw[2]).toMatchObject({ "Option1 Value": "L", "Variant Price": "89.90" });
  });

  // Shopify's current column names ("URL handle", "Description", "SKU",
  // "Price", "Product image URL"), as in the official sample product CSV.
  it("recognises a current-format Shopify export: handles from the file, variants collapsed", () => {
    const result = parseProductCsv(fixture("shopify-current.csv"));

    expect(result.source).toBe("shopify-csv");
    expect(result.fileErrors).toEqual([]);
    expect(result.rows.map((row) => [row.row, row.errors, row.generatedHandleBase])).toEqual([
      [2, [], null],
      [5, [], null],
    ]);
    const [tricou, cana] = productsOf(result);
    expect(tricou).toMatchObject({
      handle: "tricou-bumbac",
      name: "Tricou din bumbac",
      currentDescription: "<p>Tricou moale din bumbac organic.</p>",
      brand: "Atelier Nord",
      category: "Tricouri",
      tags: ["bumbac", "vară"],
      sku: "TRC-S",
      price: "79.90",
      imageUrl: "https://cdn.example.com/tricou-1.jpg",
      source: "shopify-csv",
    });
    expect(tricou.raw).toHaveLength(3);
    expect(cana).toMatchObject({ handle: "cana-ceramica-albastra", sku: "CAN-350", source: "shopify-csv" });
  });

  describe("the product as Shopify knows it (for the export)", () => {
    it("keeps the Shopify handle and the Title of an older-format export", () => {
      const [product] = productsOf(parseProductCsv(fixture("variants.csv")));
      expect(product).toMatchObject({ shopifyHandle: "tricou-bumbac", shopifyTitle: "Tricou din bumbac" });
    });

    it("keeps the Shopify handle of a current-format export", () => {
      const [, cana] = productsOf(parseProductCsv(fixture("shopify-current.csv")));
      expect(cana).toMatchObject({ shopifyHandle: "cana-ceramica-albastra", shopifyTitle: "Cană ceramică albastră" });
    });

    it("keeps the Title exactly as in the file, while the name is trimmed", () => {
      const [product] = productsOf(
        parseProductCsv(shopifyCsv([{ ...variant("lampa", "10.00"), Title: "  Lampă solară  " }])),
      );
      expect(product).toMatchObject({ name: "Lampă solară", shopifyTitle: "  Lampă solară  ", shopifyHandle: "lampa" });
    });

    it("has neither for a generic CSV", () => {
      for (const product of productsOf(parseProductCsv(fixture("comma.csv")))) {
        expect(product).toMatchObject({ shopifyHandle: null, shopifyTitle: null });
      }
    });
  });

  it("validates after collapsing: nameless variants are fine, a later variant's bad price is ignored", () => {
    const result = parseProductCsv(fixture("variants-bad-price.csv"));

    expect(result.fileErrors).toEqual([]);
    expect(result.rows.map((row) => [row.row, row.errors])).toEqual([
      [2, []],
      [5, [{ code: "nameRequired", row: 5 }]],
    ]);
    expect(productsOf(result)).toEqual([
      expect.objectContaining({ handle: "tricou", sku: "TRC-S", price: "79.90" }),
    ]);
    expect(productsOf(result)[0].raw).toHaveLength(3);
  });

  it("reports an invalid price on the first variant", () => {
    const result = parseProductCsv(
      shopifyCsv([
        { ...variant("a", "abc", "A-1"), Title: "Tricou A" },
        { ...variant("a", "10", "A-2") },
      ]),
    );

    expect(rowErrorsOf(result)).toEqual([{ code: "invalidPrice", row: 2, value: "abc" }]);
    expect(productsOf(result)).toEqual([]);
  });

  it("takes the first non-empty image and ignores image-only rows for variants", () => {
    const result = parseProductCsv(fixture("extra-images.csv"));

    expect(rowErrorsOf(result)).toEqual([]);
    const products = productsOf(result);
    expect(products.map((p) => p.handle)).toEqual(["cana-ceramica", "farfurie-adanca"]);
    expect(products[0]).toMatchObject({
      imageUrl: "https://cdn.example.com/cana-1.jpg",
      sku: "CANA-01",
      price: "45.00",
    });
    expect(products[0].raw).toHaveLength(3);
    expect(products[1]).toMatchObject({
      imageUrl: "https://cdn.example.com/farfurie-1.jpg",
      sku: "FARF-01",
      price: "60.50",
    });
  });

  it("takes product data from the first row that has a Title", () => {
    const result = parseProductCsv(
      shopifyCsv([
        { Handle: "a", "Image Src": "https://cdn.example.com/a.jpg" },
        { ...variant("a", "10"), Title: "Tricou A", Vendor: "Primul" },
        { ...variant("a", "12"), Title: "Tricou B", Vendor: "Al doilea" },
      ]),
    );

    expect(rowErrorsOf(result)).toEqual([]);
    expect(productsOf(result)).toEqual([
      expect.objectContaining({
        name: "Tricou A",
        brand: "Primul",
        imageUrl: "https://cdn.example.com/a.jpg",
        price: "10.00",
      }),
    ]);
  });

  it("groups rows with the same handle even when they are not adjacent", () => {
    const result = parseProductCsv(
      shopifyCsv([
        { ...variant("a", "10", "A-1"), Title: "A" },
        { ...variant("b", "20", "B-1"), Title: "B" },
        { ...variant("a", "15", "A-2") },
      ]),
    );

    const products = productsOf(result);
    expect(products.map((p) => p.handle)).toEqual(["a", "b"]);
    expect(products[0].raw).toHaveLength(2);
    expect(products[0]).toMatchObject({ sku: "A-1", price: "10.00" });
  });

  it("keeps Body (HTML) with commas, quotes and line breaks intact", () => {
    const products = productsOf(parseProductCsv(fixture("html-body.csv")));

    expect(products).toHaveLength(2);
    expect(products[0].currentDescription).toBe(
      [
        "<h3>Lumină caldă, reglabilă</h3>",
        '<p>Brațul se rotește la 180°, iar abajurul are un finisaj "mat".</p>',
        "<ul>",
        "<li>Bec LED, 9 W</li>",
        "<li>Cablu de 1,5 m</li>",
        "</ul>",
      ].join("\n"),
    );
    expect(products[0]).toMatchObject({ tags: ["birou", "LED"], price: "159.00" });
  });

  it("keeps Romanian diacritics unchanged, including the cedilla forms", () => {
    const products = productsOf(parseProductCsv(fixture("diacritics.csv")));

    expect(products[0]).toMatchObject({
      name: "Geantă din piele ȘIC",
      brand: "Măiestrie Țărănească",
      tags: ["piele", "mână", "Ăla", "ÂNCĂ", "Îmbrăcăminte"],
    });
    expect(products[1]).toMatchObject({
      name: "Pernuţă decorativă cu şnur",
      currentDescription: "<p>Ţesută manual. Ştergere uşoară.</p>",
      brand: "Şezătoarea",
      category: "Decoraţiuni",
      tags: ["ţesut", "şnur"],
    });
  });

  it("accepts CRLF line endings", () => {
    const rows = [
      { ...variant("a", "10"), Title: "Șosete", Tags: "lână, iarnă" },
      { ...variant("b", "20"), Title: "Fular" },
    ];
    const lf = parseProductCsv(shopifyCsv(rows, "\n"));
    const crlf = parseProductCsv(shopifyCsv(rows, "\r\n"));

    expect(rowErrorsOf(crlf)).toEqual([]);
    expect(productsOf(crlf)).toEqual(productsOf(lf));
  });

  it("maps empty optional cells to null", () => {
    const result = parseProductCsv(shopifyCsv([{ Handle: "gol", Title: "Produs gol" }]));

    expect(productsOf(result)[0]).toMatchObject({
      handle: "gol",
      currentDescription: null,
      brand: null,
      category: null,
      tags: [],
      sku: null,
      price: null,
      imageUrl: null,
    });
  });

  it("trims values", () => {
    const result = parseProductCsv(
      shopifyCsv([{ Handle: " tricou-alb ", Title: "  Tricou alb  ", "Variant SKU": " TA-1 ", "Variant Price": " 50 " }]),
    );

    expect(productsOf(result)[0]).toMatchObject({
      handle: "tricou-alb",
      name: "Tricou alb",
      sku: "TA-1",
      price: "50.00",
    });
  });
});

describe("parseProductCsv: file errors", () => {
  it("reports a file without a name column, with the headers so the owner can map one", () => {
    const result = parseProductCsv(fixture("missing-title-column.csv"));

    expect(result.fileErrors).toEqual([{ code: "nameNotMapped", row: 1 }]);
    expect(result.rows).toEqual([]);
    expect(result.headers).toContain("Handle");
    expect(result.mapping).not.toContain("name");
  });

  it("rejects a mapping with the wrong number of columns", () => {
    const result = parseProductCsv(bytes("Nume,Preț\nCană,10\n"), ["name"]);

    expect(result.fileErrors).toEqual([{ code: "invalidMapping", row: null }]);
    expect(result.rows).toEqual([]);
    // Falls back to the suggestion so the UI can show valid selects.
    expect(result.mapping).toEqual(["name", "price"]);
  });

  it("rejects a mapping that uses a field twice", () => {
    const result = parseProductCsv(bytes("Nume,Denumire\nCană,Cană\n"), ["name", "name"]);

    expect(result.fileErrors).toEqual([{ code: "invalidMapping", row: null }]);
  });

  it("rejects a file over 2 MB, counting bytes rather than characters", () => {
    // 1.1 million "ă" is under 2 MiB of characters but 2.2 MB of UTF-8 bytes.
    const text = `Nume\n${"ă".repeat(1_100_000)}\n`;
    expect(text.length).toBeLessThan(MAX_FILE_BYTES);

    const result = parseProductCsv(bytes(text));

    expect(result.fileErrors).toEqual([{ code: "tooLarge", row: null, limit: 2 }]);
    expect(result.rows).toEqual([]);
  });

  it("rejects a file with more than 1,000 data rows", () => {
    const rows = Array.from({ length: MAX_ROWS + 1 }, (_, i) => `Produs ${i}`);
    const result = parseProductCsv(bytes(["Nume", ...rows].join("\n")));

    expect(result.fileErrors).toEqual([
      { code: "tooManyRows", row: null, value: "1001", limit: MAX_ROWS },
    ]);
    expect(result.rows).toEqual([]);
  });

  it("accepts exactly 1,000 data rows, not counting blank lines", () => {
    const rows = Array.from({ length: MAX_ROWS }, (_, i) => `Produs ${i}`);
    const result = parseProductCsv(bytes(["Nume", ...rows, "", ""].join("\n")));

    expect(result.fileErrors).toEqual([]);
    expect(productsOf(result)).toHaveLength(MAX_ROWS);
  });

  it.each(["", "   \n\n", "﻿"])("reports an empty file %j", (text) => {
    const result = parseProductCsv(bytes(text));

    expect(result.fileErrors).toEqual([{ code: "empty", row: null }]);
    expect(result.headers).toEqual([]);
  });

  it("returns no rows for a header-only file", () => {
    const result = parseProductCsv(bytes("Nume,Preț\n"));

    expect(result.fileErrors).toEqual([]);
    expect(result.rows).toEqual([]);
  });

  it("reports an unreadable CSV instead of throwing", () => {
    const input = bytes('Nume,Preț\n"Cană fără ghilimele de închidere,10\n');

    expect(() => parseProductCsv(input)).not.toThrow();
    const result = parseProductCsv(input);
    expect(result.fileErrors).toEqual([{ code: "unreadable", row: null }]);
    expect(result.rows).toEqual([]);
  });
});
