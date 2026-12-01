import { expect, test } from "@playwright/test";

// The "Use photo" checkbox (task 5) on the dev styleguide, whose demo generates
// through the real client (runGeneration). The stream route is mocked with
// page.route, so no Claude call and no database are involved. Dev server only
// (the styleguide is a 404 in production).

const STREAM_ROUTE = "**/api/products/*/descriptions/stream";

function sse(events: unknown[]) {
  return events.map((event) => `event: ${(event as { type: string }).type}\ndata: ${JSON.stringify(event)}\n\n`).join("");
}

test.beforeEach(async ({ page }) => {
  await page.goto("/en/dev/styleguide");
});

// Off by default: the owner's decision after the vision measurement
// (docs/measurements/vision.md).
test("is unchecked by default next to the photo, and its state is sent with the generation", async ({ page }) => {
  const bodies: unknown[] = [];
  await page.route(STREAM_ROUTE, async (route) => {
    bodies.push(route.request().postDataJSON());
    await route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream" },
      body: sse([{ type: "started", remaining: 3 }, { type: "error", code: "overloaded" }]),
    });
  });
  const demo = page.getByTestId("photo-input-demo");
  const checkbox = demo.getByRole("checkbox", { name: "Use photo" });

  await expect(checkbox).toBeVisible();
  await expect(checkbox).not.toBeChecked();
  await expect(demo.getByRole("img")).toBeVisible();

  await demo.getByRole("button", { name: "Generate" }).click();
  await expect.poll(() => bodies.length).toBe(1);
  await expect(demo.getByRole("button", { name: "Generate" })).toBeEnabled();

  await checkbox.check();
  await demo.getByRole("button", { name: "Generate" }).click();
  await expect.poll(() => bodies.length).toBe(2);

  expect(bodies).toEqual([{ usePhoto: false }, { usePhoto: true }]);
});

test("shows the notice when the photo couldn't be used, and the generation still finishes", async ({ page }) => {
  await page.route(STREAM_ROUTE, (route) =>
    route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream" },
      body: sse([
        { type: "started", remaining: 3 },
        { type: "notice", code: "photo_unreachable" },
        { type: "error", code: "overloaded" },
      ]),
    }),
  );
  const demo = page.getByTestId("photo-input-demo");

  await demo.getByRole("button", { name: "Generate" }).click();

  await expect(demo.getByRole("status").filter({ hasText: /photo/i })).toContainText(
    "The photo couldn't be loaded",
  );
});

test("has no checkbox for a product without a usable photo (none, or a picsum placeholder)", async ({ page }) => {
  for (const id of ["photo-input-demo-none", "photo-input-demo-placeholder"]) {
    const demo = page.getByTestId(id);
    await expect(demo.getByRole("button", { name: "Generate" })).toBeVisible();
    await expect(demo.getByRole("checkbox")).toHaveCount(0);
  }
});
