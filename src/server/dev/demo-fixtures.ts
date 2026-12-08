import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { parseDemoFixtures, type DemoFixtures } from "./demo-fixtures-schema";

// The public demo shop's fixture files (task 7.5): where they are and a loader
// that reads and checks them. The schema and parser are in
// demo-fixtures-schema.ts (no filesystem access), re-exported here.
export * from "./demo-fixtures-schema";

export const DEMO_FIXTURES_DIR = join(process.cwd(), "scripts", "data", "demo-shop");
export const DEMO_IMAGES_DIR = join(process.cwd(), "public", "demo", "products");

// Reads and checks the committed fixtures; throws with every problem found.
export function loadDemoFixtures(dir: string = DEMO_FIXTURES_DIR): DemoFixtures {
  const read = (file: string): unknown => JSON.parse(readFileSync(join(dir, file), "utf8"));
  const result = parseDemoFixtures(read("products.json"), read("descriptions.json"));
  if (!result.success) throw new Error(`Invalid demo fixtures in ${dir}:\n${z.prettifyError(result.error)}`);
  return result.data;
}
