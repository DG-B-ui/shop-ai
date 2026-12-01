import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { ImageFetchError, type ImageFetchErrorCode } from "./image-fetch";
import { ImagePrepareError } from "./image-prepare";
import {
  loadProductPhoto,
  PHOTO_MAX_EDGE,
  photoNoticeCode,
  type PhotoFailureReason,
} from "./product-photo";

const URL_ = "https://cdn.shopify.com/s/files/cana.jpg";

async function jpeg(width: number, height: number) {
  return sharp({ create: { width, height, channels: 3, background: { r: 10, g: 120, b: 60 } } })
    .jpeg()
    .toBuffer();
}

describe("loadProductPhoto", () => {
  it("fetches, resizes to PHOTO_MAX_EDGE and returns base64 with the measurements", async () => {
    const bytes = await jpeg(2400, 1600);
    const fetchImage = vi.fn(async () => ({ bytes, contentType: "image/jpeg" as const, finalUrl: URL_ }));
    const controller = new AbortController();

    const result = await loadProductPhoto(URL_, { signal: controller.signal, fetchImage });

    expect(fetchImage).toHaveBeenCalledWith(URL_, expect.objectContaining({ signal: controller.signal }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { photo } = result;
    expect(Math.max(photo.width, photo.height)).toBe(PHOTO_MAX_EDGE);
    expect(photo.mediaType).toBe("image/jpeg");
    expect(Buffer.from(photo.base64, "base64").length).toBe(photo.bytes);
    expect(photo.tokens).toBe(Math.ceil(photo.width / 28) * Math.ceil(photo.height / 28));
    expect(photo.url).toBe(URL_);
  });

  it("can resize to another edge (for ai:measure)", async () => {
    const bytes = await jpeg(2000, 2000);
    const result = await loadProductPhoto(URL_, {
      maxEdge: 512,
      fetchImage: async () => ({ bytes, contentType: "image/jpeg", finalUrl: URL_ }),
    });
    expect(result).toMatchObject({ ok: true, photo: { width: 512, height: 512 } });
  });

  it.each<[ImageFetchErrorCode, PhotoFailureReason]>([
    ["invalid_url", "invalid_url"],
    ["blocked_address", "blocked_address"],
    ["too_many_redirects", "too_many_redirects"],
    ["http_error", "http_error"],
    ["network", "network"],
    ["timeout", "timeout"],
    ["too_large", "too_large"],
    ["unsupported_type", "unsupported_type"],
  ])("turns the fetch error %s into the failure reason %s", async (code, reason) => {
    const result = await loadProductPhoto(URL_, {
      fetchImage: async () => {
        throw new ImageFetchError(code, "test");
      },
    });
    expect(result).toEqual({ ok: false, reason });
  });

  it.each([
    ["decode_failed", "decode_failed"],
    ["too_many_pixels", "too_many_pixels"],
  ] as const)("turns the resize error %s into %s", async (code, reason) => {
    const result = await loadProductPhoto(URL_, {
      fetchImage: async () => ({ bytes: Buffer.from("x"), contentType: "image/jpeg", finalUrl: URL_ }),
      prepare: async () => {
        throw new ImagePrepareError(code, "test");
      },
    });
    expect(result).toEqual({ ok: false, reason });
  });

  it("fails as decode_failed when the bytes don't decode", async () => {
    const result = await loadProductPhoto(URL_, {
      fetchImage: async () => ({
        bytes: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]),
        contentType: "image/jpeg",
        finalUrl: URL_,
      }),
    });
    expect(result).toEqual({ ok: false, reason: "decode_failed" });
  });

  it("rethrows a cancel instead of reporting a photo failure", async () => {
    const promise = loadProductPhoto(URL_, {
      fetchImage: async () => {
        throw new ImageFetchError("cancelled", "aborted");
      },
    });
    await expect(promise).rejects.toMatchObject({ code: "cancelled" });
  });

  it("rethrows unexpected errors (bugs)", async () => {
    const promise = loadProductPhoto(URL_, {
      fetchImage: async () => {
        throw new TypeError("boom");
      },
    });
    await expect(promise).rejects.toBeInstanceOf(TypeError);
  });
});

describe("photoNoticeCode", () => {
  it.each<[PhotoFailureReason, string]>([
    ["invalid_url", "photo_unreachable"],
    ["blocked_address", "photo_unreachable"],
    ["too_many_redirects", "photo_unreachable"],
    ["http_error", "photo_unreachable"],
    ["network", "photo_unreachable"],
    ["timeout", "photo_unreachable"],
    ["unsupported_type", "photo_unsupported"],
    ["decode_failed", "photo_unsupported"],
    ["too_large", "photo_too_large"],
    ["too_many_pixels", "photo_too_large"],
  ])("shows %s to the owner as %s", (reason, code) => {
    expect(photoNoticeCode(reason)).toBe(code);
  });
});
