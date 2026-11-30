import { describe, expect, it } from "vitest";
import { NAV_ITEMS, isNavItemActive, type NavItem } from "./nav-items";

function item(key: NavItem["key"]): NavItem {
  const found = NAV_ITEMS.find((navItem) => navItem.key === key);
  if (!found) throw new Error(`No nav item ${key}`);
  return found;
}

// Pathnames come from next-intl's usePathname, without the locale prefix.
function activeKeys(pathname: string) {
  return NAV_ITEMS.filter((navItem) => isNavItemActive(pathname, navItem)).map(
    (navItem) => navItem.key,
  );
}

describe("isNavItemActive", () => {
  it("marks Dashboard active only on the dashboard itself", () => {
    expect(isNavItemActive("/dashboard", item("dashboard"))).toBe(true);
    expect(isNavItemActive("/dashboard/import", item("dashboard"))).toBe(false);
    expect(isNavItemActive("/dashboard/products", item("dashboard"))).toBe(false);
  });

  it("marks Import and Products active on their pages and the pages below them", () => {
    expect(activeKeys("/dashboard/import")).toEqual(["import"]);
    expect(activeKeys("/dashboard/products")).toEqual(["products"]);
    expect(activeKeys("/dashboard/products/123")).toEqual(["products"]);
  });

  it("marks Export active on its page, after Import in the nav", () => {
    expect(activeKeys("/dashboard/export")).toEqual(["export"]);
    expect(NAV_ITEMS.map((navItem) => navItem.key)).toEqual(["dashboard", "products", "import", "export"]);
  });

  it("ignores a trailing slash", () => {
    expect(activeKeys("/dashboard/")).toEqual(["dashboard"]);
    expect(activeKeys("/dashboard/import/")).toEqual(["import"]);
  });

  it("marks nothing active outside the dashboard or on a similar-looking path", () => {
    expect(activeKeys("/")).toEqual([]);
    expect(activeKeys("/sign-in")).toEqual([]);
    expect(activeKeys("/dashboard/importx")).toEqual([]);
  });
});
