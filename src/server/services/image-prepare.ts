import sharp from "sharp";

// Turns a fetched product image into what we send to Claude (task 5): EXIF
// orientation applied, scaled to fit `maxEdge` (never enlarged), transparency
// flattened onto white, first frame only, re-encoded as JPEG. The size is ours
// to choose, so the cost is known before the call: Claude counts one visual
// token per 28×28 px patch and only downscales above its own limits
// (Vision › Resolution and token cost,
// https://platform.claude.com/docs/en/build-with-claude/vision).

// Rejects decompression bombs before decoding. Shopify's own limit is 25 MP.
export const MAX_INPUT_PIXELS = 50_000_000;
const JPEG_QUALITY = 85;

export type ImagePrepareErrorCode = "decode_failed" | "too_many_pixels";

export class ImagePrepareError extends Error {
  name = "ImagePrepareError";

  constructor(
    readonly code: ImagePrepareErrorCode,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
  }
}

export interface PreparedImage {
  data: Buffer;
  mediaType: "image/jpeg";
  width: number;
  height: number;
  /** Size of `data` in bytes. */
  bytes: number;
  /** Visual tokens by the documented formula. */
  tokens: number;
}

export interface PrepareImageOptions {
  /** Longest side of the result, in pixels. */
  maxEdge: number;
  maxInputPixels?: number;
}

// ⌈width / 28⌉ × ⌈height / 28⌉, exact for images within the model's limits.
export function estimateImageTokens(width: number, height: number): number {
  return Math.ceil(width / 28) * Math.ceil(height / 28);
}

export async function prepareImage(
  input: Buffer,
  { maxEdge, maxInputPixels = MAX_INPUT_PIXELS }: PrepareImageOptions,
): Promise<PreparedImage> {
  try {
    const { data, info } = await sharp(input, { limitInputPixels: maxInputPixels, failOn: "error", pages: 1 })
      .rotate()
      .resize({ width: maxEdge, height: maxEdge, fit: "inside", withoutEnlargement: true })
      .flatten({ background: { r: 255, g: 255, b: 255 } })
      .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    return {
      data,
      mediaType: "image/jpeg",
      width: info.width,
      height: info.height,
      bytes: data.length,
      tokens: estimateImageTokens(info.width, info.height),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/pixel limit/i.test(message)) {
      throw new ImagePrepareError("too_many_pixels", `The image has more than ${maxInputPixels} pixels`, {
        cause: error,
      });
    }
    throw new ImagePrepareError("decode_failed", `The image could not be decoded: ${message}`, { cause: error });
  }
}
