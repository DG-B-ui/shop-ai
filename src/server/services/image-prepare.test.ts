import { crc32 } from "node:zlib";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  estimateImageTokens,
  ImagePrepareError,
  MAX_INPUT_PIXELS,
  prepareImage,
  type PreparedImage,
} from "./image-prepare";

// Inputs are generated with sharp itself, so no binary fixtures are needed.

function solid(width: number, height: number, background = { r: 40, g: 90, b: 160 }) {
  return sharp({ create: { width, height, channels: 3, background } });
}

async function pixel(image: PreparedImage, x: number, y: number) {
  const { data, info } = await sharp(image.data).raw().toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * info.channels;
  return [data[i], data[i + 1], data[i + 2]];
}

async function prepareError(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ImagePrepareError);
    return (error as ImagePrepareError).code;
  }
  throw new Error("expected prepareImage to fail");
}

// A valid 1×1 PNG whose header claims width × height (a "pixel bomb"): the
// IHDR chunk is rewritten and its CRC recomputed.
async function pngClaiming(width: number, height: number) {
  const png = Buffer.from(await solid(1, 1).png().toBuffer());
  // Signature (8) + length (4) + "IHDR" (4), then width and height.
  png.writeUInt32BE(width, 16);
  png.writeUInt32BE(height, 20);
  png.writeUInt32BE(crc32(png.subarray(12, 29)), 29);
  return png;
}

describe("estimateImageTokens", () => {
  it("counts 28×28 patches, rounding each side up (Vision › Resolution and token cost)", () => {
    expect(estimateImageTokens(200, 200)).toBe(64);
    expect(estimateImageTokens(1000, 1000)).toBe(1296);
    expect(estimateImageTokens(1092, 1092)).toBe(1521);
    expect(estimateImageTokens(1024, 768)).toBe(37 * 28);
    expect(estimateImageTokens(28, 28)).toBe(1);
    expect(estimateImageTokens(29, 1)).toBe(2);
  });
});

describe("prepareImage", () => {
  it("scales a landscape image down to the long edge, as JPEG, with the token estimate", async () => {
    const input = await solid(2000, 1500).png().toBuffer();

    const image = await prepareImage(input, { maxEdge: 1024 });

    expect(image).toMatchObject({ mediaType: "image/jpeg", width: 1024, height: 768, tokens: 37 * 28 });
    expect(image.bytes).toBe(image.data.length);
    expect([...image.data.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    const meta = await sharp(image.data).metadata();
    expect(meta).toMatchObject({ format: "jpeg", width: 1024, height: 768 });
  });

  it("scales a portrait image by its height", async () => {
    const input = await solid(1500, 2000).jpeg().toBuffer();
    await expect(prepareImage(input, { maxEdge: 768 })).resolves.toMatchObject({ width: 576, height: 768 });
  });

  it("never enlarges a small image", async () => {
    const input = await solid(300, 200).png().toBuffer();
    await expect(prepareImage(input, { maxEdge: 1024 })).resolves.toMatchObject({
      width: 300,
      height: 200,
      tokens: estimateImageTokens(300, 200),
    });
  });

  it("applies the EXIF orientation before measuring", async () => {
    const input = await solid(400, 200).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    await expect(prepareImage(input, { maxEdge: 1024 })).resolves.toMatchObject({ width: 200, height: 400 });
  });

  it("flattens transparency onto white", async () => {
    const input = await sharp({
      create: { width: 100, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer();

    const image = await prepareImage(input, { maxEdge: 1024 });

    const [r, g, b] = await pixel(image, 50, 50);
    expect(Math.min(r, g, b)).toBeGreaterThan(245);
  });

  it.each([
    ["GIF", () => solid(120, 80).gif().toBuffer()],
    ["WebP", () => solid(120, 80).webp().toBuffer()],
  ])("accepts %s and returns JPEG", async (_label, make) => {
    await expect(prepareImage(await make(), { maxEdge: 1024 })).resolves.toMatchObject({
      mediaType: "image/jpeg",
      width: 120,
      height: 80,
    });
  });

  it("uses only the first frame of an animated GIF", async () => {
    const red = await solid(60, 40, { r: 220, g: 20, b: 20 }).png().toBuffer();
    const green = await solid(60, 40, { r: 20, g: 200, b: 20 }).png().toBuffer();
    const animated = await sharp([red, green], { join: { animated: true } }).gif().toBuffer();
    expect((await sharp(animated).metadata()).pages).toBe(2);

    const image = await prepareImage(animated, { maxEdge: 1024 });

    expect(image).toMatchObject({ width: 60, height: 40 });
    const [r, g] = await pixel(image, 30, 20);
    expect(r).toBeGreaterThan(g);
  });

  it.each([
    ["random bytes", Buffer.from("definitely not an image")],
    ["a truncated JPEG", Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])],
    ["an empty buffer", Buffer.alloc(0)],
  ])("fails with decode_failed on %s", async (_label, input) => {
    expect(await prepareError(prepareImage(input, { maxEdge: 1024 }))).toBe("decode_failed");
  });

  it("rejects a pixel bomb before decoding it", async () => {
    expect(MAX_INPUT_PIXELS).toBe(50_000_000);
    const bomb = await pngClaiming(20_000, 20_000);
    expect(await prepareError(prepareImage(bomb, { maxEdge: 1024 }))).toBe("too_many_pixels");
  });

  it("accepts an image right under the pixel limit setting", async () => {
    const input = await solid(100, 100).png().toBuffer();
    await expect(prepareImage(input, { maxEdge: 1024, maxInputPixels: 10_000 })).resolves.toMatchObject({
      width: 100,
    });
    expect(await prepareError(prepareImage(input, { maxEdge: 1024, maxInputPixels: 9_999 }))).toBe(
      "too_many_pixels",
    );
  });
});
