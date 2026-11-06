import { describe, expect, it } from "vitest";
import { apiTranslator, localeFromCookieHeader } from "./api-locale";

describe("localeFromCookieHeader", () => {
  it("returns ro when there is no cookie header", () => {
    expect(localeFromCookieHeader(null)).toBe("ro");
  });

  it("returns en for NEXT_LOCALE=en", () => {
    expect(localeFromCookieHeader("NEXT_LOCALE=en")).toBe("en");
  });

  it("returns ro for an unsupported locale", () => {
    expect(localeFromCookieHeader("NEXT_LOCALE=fr")).toBe("ro");
  });

  it("finds NEXT_LOCALE among other cookies", () => {
    expect(
      localeFromCookieHeader("better-auth.session_token=abc; NEXT_LOCALE=en; x=1"),
    ).toBe("en");
  });

  it("does not match a cookie whose name only ends in NEXT_LOCALE", () => {
    expect(localeFromCookieHeader("OLD_NEXT_LOCALE=en")).toBe("ro");
  });
});

describe("apiTranslator", () => {
  it("returns the Romanian message for ro", () => {
    expect(apiTranslator("ro")("productNotFound")).toBe(
      "Produsul nu a fost găsit.",
    );
  });

  it("returns the English message for en", () => {
    expect(apiTranslator("en")("productNotFound")).toBe("Product not found.");
  });
});
