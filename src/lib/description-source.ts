// Where a description version's content came from (the description_source
// enum in schema.ts): a Claude generation, an owner's edit of an earlier
// version, or the dev-only sample seed (npm run db:seed:descriptions).
export const DESCRIPTION_SOURCES = ["generated", "edited", "sample"] as const;
export type DescriptionSource = (typeof DESCRIPTION_SOURCES)[number];
