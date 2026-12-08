import { describe, expect, it } from "vitest";
import { demoDescriptionId, demoProductId, demoShopId } from "./demo-ids";

// Shared demo links depend on these ids: they must never change.
describe("demo ids", () => {
  it("are the same name-based UUIDs as before they moved out of demo-shop.ts", () => {
    expect(demoShopId()).toBe("bddb47af-57c7-583f-b177-c62cfb1c0873");
    expect(demoProductId("miere-salcam")).toBe("09c615a8-57ba-5f7a-80f5-c45ed8f374f5");
    expect(demoDescriptionId("miere-salcam", 1)).toBe("e8ebe3fa-028c-51fc-ab46-ccd64116c2af");
  });
});
