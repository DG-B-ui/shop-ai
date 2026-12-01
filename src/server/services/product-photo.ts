import type { PhotoNoticeCode } from "@/lib/generation-events";
import { fetchPublicImage, ImageFetchError, type FetchImageOptions, type FetchedImage } from "./image-fetch";
import { ImagePrepareError, prepareImage, type PrepareImageOptions, type PreparedImage } from "./image-prepare";

// The product photo for a generation (task 5): fetched with the SSRF guard,
// resized, base64-encoded. A photo that can't be used is a normal outcome
// (the generation continues text-only), so failures are returned, not thrown;
// only a cancel (and bugs) propagate.

// Longest side sent to Claude, picked by measurement on the vision fixtures
// (docs/measurements/vision.md): 512 px found the same visible details as 768
// and 1024 with no more inventions, at the lowest cost (≈ 250–270 visual
// tokens for a 4:3 or 3:4 photo, 361 for a square one).
export const PHOTO_MAX_EDGE = 512;

export interface ProductPhoto {
  /** The product's image URL (before redirects). */
  url: string;
  mediaType: "image/jpeg";
  base64: string;
  width: number;
  height: number;
  bytes: number;
  /** Estimated visual tokens (⌈w/28⌉·⌈h/28⌉). */
  tokens: number;
}

export type PhotoFailureReason =
  | Exclude<ImageFetchError["code"], "cancelled">
  | ImagePrepareError["code"];

export type PhotoResult = { ok: true; photo: ProductPhoto } | { ok: false; reason: PhotoFailureReason };

export interface LoadProductPhotoOptions {
  signal?: AbortSignal;
  maxEdge?: number;
  /** Tests and ai:measure only. */
  fetchImage?: (url: string, options: FetchImageOptions) => Promise<FetchedImage>;
  prepare?: (bytes: Buffer, options: PrepareImageOptions) => Promise<PreparedImage>;
}

export async function loadProductPhoto(
  url: string,
  { signal, maxEdge = PHOTO_MAX_EDGE, fetchImage = fetchPublicImage, prepare = prepareImage }: LoadProductPhotoOptions = {},
): Promise<PhotoResult> {
  try {
    const fetched = await fetchImage(url, { signal });
    const image = await prepare(fetched.bytes, { maxEdge });
    return {
      ok: true,
      photo: {
        url,
        mediaType: image.mediaType,
        base64: image.data.toString("base64"),
        width: image.width,
        height: image.height,
        bytes: image.bytes,
        tokens: image.tokens,
      },
    };
  } catch (error) {
    if (error instanceof ImageFetchError && error.code !== "cancelled") return { ok: false, reason: error.code };
    if (error instanceof ImagePrepareError) return { ok: false, reason: error.code };
    throw error;
  }
}

const NOTICES: Record<PhotoFailureReason, PhotoNoticeCode> = {
  invalid_url: "photo_unreachable",
  blocked_address: "photo_unreachable",
  too_many_redirects: "photo_unreachable",
  http_error: "photo_unreachable",
  network: "photo_unreachable",
  timeout: "photo_unreachable",
  unsupported_type: "photo_unsupported",
  decode_failed: "photo_unsupported",
  too_large: "photo_too_large",
  too_many_pixels: "photo_too_large",
};

// What the owner is told; the detailed reason stays on the attempt.
export function photoNoticeCode(reason: PhotoFailureReason): PhotoNoticeCode {
  return NOTICES[reason];
}
