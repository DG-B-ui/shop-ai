import { expect, test } from "@playwright/test";
import { attemptsForProduct, closeDb } from "./helpers/db";
import { clearFailures, failRequests, fakeRequests } from "./helpers/fake-anthropic";
import { expectGenerated, importProducts, openProduct, signUp, testProducts, uniqueId } from "./helpers/flows";

// A failed generation (the fake Anthropic API answers 529 overloaded): the
// error alert, nothing saved, the attempt recorded as failed; then a retry
// once the API is back succeeds.

test.afterAll(async () => {
  await closeDb();
});

test("overloaded API: error alert with retry, nothing saved, attempt failed; the retry succeeds", async ({ page }) => {
  const id = uniqueId();
  const products = testProducts(id);
  const product = products[2];
  await signUp(page, "gen-error");
  await importProducts(page, products);
  await openProduct(page, product.name);

  await failRequests(product.name, 529, {
    type: "error",
    error: { type: "overloaded_error", message: "Overloaded" },
  });
  try {
    await page.getByRole("button", { name: "Generează descrierea" }).click();

    const alert = page.getByRole("alert").filter({ hasText: "Serviciul AI este supraîncărcat" });
    await expect(alert).toContainText("Serviciul AI este supraîncărcat. Încearcă din nou peste câteva momente.");
    await expect(alert.getByRole("button", { name: "Încearcă din nou" })).toBeVisible();

    // Nothing saved: still the empty state, no version.
    await expect(page.getByRole("heading", { level: 3, name: "Nicio descriere încă" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Versiuni" }).getByRole("link")).toHaveCount(0);
    expect(await attemptsForProduct(product.name)).toEqual([
      { status: "failed", error_code: "overloaded", description_id: null },
    ]);
    // The SDK's own retries of the 529 all reached the fake.
    expect((await fakeRequests(product.name)).every((request) => request.status === 529)).toBe(true);
  } finally {
    await clearFailures(product.name);
  }

  await page.getByRole("alert").getByRole("button", { name: "Încearcă din nou" }).click();

  await expectGenerated(page, 1);
  const attempts = await attemptsForProduct(product.name);
  expect(attempts.map((attempt) => attempt.status)).toEqual(["failed", "succeeded"]);
});
