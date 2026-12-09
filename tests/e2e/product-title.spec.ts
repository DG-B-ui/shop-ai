import { expect, test } from "@playwright/test";
import { importProducts, openProduct, signUp, testProducts, uniqueId } from "./helpers/flows";

// The browser tab of a product page names the product (task 9, part 3).

test("a dashboard product page's title is the product name", async ({ page }) => {
  const products = testProducts(uniqueId());
  await signUp(page, "title");
  await importProducts(page, products);
  await openProduct(page, products[0].name);

  await expect(page).toHaveTitle(`${products[0].name} · shop-ai`);
});

test("a demo product page's title is the product name", async ({ page }) => {
  const name = "Ceainic din porțelan alb, 600 ml";
  await page.goto("/ro/demo/products");
  await page.getByRole("table").getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  await expect(page).toHaveTitle(`${name} · Magazin demo`);
});

test("a product id that does not exist keeps the generic title", async ({ page }) => {
  await page.goto("/ro/demo/products/00000000-0000-4000-8000-000000000000");

  await expect(page).toHaveTitle("Produse · Magazin demo");
});
