import { expect, test, type Page } from "@playwright/test";
import { shopifyCsv, signUp, testProducts, uniqueId } from "./helpers/flows";

// The CSV drop zone on the import page (task 9, part 3): pick or drop a file,
// keyboard reachable, clear errors for a file that is not a CSV or is too
// big, and a near-miss drop outside the zone does not leave the page.

const ZONE_TEXT = "Trage fișierul CSV aici";

function csvFile() {
  return { name: "produse.csv", mimeType: "text/csv", buffer: Buffer.from(shopifyCsv(testProducts(uniqueId())), "utf8") };
}

const previewHeading = (page: Page) => page.getByRole("heading", { name: "Previzualizare" });

// Builds a DataTransfer holding one file in the page and dispatches the
// drag events on `selector` (as a real drop does). Returns whether the drop
// event's default action was prevented.
async function dropFile(page: Page, selector: string, file: { name: string; type: string; text: string }) {
  return page.evaluate(
    ({ selector, file }) => {
      const target = document.querySelector(selector);
      if (!target) throw new Error(`no ${selector}`);
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([file.text], file.name, { type: file.type }));
      const fire = (type: string) => {
        const event = new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true });
        target.dispatchEvent(event);
        return event.defaultPrevented;
      };
      fire("dragenter");
      const dragOverPrevented = fire("dragover");
      const dropPrevented = fire("drop");
      return { dragOverPrevented, dropPrevented };
    },
    { selector, file },
  );
}

test.describe("CSV drop zone", () => {
  test.beforeEach(async ({ page }) => {
    await signUp(page, "drop-zone");
    await page.goto("/ro/dashboard/import");
    await expect(page.getByText(ZONE_TEXT)).toBeVisible();
  });

  test("choosing a file through the zone shows the preview", async ({ page }) => {
    // A file set before hydration is lost (see uploadCsvFile); set it again.
    await expect(async () => {
      await page.getByText(ZONE_TEXT).setInputFiles(csvFile());
      await expect(previewHeading(page)).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 30_000 });
    await expect(page.getByText("Noi: 3 · Actualizări: 0 · Erori: 0", { exact: true })).toBeAttached();
    // The zone names the chosen file.
    await expect(page.getByText("produse.csv")).toBeVisible();
  });

  test("dropping a file on the zone shows the preview", async ({ page }) => {
    const text = shopifyCsv(testProducts(uniqueId()));
    await expect(async () => {
      const { dropPrevented } = await dropFile(page, '[data-slot="csv-drop-zone"]', {
        name: "produse.csv",
        type: "text/csv",
        text,
      });
      expect(dropPrevented).toBe(true);
      await expect(previewHeading(page)).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 30_000 });
    await expect(page.getByText("Noi: 3 · Actualizări: 0 · Erori: 0", { exact: true })).toBeAttached();
  });

  test("a file that is not a CSV is refused with a clear message", async ({ page }) => {
    await expect(async () => {
      await page.getByText(ZONE_TEXT).setInputFiles({
        name: "notite.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("doar text", "utf8"),
      });
      await expect(page.getByRole("main").getByRole("alert")).toContainText("nu este un fișier CSV", { timeout: 3_000 });
    }).toPass({ timeout: 30_000 });
    await expect(previewHeading(page)).toHaveCount(0);
  });

  test("a file over 2 MB is refused with a clear message", async ({ page }) => {
    await expect(async () => {
      await page.getByText(ZONE_TEXT).setInputFiles({
        name: "mare.csv",
        mimeType: "text/csv",
        buffer: Buffer.alloc(2 * 1024 * 1024 + 1, "a"),
      });
      await expect(page.getByRole("main").getByRole("alert")).toContainText("Fișierul depășește 2 MB.", { timeout: 3_000 });
    }).toPass({ timeout: 30_000 });
    await expect(previewHeading(page)).toHaveCount(0);
  });

  test("the zone is reachable with the keyboard and shows focus", async ({ page }) => {
    const input = page.getByLabel("Fișier CSV");
    // Tab until the file input has focus (the sidebar and header come first).
    let reached = false;
    for (let i = 0; i < 40 && !reached; i++) {
      await page.keyboard.press("Tab");
      reached = await input.evaluate((element) => element === document.activeElement);
    }
    expect(reached, "Tab reaches the file input").toBe(true);
    const zone = page.locator('[data-slot="csv-drop-zone"]');
    const outline = await zone.evaluate((element) => getComputedStyle(element).boxShadow);
    expect(outline).not.toBe("none");
  });

  test("a file dropped outside the zone does not leave the import page", async ({ page }) => {
    // Wait until the page is hydrated, so the window listener is in place.
    await expect(async () => {
      const { dragOverPrevented, dropPrevented } = await dropFile(page, "main h1", {
        name: "produse.csv",
        type: "text/csv",
        text: shopifyCsv(testProducts(uniqueId())),
      });
      expect(dragOverPrevented).toBe(true);
      expect(dropPrevented).toBe(true);
    }).toPass({ timeout: 30_000 });

    await expect(page).toHaveURL("/ro/dashboard/import");
    await expect(previewHeading(page)).toHaveCount(0);
  });
});
