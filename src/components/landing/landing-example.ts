import { z } from "zod";
import { sanitizeDescriptionHtml } from "@/lib/description-html";
import { modelDisplayName } from "@/lib/model-name";
import { parseDemoFixtures } from "@/server/dev/demo-fixtures-schema";
import { demoProductId } from "@/server/dev/demo-ids";
import descriptionsJson from "../../../scripts/data/demo-shop/descriptions.json";
import productsJson from "../../../scripts/data/demo-shop/products.json";

// The landing page's before/after: a real product of the Casa Livezii demo
// shop, read from the committed demo fixtures at build time (no database read,
// so the page stays static). Its approved version is generated and was not
// edited by hand; landing-example.test.ts keeps it that way.

// The teapot: the shortest, driest source text of the approved, generated
// demo products. It also has a newer draft, so the link opens the approved
// version (?v=N), the one shown here.
export const LANDING_EXAMPLE_HANDLE = "ceainic-ceramica";

export interface LandingExample {
  productId: string;
  productName: string;
  /** The description the product was imported with. */
  before: string;
  after: {
    title: string;
    shortDescription: string;
    /** Sanitized: only the allowed description tags. */
    longDescriptionHtml: string;
    bullets: string[];
    metaDescription: string;
    model: string | null;
    /** "claude-haiku-5-5" → "Claude Haiku 5.5". */
    modelName: string;
    /** The approved version's number (the demo link opens it). */
    version: number;
  };
}

export function landingExample(): LandingExample {
  const result = parseDemoFixtures(productsJson, descriptionsJson);
  if (!result.success) throw new Error(`Invalid demo fixtures:\n${z.prettifyError(result.error)}`);
  const fixtures = result.data;

  const product = fixtures.products.find((p) => p.handle === LANDING_EXAMPLE_HANDLE);
  const approved = fixtures.descriptions[LANDING_EXAMPLE_HANDLE]?.find((v) => v.status === "approved");
  if (!product || !approved || approved.source !== "generated") {
    throw new Error(`The landing example "${LANDING_EXAMPLE_HANDLE}" needs an approved, generated description`);
  }

  return {
    productId: demoProductId(product.handle),
    productName: product.name,
    before: product.currentDescription,
    after: {
      title: approved.title,
      shortDescription: approved.shortDescription,
      longDescriptionHtml: sanitizeDescriptionHtml(approved.longDescription),
      bullets: approved.bullets,
      metaDescription: approved.metaDescription,
      model: approved.model,
      modelName: approved.model ? modelDisplayName(approved.model) : "",
      version: approved.version,
    },
  };
}

