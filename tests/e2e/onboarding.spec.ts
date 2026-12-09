import { expect, test, type Page } from "@playwright/test";
import { importProducts, signUp, testProducts, uniqueId } from "./helpers/flows";

// Onboarding (task 9, part 3): a new account's empty shop shows the three
// steps on the dashboard and the product list; once products exist, the
// dashboard shows the next useful action with real counts.

const SAMPLE_PATH = "/samples/produse-exemplu.csv";

async function expectOnboardingSteps(page: Page) {
  const steps = page.getByRole("region", { name: "Primii pași" });
  await expect(steps).toBeVisible();
  await expect(steps.getByRole("listitem")).toHaveCount(3);
  await expect(steps.getByRole("link", { name: "Importă un CSV" })).toHaveAttribute("href", "/ro/dashboard/import");
  const sample = steps.getByRole("link", { name: "Descarcă fișierul de exemplu" });
  await expect(sample).toHaveAttribute("href", SAMPLE_PATH);
  await expect(sample).toHaveAttribute("download", /.*/);
}

test("a new account sees the three onboarding steps, then the next action once products exist", async ({ page }) => {
  test.setTimeout(90_000);
  await signUp(page, "onboarding");

  await test.step("dashboard: the three steps, no next action yet", async () => {
    await expectOnboardingSteps(page);
    await expect(page.getByRole("region", { name: "Următorul pas" })).toHaveCount(0);
  });

  await test.step("product list: the same three steps", async () => {
    await page.goto("/ro/dashboard/products");
    await expect(page.getByRole("heading", { level: 1, name: "Produse" })).toBeVisible();
    await expectOnboardingSteps(page);
  });

  await test.step("the import link opens the import page", async () => {
    await page.getByRole("link", { name: "Importă un CSV" }).click();
    await expect(page).toHaveURL("/ro/dashboard/import");
  });

  await test.step("after an import, the dashboard counts the products without a description", async () => {
    await importProducts(page, testProducts(uniqueId()));
    await page.goto("/ro/dashboard");

    const next = page.getByRole("region", { name: "Următorul pas" });
    await expect(next.getByText("3 produse fără descriere", { exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "Primii pași" })).toHaveCount(0);

    await next.getByRole("link", { name: "Vezi produsele fără descriere" }).click();
    await expect(page).toHaveURL("/ro/dashboard/products?status=none");
    await expect(page.getByRole("table").getByRole("row")).toHaveCount(4);
  });
});

test("the onboarding steps are translated in the English UI", async ({ page }) => {
  await signUp(page, "onboarding-en");
  await page.goto("/en/dashboard");

  const steps = page.getByRole("region", { name: "Getting started" });
  await expect(steps.getByRole("listitem")).toHaveCount(3);
  await expect(steps.getByRole("link", { name: "Download the sample file" })).toHaveAttribute("href", SAMPLE_PATH);
});
