import { describe, expect, it } from "vitest";
import { loadDemoFixtures } from "@/server/dev/demo-fixtures";
import { demoProductId } from "@/server/dev/demo-ids";
import { LANDING_EXAMPLE_HANDLE, landingExample } from "./landing-example";

// The landing page's before/after must be the real demo product, unedited.
describe("landingExample", () => {
  const fixtures = loadDemoFixtures();
  const product = fixtures.products.find((p) => p.handle === LANDING_EXAMPLE_HANDLE)!;
  const approved = fixtures.descriptions[LANDING_EXAMPLE_HANDLE]!.find((v) => v.status === "approved")!;

  it("is the teapot from the Casa Livezii demo shop", () => {
    expect(LANDING_EXAMPLE_HANDLE).toBe("ceainic-ceramica");
    expect(landingExample().productName).toBe(product.name);
    expect(landingExample().productId).toBe(demoProductId("ceainic-ceramica"));
  });

  it("shows the imported description as the before", () => {
    expect(landingExample().before).toBe(product.currentDescription);
  });

  it("shows the approved version as the after, generated and not edited", () => {
    const { after } = landingExample();
    expect(approved.source).toBe("generated");
    expect(after.version).toBe(approved.version);
    expect(after.title).toBe(approved.title);
    expect(after.shortDescription).toBe(approved.shortDescription);
    expect(after.bullets).toEqual(approved.bullets);
    expect(after.metaDescription).toBe(approved.metaDescription);
    expect(after.model).toBe(approved.model);
    expect(after.longDescriptionHtml).toBe(approved.longDescription);
  });

  it("names the model for people, not as an API id", () => {
    expect(approved.model).toBe("claude-haiku-5-5");
    expect(landingExample().after.modelName).toBe("Claude Haiku 5.5");
  });

  it("keeps only the allowed description HTML", () => {
    expect(landingExample().after.longDescriptionHtml).not.toMatch(/<(?!\/?(p|h2|h3|ul|li|strong|em)>)/);
  });
});
