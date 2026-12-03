import { expect, test, type Page } from "@playwright/test";
import { generate, importProducts, openProduct, signUp, testProducts, uniqueId, versionLink } from "./helpers/flows";

// The review flow (task 6) on a product with two generated versions (fake
// Anthropic API): an older version read-only, editing from it, and the
// unsaved-changes dialog when leaving the editor through an in-app link or
// by signing out.

let productName: string;

test.beforeEach(async ({ page }) => {
  const products = testProducts(uniqueId());
  productName = products[1].name;
  await signUp(page, "review");
  await importProducts(page, products);
  await openProduct(page, productName);
  await generate(page, 1);
  await generate(page, 2);
});

async function startEditing(page: Page, editName = "Editează") {
  await page.getByRole("button", { name: editName, exact: true }).click();
  await page.getByLabel("Descriere scurtă").fill("O descriere scurtă schimbată, încă nesalvată.");
}

test("an older version is read-only, with a way back to the latest", async ({ page }) => {
  await versionLink(page, 1).click();

  await expect(page).toHaveURL(/[?&]v=1(&|$)/);
  await expect(page.getByText("Vezi versiunea 1, doar pentru citire.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Generează/ })).toHaveCount(0);
  // Approve stays (any version can be approved, task 6); editing starts from this version.
  await expect(page.getByRole("button", { name: "Editează pornind de la această versiune" })).toBeVisible();
  await expect(versionLink(page, 1)).toHaveAttribute("aria-current", "page");

  await page.getByRole("link", { name: "Înapoi la ultima versiune" }).click();

  await expect(page).not.toHaveURL(/[?&]v=/);
  await expect(versionLink(page, 2)).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "Generează din nou" })).toBeVisible();
});

test("editing from an older version saves a new latest version", async ({ page }) => {
  await versionLink(page, 1).click();
  await expect(page.getByText("Vezi versiunea 1, doar pentru citire.")).toBeVisible();

  await startEditing(page, "Editează pornind de la această versiune");
  await expect(page.getByRole("heading", { level: 2, name: "Editezi versiunea 1" })).toBeVisible();
  await page.getByRole("button", { name: "Salvează ca versiune nouă" }).click();

  await expect(page.getByText("Versiunea 3 a fost salvată")).toBeVisible();
  await expect(page).not.toHaveURL(/[?&]v=/);
  await expect(page.getByRole("region", { name: "Versiuni" }).getByRole("link")).toHaveCount(3);
  await expect(versionLink(page, 3)).toHaveAttribute("aria-current", "page");
});

test("an in-app link with unsaved edits asks first; keep editing, then discard", async ({ page }) => {
  await startEditing(page);
  const productsLink = page.getByRole("navigation").getByRole("link", { name: "Produse" }).first();

  await productsLink.click();
  const dialog = page.getByRole("dialog", { name: "Renunți la modificări?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Continuă editarea" }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByLabel("Descriere scurtă")).toHaveValue("O descriere scurtă schimbată, încă nesalvată.");
  await expect(page.getByRole("heading", { level: 1, name: productName })).toBeVisible();

  await productsLink.click();
  await dialog.getByRole("button", { name: "Renunță la modificări" }).click();

  await expect(page).toHaveURL(/\/ro\/dashboard\/products(\?|$)/);
  await expect(page.getByRole("heading", { level: 1, name: "Produse" })).toBeVisible();
});

test("at 375 px, keep editing from the mobile menu closes the menu and returns focus to the editor", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await startEditing(page);
  const url = page.url();

  await page.getByRole("button", { name: "Deschide meniul" }).click();
  const menu = page.getByRole("dialog", { name: "Meniu" });
  await menu.getByRole("link", { name: "Produse" }).click();
  const dialog = page.getByRole("dialog", { name: "Renunți la modificări?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Continuă editarea" }).click();

  await expect(dialog).toBeHidden();
  await expect(menu).toHaveCount(0);
  const shortDescription = page.getByLabel("Descriere scurtă");
  await expect(shortDescription).toBeFocused();
  await expect(shortDescription).toHaveValue("O descriere scurtă schimbată, încă nesalvată.");
  expect(page.url()).toBe(url);
});

test("signing out with unsaved edits asks first; discard signs out", async ({ page }) => {
  await startEditing(page);

  await page.getByRole("button", { name: "Contul tău" }).click();
  await page.getByRole("menuitem", { name: "Ieși din cont" }).click();
  const dialog = page.getByRole("dialog", { name: "Renunți la modificări?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Renunță la modificări" }).click();

  await expect(page).toHaveURL("/ro/sign-in");
});

test("without changes, an in-app link leaves the editor without asking", async ({ page }) => {
  await page.getByRole("button", { name: "Editează", exact: true }).click();
  await expect(page.getByText("Nicio modificare încă.")).toBeVisible();

  await page.getByRole("navigation").getByRole("link", { name: "Produse" }).first().click();

  await expect(page).toHaveURL(/\/ro\/dashboard\/products(\?|$)/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
