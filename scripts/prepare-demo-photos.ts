import { mkdirSync, readdirSync } from "node:fs";
import { extname, join, parse } from "node:path";
import sharp from "sharp";

// Resizes the demo shop's product photos (task 7.5) into
// public/demo/products/<handle>.jpg: at most 1200 px on the long side, JPEG,
// no metadata (sharp drops EXIF/XMP unless asked to keep it). The source
// folder holds one downloaded photo per product, named <handle>.<ext>; keep
// it outside the repository (downloads are untrusted). Sources, authors and
// licenses are recorded in scripts/data/demo-shop/products.json.
//
// Usage: npm run demo:photos -- <folder with <handle>.jpg|png files>

const MAX_SIDE = 1200;
const OUT_DIR = join(process.cwd(), "public", "demo", "products");
const INPUT_TYPES = new Set([".jpg", ".jpeg", ".png"]);

async function main(): Promise<number> {
  const sourceDir = process.argv[2];
  if (!sourceDir) {
    console.error("Usage: npm run demo:photos -- <source folder>");
    return 1;
  }
  mkdirSync(OUT_DIR, { recursive: true });

  const files = readdirSync(sourceDir).filter((file) => INPUT_TYPES.has(extname(file).toLowerCase()));
  for (const file of files.sort()) {
    const handle = parse(file).name;
    const out = join(OUT_DIR, `${handle}.jpg`);
    const info = await sharp(join(sourceDir, file))
      .rotate() // apply the EXIF orientation before it is dropped
      .resize(MAX_SIDE, MAX_SIDE, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" }) // PNG transparency → white
      .jpeg({ quality: 82, mozjpeg: true })
      .toFile(out);
    console.log(`${handle}.jpg ${info.width}×${info.height} ${Math.round(info.size / 1024)} KB`);
  }
  console.log(`${files.length} photo(s) written to public/demo/products/`);
  return 0;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  },
);
