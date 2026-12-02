import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { fakeRequests } from "./helpers/fake-anthropic";
import { signUp } from "./helpers/flows";

// The demo shop's write doors, as far as a request can reach them. Every door
// takes the shop from the session, and the demo shop has no owner (DB check
// shops_demo_unowned), so no request can act on it: anonymous → 401, signed
// in → 404 (the user's own shop has no such product). The read-only mapping
// itself (DemoShopReadOnlyError → 403 / { ok: false, error: "readOnly" }) is
// unreachable over HTTP and covered by the unit tests of the routes and
// actions. Server actions can't be called from here without their action id,
// so they are covered by those unit tests only.

const fixtures = JSON.parse(readFileSync(join(process.cwd(), "scripts/data/demo-shop/products.json"), "utf8")) as {
  products: { name: string; demoState: string }[];
};
const PRODUCT = fixtures.products.find((product) => product.demoState === "approvedNewDraft")!;

async function demoProduct(page: Page): Promise<{ id: string; versions: number }> {
  await page.goto("/ro/demo/products");
  await page.getByRole("table").getByRole("link", { name: PRODUCT.name }).click();
  await expect(page.getByRole("heading", { level: 1, name: PRODUCT.name })).toBeVisible();
  const id = page.url().match(/\/demo\/products\/([0-9a-f-]{36})/)![1];
  const versions = await page.getByRole("region", { name: "Versiuni" }).getByRole("link").count();
  return { id, versions };
}

function writeDoors(productId: string) {
  return [
    `/api/products/${productId}/descriptions`,
    `/api/products/${productId}/descriptions/stream`,
  ];
}

test("anonymous: the generate doors refuse a demo product (401)", async ({ page }) => {
  const { id } = await demoProduct(page);

  for (const door of writeDoors(id)) {
    const response = await page.request.post(door, { data: {} });
    expect(response.status(), door).toBe(401);
  }
});

test("signed in: the demo product is not the user's (404 at every door), and the demo is unchanged", async ({ page }) => {
  const before = await demoProduct(page);
  await signUp(page, "demo-doors");

  for (const door of writeDoors(before.id)) {
    const response = await page.request.post(door, { data: {} });
    expect(response.status(), door).toBe(404);
  }
  // The page streams, so the status is already 200 when notFound() runs; the
  // not-found UI replaces the product.
  await page.goto(`/ro/dashboard/products/${before.id}`);
  await expect(page.getByRole("heading", { name: "This page could not be found." })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: PRODUCT.name })).toHaveCount(0);

  const after = await demoProduct(page);
  expect(after.versions).toBe(before.versions);
  await expect(page.getByRole("main").getByText("Ciornă nouă", { exact: true }).first()).toBeVisible();
  expect(await fakeRequests(PRODUCT.name)).toEqual([]);
});
