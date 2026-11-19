import { z } from "zod";
import { DESCRIPTION_LIMITS } from "./description-limits";

// The structured output Claude must return for one product (docs/phase-1.md).
export const descriptionOutputSchema = z.object({
  // SEO title, exported as Shopify's "SEO Title".
  title: z.string().trim().min(1).max(DESCRIPTION_LIMITS.title),
  shortDescription: z.string().trim().min(1).max(DESCRIPTION_LIMITS.shortDescription),
  // HTML; sanitized on the server before it is saved.
  longDescription: z.string().trim().min(1),
  bullets: z
    .array(z.string().trim().min(1))
    .min(DESCRIPTION_LIMITS.bullets.min)
    .max(DESCRIPTION_LIMITS.bullets.max),
  metaDescription: z.string().trim().min(1).max(DESCRIPTION_LIMITS.metaDescription),
});

export type DescriptionOutput = z.infer<typeof descriptionOutputSchema>;
