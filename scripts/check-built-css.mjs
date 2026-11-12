// Fails the build when the built CSS doesn't contain the design tokens.
//
// Runs after `next build` (see "build" in package.json), so a deployment
// whose stylesheet was compiled from a stale or missing globals.css fails
// instead of going live unstyled. That happened once on Vercel: the CSS had
// the new utilities but the old globals.css (no --primary, no dark theme).
//
// Checks, against all CSS files in .next/static (or the files given as
// arguments):
// - every custom property declared in globals.css (:root and dark block),
// - the dark theme block,
// - a few utilities that only exist if the @theme tokens were applied.

import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const source = readFileSync(path.join(root, "src/app/globals.css"), "utf8").replace(
  /\/\*[\s\S]*?\*\//g,
  "",
);

function blockTokens(selector) {
  const start = source.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`check-built-css: no ${selector} block in globals.css`);
  const body = source.slice(start, source.indexOf("\n}", start));
  return [...body.matchAll(/(--[\w-]+):/g)].map(([, name]) => name);
}

function cssFiles(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return cssFiles(full);
    return full.endsWith(".css") ? [full] : [];
  });
}

const files = process.argv.length > 2 ? process.argv.slice(2) : cssFiles(path.join(root, ".next/static"));
if (files.length === 0) {
  console.error("check-built-css: no CSS files found in .next/static. Run next build first.");
  process.exit(1);
}
const css = files.map((file) => readFileSync(file, "utf8")).join("\n");

const tokens = [...new Set([...blockTokens(":root"), ...blockTokens('[data-theme="dark"]')])];
const missing = [
  ...tokens.filter((name) => !css.includes(`${name}:`)),
  // The minifier drops the quotes: [data-theme=dark].
  ...(/\[data-theme=["']?dark["']?\]/.test(css) ? [] : ['[data-theme="dark"] block']),
  ...[".bg-primary{", ".text-primary-foreground{", ".bg-card{", ".text-muted-foreground{"].filter(
    (utility) => !css.includes(utility),
  ),
];

if (missing.length > 0) {
  console.error(
    `check-built-css: the built CSS is missing ${missing.length} design-token item(s):\n  ${missing.join("\n  ")}\n` +
      `Checked: ${files.map((file) => path.relative(root, file)).join(", ")}\n` +
      "The stylesheet was probably compiled from a stale globals.css (build cache?).",
  );
  process.exit(1);
}

console.log(`check-built-css: ${tokens.length} tokens, dark theme and token utilities present.`);
