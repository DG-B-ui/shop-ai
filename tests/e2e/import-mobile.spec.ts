import { expect, test } from "@playwright/test";
import { signUp, testProducts, uniqueId, uploadCsv } from "./helpers/flows";

// The import preview at 375 px (task 9, part 3): stacked cards instead of the
// table, with the line, status, name, SKU, handle, price and the error strip.

test.use({ viewport: { width: 375, height: 812 } });

test("the import preview is a list of cards on a phone", async ({ page }) => {
  const id = uniqueId();
  const [good, second, bad] = testProducts(id);
  await signUp(page, "import-mobile");
  await uploadCsv(page, [good, second, { ...bad, price: "abc" }]);

  const cards = page.getByRole("list", { name: "Previzualizarea importului" });
  await expect(cards).toBeVisible();
  // The cards only (a card's issues are a nested list).
  await expect(cards.locator(":scope > li")).toHaveCount(3);
  // The table is the desktop layout; hidden at this width.
  await expect(page.getByRole("table")).toBeHidden();

  const first = cards.getByRole("listitem").filter({ hasText: good.name });
  await expect(first).toContainText("Rândul 2");
  await expect(first).toContainText("Nou");
  await expect(first).toContainText(good.sku);
  await expect(first).toContainText(good.handle);
  await expect(first).toContainText("59,90");

  const failing = cards.getByRole("listitem").filter({ hasText: bad.name });
  await expect(failing).toContainText("Rândul 4");
  await expect(failing).toContainText("Eroare");
  await expect(failing).toContainText("Preț invalid „abc”");

  // Cards are not links: nothing to tab to inside the list.
  await expect(cards.getByRole("link")).toHaveCount(0);
});
