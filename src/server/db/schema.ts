import { sql } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Data model from docs/PRD.md §6. Changes go through `npm run db:generate`
// (committed SQL migrations in drizzle/), never `drizzle-kit push`.

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const shops = pgTable("shops", {
  id: uuid("id").primaryKey().defaultRandom(),
  // TODO(Step 5): reference the Better Auth users table once it exists.
  ownerId: text("owner_id").unique(),
  name: text("name").notNull(),
  ...timestamps,
});

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    handle: text("handle").notNull(),
    name: text("name").notNull(),
    currentDescription: text("current_description"),
    brand: text("brand"),
    category: text("category"),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    sku: text("sku"),
    price: numeric("price", { precision: 10, scale: 2 }),
    imageUrl: text("image_url"),
    // Importer that created the row, e.g. "shopify-csv".
    source: text("source").notNull(),
    // Original input row(s), kept for columns the importer does not map.
    raw: jsonb("raw").notNull(),
    ...timestamps,
  },
  (table) => [
    unique("products_shop_id_handle_unique").on(table.shopId, table.handle),
  ],
);

export const generationStatus = pgEnum("generation_status", [
  "draft",
  "approved",
]);

export const generations = pgTable(
  "generations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    status: generationStatus("status").notNull().default("draft"),
    descriptionHtml: text("description_html").notNull(),
    seoTitle: text("seo_title").notNull(),
    seoDescription: text("seo_description").notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull(),
    outputTokens: integer("output_tokens").notNull(),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index("generations_product_id_idx").on(table.productId),
    // At most one approved generation per product; drafts are unlimited.
    uniqueIndex("generations_one_approved_per_product")
      .on(table.productId)
      .where(sql`${table.status} = 'approved'`),
  ],
);

export type ShopRow = typeof shops.$inferSelect;
export type ProductRow = typeof products.$inferSelect;
export type NewProductRow = typeof products.$inferInsert;
export type GenerationRow = typeof generations.$inferSelect;
