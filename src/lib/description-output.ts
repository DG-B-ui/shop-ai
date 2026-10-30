import { z } from "zod";

// The structured output Claude must return for one product (docs/phase-1.md).
export const descriptionOutputSchema = z.object({
  // SEO title, exported as Shopify's "SEO Title".
  title: z.string().trim().min(1).max(70),
  shortDescription: z.string().trim().min(1).max(300),
  // HTML; sanitized on the server before it is saved.
  longDescription: z.string().trim().min(1),
  bullets: z.array(z.string().trim().min(1)).min(3).max(6),
  metaDescription: z.string().trim().min(1).max(160),
});

export type DescriptionOutput = z.infer<typeof descriptionOutputSchema>;
