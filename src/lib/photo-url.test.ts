import { describe, expect, it } from "vitest";
import { usablePhotoUrl } from "./photo-url";

describe("usablePhotoUrl", () => {
  it.each([
    "https://cdn.shopify.com/s/files/1/0001/products/cana.jpg?v=1",
    "http://example.com/images/lamp.png",
    "https://images.example.ro/a/b/c.webp",
  ])("keeps a real product image URL: %s", (url) => {
    expect(usablePhotoUrl(url)).toBe(url);
  });

  it.each([null, undefined, "", "   "])("returns null for no URL (%j)", (url) => {
    expect(usablePhotoUrl(url)).toBeNull();
  });

  // The demo seed's random placeholder photos (until Task 7.5).
  it.each([
    "https://picsum.photos/seed/cana-ceramica-cu-capac-din-bambus/800/800",
    "https://PICSUM.photos/200",
    "http://picsum.photos/id/1/400/400",
    "https://fastly.picsum.photos/id/1/800/800.jpg?hmac=abc",
    "https://picsum.photos./seed/x/800/800",
  ])("treats a picsum placeholder as no image: %s", (url) => {
    expect(usablePhotoUrl(url)).toBeNull();
  });

  it("doesn't treat look-alike hosts as picsum", () => {
    expect(usablePhotoUrl("https://notpicsum.photos/a.jpg")).toBe("https://notpicsum.photos/a.jpg");
    expect(usablePhotoUrl("https://picsum.photos.example.com/a.jpg")).toBe(
      "https://picsum.photos.example.com/a.jpg",
    );
  });

  it.each(["not a url", "ftp://example.com/a.jpg", "file:///etc/passwd", "data:image/png;base64,AAAA"])(
    "returns null for a value that isn't an http(s) URL: %s",
    (url) => {
      expect(usablePhotoUrl(url)).toBeNull();
    },
  );
});
