// Length limits of a generated description. descriptionOutputSchema validates
// against them, and the description panel shows a count against them.

export const DESCRIPTION_LIMITS = {
  title: 70,
  shortDescription: 300,
  metaDescription: 160,
  bullets: { min: 3, max: 6 },
} as const;

export const LIMITED_FIELDS = ["title", "shortDescription", "metaDescription"] as const;
export type LimitedField = (typeof LIMITED_FIELDS)[number];

export interface FieldCount {
  count: number;
  limit: number;
  over: boolean;
}

// Counts the way Zod's .trim().max() validates (string length after
// trimming), so the counter and the validator never disagree.
export function fieldCount(field: LimitedField, text: string): FieldCount {
  const count = text.trim().length;
  const limit = DESCRIPTION_LIMITS[field];
  return { count, limit, over: count > limit };
}

export interface BulletsCount {
  count: number;
  min: number;
  max: number;
  outOfRange: boolean;
}

export function bulletsCount(count: number): BulletsCount {
  const { min, max } = DESCRIPTION_LIMITS.bullets;
  return { count, min, max, outOfRange: count < min || count > max };
}
