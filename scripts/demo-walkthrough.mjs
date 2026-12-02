// Times the demo shop's visitor path (task 7.5) in a headless Chromium:
// home → demo → a product → an older version → export → CSV download.
// Prints a timestamp per step and fails over the 60 s budget. Each step
// waits --read-ms after its page is ready, as a stand-in for a visitor
// reading it (default 3000; 0 measures the app alone).
//
// Usage (dev or production server running):
//   node scripts/demo-walkthrough.mjs [--read-ms=3000]
//   BASE_URL=https://your-app.vercel.app node scripts/demo-walkthrough.mjs

import { chromium } from "@playwright/test";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const BUDGET_MS = 60_000;
const readArg = process.argv.find((arg) => arg.startsWith("--read-ms="));
const READ_MS = readArg ? Number(readArg.slice("--read-ms=".length)) : 3000;

const browser = await chromium.launch();
const page = await browser.newPage({ baseURL: BASE_URL, viewport: { width: 1280, height: 900 } });
page.setDefaultTimeout(30_000);

const start = performance.now();
let last = start;
const seconds = (ms) => (ms / 1000).toFixed(1).padStart(5);
async function step(name, action) {
  await action();
  const now = performance.now();
  console.log(`${seconds(now - start)} s  (+${seconds(now - last)} s)  ${name}`);
  await page.waitForTimeout(READ_MS);
  last = performance.now();
}

try {
  await step("home page", async () => {
    await page.goto("/ro");
    await page.getByRole("link", { name: "Vezi magazinul demo" }).waitFor();
  });
  await step("demo product list", async () => {
    await page.getByRole("link", { name: "Vezi magazinul demo" }).click();
    await page.getByRole("table").getByRole("row").nth(1).waitFor();
  });
  await step("a product with an approved version and a new draft", async () => {
    await page.getByRole("table").getByRole("link", { name: /Ceainic/ }).click();
    await page.getByRole("region", { name: "Versiuni" }).waitFor();
  });
  await step("its older, approved version", async () => {
    await page.getByRole("region", { name: "Versiuni" }).getByRole("link", { name: /Versiunea 1/ }).click();
    await page.getByText("doar pentru citire").waitFor();
  });
  await step("export page", async () => {
    await page.getByRole("navigation", { name: "Demo" }).getByRole("link", { name: "Export" }).click();
    await page.getByRole("heading", { level: 1, name: "Export pentru Shopify" }).waitFor();
  });
  await step("CSV downloaded", async () => {
    const downloading = page.waitForEvent("download");
    await page.getByRole("link", { name: "Descarcă CSV" }).click();
    const download = await downloading;
    await download.path();
    console.log(`         file: ${download.suggestedFilename()}`);
  });
} finally {
  await browser.close();
}

const total = last - start;
console.log(`\nTotal ${seconds(total)} s with ${READ_MS} ms of reading per step (budget ${BUDGET_MS / 1000} s).`);
process.exitCode = total <= BUDGET_MS ? 0 : 1;
