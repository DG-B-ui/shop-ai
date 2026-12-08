import { afterEach, describe, expect, it, vi } from "vitest";
import { siteUrl } from "./site-url";

describe("siteUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses BETTER_AUTH_URL, the app's public URL", () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://shop-ai.example.com");
    expect(siteUrl()).toBe("https://shop-ai.example.com");
  });

  it("strips a trailing slash", () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://shop-ai.example.com/");
    expect(siteUrl()).toBe("https://shop-ai.example.com");
  });

  it("falls back to the local dev server", () => {
    vi.stubEnv("BETTER_AUTH_URL", "");
    expect(siteUrl()).toBe("http://localhost:3000");
  });
});
