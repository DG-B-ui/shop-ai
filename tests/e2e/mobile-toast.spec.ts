import { expect, test } from "@playwright/test";
import { expectGenerated, importProducts, openProduct, signUp, testProducts, uniqueId } from "./helpers/flows";

// At 375 px the "Descriere generată" toast used to sit over the Aprobă and
// Editează buttons (task 9, part 3). Toasts show at the top on phones.

test("on a phone the generation toast does not cover the review buttons", async ({ page }) => {
  test.setTimeout(90_000);
  const products = testProducts(uniqueId());
  await signUp(page, "mobile-toast");
  await importProducts(page, products);
  // The product list's table (openProduct) is the desktop layout.
  await openProduct(page, products[0].name);
  await page.setViewportSize({ width: 375, height: 812 });

  await page.getByRole("button", { name: "Generează descrierea" }).click();
  await expectGenerated(page, 1);

  const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Descriere generată" });
  await expect(toast).toBeVisible();
  const toastBox = (await toast.boundingBox())!;
  for (const name of ["Aprobă", "Editează"]) {
    // Where the buttons are on screen right after the run (no scrolling).
    const box = (await page.getByRole("button", { name, exact: true }).boundingBox())!;
    const overlaps =
      box.x < toastBox.x + toastBox.width &&
      toastBox.x < box.x + box.width &&
      box.y < toastBox.y + toastBox.height &&
      toastBox.y < box.y + box.height;
    expect(overlaps, `${name} is under the toast`).toBe(false);
  }
  // At the top of the screen.
  expect(toastBox.y).toBeLessThan(812 / 2);
});
