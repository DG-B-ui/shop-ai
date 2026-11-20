import { describe, expect, it } from "vitest";
import { shouldGuardNavigation, type GuardedClick, type GuardedLink } from "./navigation-guard";

const CURRENT = "https://shop.example/ro/dashboard/products/abc?status=draft";

const click = (overrides: Partial<GuardedClick> = {}): GuardedClick => ({
  button: 0,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  defaultPrevented: false,
  ...overrides,
});

const link = (href: string, overrides: Partial<GuardedLink> = {}): GuardedLink => ({
  href,
  target: "",
  download: false,
  ...overrides,
});

describe("shouldGuardNavigation", () => {
  it("guards a plain click on an in-app link", () => {
    expect(shouldGuardNavigation(click(), link("https://shop.example/ro/dashboard"), CURRENT)).toBe(true);
  });

  it("guards a link to another version of the same page", () => {
    expect(
      shouldGuardNavigation(click(), link("https://shop.example/ro/dashboard/products/abc?status=draft&v=1"), CURRENT),
    ).toBe(true);
  });

  it("guards an explicit target of _self", () => {
    expect(shouldGuardNavigation(click(), link("https://shop.example/ro", { target: "_self" }), CURRENT)).toBe(true);
  });

  it("leaves external links to the beforeunload prompt", () => {
    expect(shouldGuardNavigation(click(), link("https://other.example/"), CURRENT)).toBe(false);
    expect(shouldGuardNavigation(click(), link("mailto:shop@example.com"), CURRENT)).toBe(false);
  });

  it.each([
    ["the meta key", { metaKey: true }],
    ["the ctrl key", { ctrlKey: true }],
    ["the shift key", { shiftKey: true }],
    ["the alt key", { altKey: true }],
    ["the middle button", { button: 1 }],
  ])("ignores a click with %s (opens elsewhere, the page stays)", (_label, overrides) => {
    expect(shouldGuardNavigation(click(overrides), link("https://shop.example/ro/dashboard"), CURRENT)).toBe(false);
  });

  it("ignores a click something else already handled", () => {
    expect(
      shouldGuardNavigation(click({ defaultPrevented: true }), link("https://shop.example/ro/dashboard"), CURRENT),
    ).toBe(false);
  });

  it("ignores links that open a new tab or download", () => {
    expect(
      shouldGuardNavigation(click(), link("https://shop.example/ro/dashboard", { target: "_blank" }), CURRENT),
    ).toBe(false);
    expect(
      shouldGuardNavigation(click(), link("https://shop.example/export.csv", { download: true }), CURRENT),
    ).toBe(false);
  });

  it("ignores a jump to an anchor on the same page", () => {
    expect(shouldGuardNavigation(click(), link(`${CURRENT}#versions`), CURRENT)).toBe(false);
    expect(shouldGuardNavigation(click(), link(`${CURRENT}#top`), `${CURRENT}#versions`)).toBe(false);
  });

  it("ignores an href that isn't a URL", () => {
    expect(shouldGuardNavigation(click(), link("http://"), CURRENT)).toBe(false);
  });
});
