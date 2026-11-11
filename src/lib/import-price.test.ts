import { describe, expect, it } from "vitest";
import { formatPreviewPrice } from "./import-price";

describe("formatPreviewPrice", () => {
  it("formats a normalised price per locale", () => {
    expect(formatPreviewPrice({ price: "49.90", priceCell: "49,90" }, "ro")).toBe("49,90");
    expect(formatPreviewPrice({ price: "49.90", priceCell: "49,90" }, "en")).toBe("49.90");
    expect(formatPreviewPrice({ price: "1299.00", priceCell: "1299" }, "en")).toBe("1,299.00");
  });

  it("shows the raw cell when there is no valid price", () => {
    expect(formatPreviewPrice({ price: null, priceCell: "abc" }, "ro")).toBe("abc");
  });

  it("shows a dash for an empty price", () => {
    expect(formatPreviewPrice({ price: null, priceCell: "" }, "en")).toBe("—");
  });
});
