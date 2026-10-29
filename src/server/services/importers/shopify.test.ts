import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseShopifyCsv } from "./shopify";

function fixture(name: string): string {
  return readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), "utf8");
}

// Inline CSVs for cases that don't need a fixture file.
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

function csv(rows: Partial<Record<Column, string>>[], eol = "\n"): string {
  return [COLUMNS.join(","), ...rows.map(line)].join(eol) + eol;
}

function variant(handle: string, price: string, sku = `${handle}-sku`) {
  return { Handle: handle, "Option1 Value": "Default Title", "Variant SKU": sku, "Variant Price": price };
}

describe("parseShopifyCsv: mapping", () => {
  it("groups variant rows into one product with data from the first row", () => {
    const { products, errors } = parseShopifyCsv(fixture("variants.csv"));

    expect(errors).toEqual([]);
    expect(products).toHaveLength(1);
    const [product] = products;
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

  it("takes the first non-empty image and ignores image-only rows for variants", () => {
    const { products, errors } = parseShopifyCsv(fixture("extra-images.csv"));

    expect(errors).toEqual([]);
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

  it("keeps Body (HTML) with commas, quotes and line breaks intact", () => {
    const { products, errors } = parseShopifyCsv(fixture("html-body.csv"));

    expect(errors).toEqual([]);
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
    expect(products[1]).toMatchObject({
      handle: "suport-laptop",
      name: "Suport laptop",
      currentDescription: "<p>Aluminiu.</p>",
      price: "99.00",
      tags: [],
    });
  });

  it("keeps Romanian diacritics unchanged, including the cedilla forms", () => {
    const { products, errors } = parseShopifyCsv(fixture("diacritics.csv"));

    expect(errors).toEqual([]);
    // Comma-below forms: ș U+0219, ț U+021B, Ș U+0218, Ț U+021A.
    expect(products[0]).toMatchObject({
      name: "Geantă din piele ȘIC",
      currentDescription:
        "<p>Încăpătoare, ușoară și rezistentă. Țesătură fină în interior.</p>",
      brand: "Măiestrie Țărănească",
      category: "Genți",
      tags: ["piele", "mână", "Ăla", "ÂNCĂ", "Îmbrăcăminte"],
    });
    // Cedilla forms: ş U+015F, ţ U+0163, Ş U+015E, Ţ U+0162. Not converted.
    expect(products[1]).toMatchObject({
      name: "Pernuţă decorativă cu şnur",
      currentDescription: "<p>Ţesută manual. Ştergere uşoară.</p>",
      brand: "Şezătoarea",
      category: "Decoraţiuni",
      tags: ["ţesut", "şnur"],
    });
  });

  it("gives the same result for a Buffer as for a string", () => {
    const text = fixture("diacritics.csv");

    expect(parseShopifyCsv(Buffer.from(text, "utf8"))).toEqual(parseShopifyCsv(text));
  });

  it("splits tags on commas, trims them and drops empties", () => {
    const { products } = parseShopifyCsv(
      csv([
        { ...variant("a", "10"), Title: "A", Tags: "  vară, , bumbac ,Sport," },
        { ...variant("b", "10"), Title: "B", Tags: "" },
      ]),
    );

    expect(products[0].tags).toEqual(["vară", "bumbac", "Sport"]);
    expect(products[1].tags).toEqual([]);
  });

  it("maps empty optional cells to null", () => {
    const { products, errors } = parseShopifyCsv(csv([{ Handle: "gol", Title: "Produs gol" }]));

    expect(errors).toEqual([]);
    expect(products[0]).toMatchObject({
      handle: "gol",
      name: "Produs gol",
      currentDescription: null,
      brand: null,
      category: null,
      tags: [],
      sku: null,
      price: null,
      imageUrl: null,
    });
  });

  it("normalises prices to two decimals", () => {
    const { products, errors } = parseShopifyCsv(
      csv([
        { ...variant("a", "49.9"), Title: "A" },
        { ...variant("b", "120"), Title: "B" },
        { ...variant("c", "0.5"), Title: "C" },
      ]),
    );

    expect(errors).toEqual([]);
    expect(products.map((p) => p.price)).toEqual(["49.90", "120.00", "0.50"]);
  });

  it("groups rows with the same handle even when they are not adjacent", () => {
    const { products } = parseShopifyCsv(
      csv([
        { ...variant("a", "10", "A-1"), Title: "A" },
        { ...variant("b", "20", "B-1"), Title: "B" },
        { ...variant("a", "15", "A-2") },
      ]),
    );

    expect(products.map((p) => p.handle)).toEqual(["a", "b"]);
    expect(products[0].raw).toHaveLength(2);
    expect(products[0]).toMatchObject({ sku: "A-1", price: "10.00" });
  });

  it("takes product data from the first row that has a Title", () => {
    const { products, errors } = parseShopifyCsv(
      csv([
        { Handle: "a", "Image Src": "https://cdn.example.com/a.jpg" },
        { ...variant("a", "10"), Title: "Tricou A", Vendor: "Primul" },
        { ...variant("a", "12"), Title: "Tricou B", Vendor: "Al doilea" },
      ]),
    );

    expect(errors).toEqual([]);
    expect(products).toHaveLength(1);
    expect(products[0]).toMatchObject({
      name: "Tricou A",
      brand: "Primul",
      imageUrl: "https://cdn.example.com/a.jpg",
      price: "10.00",
    });
  });

  it("trims values", () => {
    const { products } = parseShopifyCsv(
      csv([{ Handle: " tricou-alb ", Title: "  Tricou alb  ", "Variant SKU": " TA-1 ", "Variant Price": " 50 " }]),
    );

    expect(products[0]).toMatchObject({
      handle: "tricou-alb",
      name: "Tricou alb",
      sku: "TA-1",
      price: "50.00",
    });
  });
});

describe("parseShopifyCsv: encoding and line endings", () => {
  const plain = csv([{ ...variant("tricou", "10"), Title: "Tricou" }]);

  it("strips a UTF-8 BOM from a string", () => {
    const { products, errors } = parseShopifyCsv(`﻿${plain}`);

    expect(errors).toEqual([]);
    expect(products.map((p) => p.handle)).toEqual(["tricou"]);
  });

  it("strips a UTF-8 BOM from a Buffer", () => {
    const input = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(plain, "utf8")]);
    const { products, errors } = parseShopifyCsv(input);

    expect(errors).toEqual([]);
    expect(products.map((p) => p.handle)).toEqual(["tricou"]);
  });

  it("accepts CRLF line endings", () => {
    const rows = [
      { ...variant("a", "10"), Title: "Șosete", Tags: "lână, iarnă", "Image Src": "https://cdn.example.com/a.jpg" },
      { ...variant("b", "20"), Title: "Fular" },
    ];
    const lf = parseShopifyCsv(csv(rows, "\n"));
    const crlf = parseShopifyCsv(csv(rows, "\r\n"));

    expect(crlf.errors).toEqual([]);
    expect(crlf.products).toEqual(lf.products);
    for (const product of crlf.products) {
      expect(JSON.stringify(product)).not.toContain("\\r");
    }
  });

  it("rejects a Buffer that is not valid UTF-8", () => {
    // 0xBA is "ș" in Windows-1250 and is not valid UTF-8 on its own.
    const input = Buffer.concat([
      Buffer.from("Handle,Title\nsapun,S", "utf8"),
      Buffer.from([0xba]),
      Buffer.from("pun\n", "utf8"),
    ]);
    const { products, errors } = parseShopifyCsv(input);

    expect(products).toEqual([]);
    expect(errors).toEqual([{ row: null, message: expect.stringContaining("UTF-8") }]);
  });
});

describe("parseShopifyCsv: row errors", () => {
  it("rejects a row without Handle and imports the rest", () => {
    const { products, errors } = parseShopifyCsv(fixture("missing-handle.csv"));

    expect(errors).toEqual([{ row: 3, message: expect.stringContaining("Handle") }]);
    expect(errors[0]).not.toHaveProperty("handle");
    expect(products.map((p) => p.handle)).toEqual(["sapun-lavanda", "sampon-solid"]);
  });

  it("reports a handle with no Title on any row and imports the rest", () => {
    const { products, errors } = parseShopifyCsv(
      csv([
        { ...variant("bun", "10"), Title: "Bun" },
        { ...variant("fara-titlu", "10") },
        { Handle: "fara-titlu", "Image Src": "https://cdn.example.com/x.jpg" },
      ]),
    );

    expect(errors).toEqual([{ row: 3, handle: "fara-titlu", message: expect.stringContaining("Title") }]);
    expect(products.map((p) => p.handle)).toEqual(["bun"]);
  });

  it.each(["abc", "-5", "12,50", "12.345", "123456789.00", "1e3"])(
    "reports invalid price %j as a row error",
    (price) => {
      const { errors } = parseShopifyCsv(
        csv([
          { ...variant("bun", "10"), Title: "Bun" },
          { ...variant("rau", price), Title: "Rău" },
        ]),
      );

      expect(errors).toEqual([{ row: 3, handle: "rau", message: expect.stringContaining("Preț") }]);
    },
  );

  it("keeps the price of the first variant when a later variant has an invalid price", () => {
    const { products, errors } = parseShopifyCsv(
      csv([
        { ...variant("a", "10", "A-1"), Title: "A" },
        { ...variant("a", "abc", "A-2") },
        { ...variant("a", "12", "A-3") },
      ]),
    );

    expect(errors).toEqual([{ row: 3, handle: "a", message: expect.stringContaining("Preț") }]);
    expect(products).toHaveLength(1);
    expect(products[0]).toMatchObject({ sku: "A-1", price: "10.00" });
    expect(products[0].raw).toHaveLength(3);
  });

  it("imports the product with price null when the first variant row has an invalid price", () => {
    const { products, errors } = parseShopifyCsv(
      csv([
        { ...variant("a", "abc", "A-1"), Title: "Tricou A" },
        { ...variant("a", "10", "A-2") },
        { ...variant("a", "12", "A-3") },
      ]),
    );

    expect(errors).toEqual([{ row: 2, handle: "a", message: expect.stringContaining("Preț") }]);
    expect(products).toHaveLength(1);
    expect(products[0]).toMatchObject({ name: "Tricou A", sku: "A-1", price: null });
    expect(products[0].raw[0]["Variant Price"]).toBe("abc");
  });

  it("imports a single-row product with an invalid price with price null", () => {
    const { products, errors } = parseShopifyCsv(csv([{ ...variant("a", "abc"), Title: "A" }]));

    expect(errors).toEqual([{ row: 2, handle: "a", message: expect.stringContaining("Preț") }]);
    expect(products).toHaveLength(1);
    expect(products[0]).toMatchObject({ name: "A", price: null });
  });

  it("numbers rows as a spreadsheet does, across multi-line cells and blank lines", () => {
    const input = [
      COLUMNS.join(","),
      line({ ...variant("lampa", "10"), Title: "Lampă", "Body (HTML)": "<p>Unu</p>\n<p>Doi</p>\n<p>Trei</p>" }),
      "",
      line({ Title: "Fără handle" }),
      line({ ...variant("rau", "abc"), Title: "Rău" }),
    ].join("\n") + "\n";
    const { products, errors } = parseShopifyCsv(input);

    expect(errors).toEqual([
      { row: 4, message: expect.stringContaining("Handle") },
      { row: 5, handle: "rau", message: expect.stringContaining("Preț") },
    ]);
    expect(products.map((p) => p.handle)).toEqual(["lampa", "rau"]);
  });
});

describe("parseShopifyCsv: file errors", () => {
  it("rejects a file without the Title column", () => {
    const { products, errors } = parseShopifyCsv(fixture("missing-title-column.csv"));

    expect(products).toEqual([]);
    expect(errors).toEqual([{ row: 1, message: expect.stringContaining("Title") }]);
  });

  it("rejects a file without the Handle column", () => {
    const { products, errors } = parseShopifyCsv("Title,Variant Price\nTricou,10\n");

    expect(products).toEqual([]);
    expect(errors).toEqual([{ row: 1, message: expect.stringContaining("Handle") }]);
  });

  it("reports each missing required column", () => {
    const { products, errors } = parseShopifyCsv("Vendor,Variant Price\nAtelier,10\n");

    expect(products).toEqual([]);
    expect(errors).toEqual([
      { row: 1, message: expect.stringContaining("Handle") },
      { row: 1, message: expect.stringContaining("Title") },
    ]);
  });

  it("reports a semicolon-separated file with one clear error", () => {
    const { products, errors } = parseShopifyCsv("Handle;Title;Variant Price\ntricou;Tricou;10\n");

    expect(products).toEqual([]);
    expect(errors).toEqual([{ row: 1, message: expect.stringContaining(";") }]);
  });

  it("rejects a file over 5 MB, counting bytes rather than characters", () => {
    // 2.7 million "ă" is under 5 MiB of characters but 5.4 MB of UTF-8 bytes.
    const input = `Handle,Title\na,${"ă".repeat(2_700_000)}\n`;
    expect(input.length).toBeLessThan(5 * 1024 * 1024);

    const { products, errors } = parseShopifyCsv(input);

    expect(products).toEqual([]);
    expect(errors).toEqual([{ row: null, message: expect.stringContaining("5 MB") }]);
  });

  it("rejects a file with more than 1,000 products", () => {
    const rows = Array.from({ length: 1001 }, (_, i) => ({ Handle: `p-${i}`, Title: `Produs ${i}` }));
    const { products, errors } = parseShopifyCsv(csv(rows));

    expect(products).toEqual([]);
    expect(errors).toEqual([{ row: null, message: expect.stringContaining("1.000") }]);
  });

  it("accepts exactly 1,000 products", () => {
    const rows = Array.from({ length: 1000 }, (_, i) => ({ Handle: `p-${i}`, Title: `Produs ${i}` }));
    const { products, errors } = parseShopifyCsv(csv(rows));

    expect(errors).toEqual([]);
    expect(products).toHaveLength(1000);
  });

  it("reports an unreadable CSV instead of throwing", () => {
    const input = 'Handle,Title\ntricou,"Tricou fără ghilimele de închidere\n';

    expect(() => parseShopifyCsv(input)).not.toThrow();
    const { products, errors } = parseShopifyCsv(input);
    expect(products).toEqual([]);
    expect(errors).toEqual([{ row: null, message: expect.stringContaining("CSV") }]);
  });

  it("reports missing columns for empty input", () => {
    const { products, errors } = parseShopifyCsv("");

    expect(products).toEqual([]);
    expect(errors).toEqual([
      { row: 1, message: expect.stringContaining("Handle") },
      { row: 1, message: expect.stringContaining("Title") },
    ]);
  });

  it("returns nothing for a header-only file", () => {
    expect(parseShopifyCsv("Handle,Title,Variant Price\n")).toEqual({ products: [], errors: [] });
  });
});
