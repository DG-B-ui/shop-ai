import { DownloadIcon, LayoutDashboardIcon, PackageIcon, UploadIcon, type LucideIcon } from "lucide-react";

export type NavItem = {
  key: "dashboard" | "products" | "import" | "export";
  /** Without the locale prefix; the i18n Link adds it. */
  href: "/dashboard" | "/dashboard/products" | "/dashboard/import" | "/dashboard/export";
  icon: LucideIcon;
  /** "exact" for a parent route that would otherwise match its children. */
  match: "exact" | "prefix";
};

// Label: Nav.<key>.
export const NAV_ITEMS: readonly NavItem[] = [
  { key: "dashboard", href: "/dashboard", icon: LayoutDashboardIcon, match: "exact" },
  { key: "products", href: "/dashboard/products", icon: PackageIcon, match: "prefix" },
  { key: "import", href: "/dashboard/import", icon: UploadIcon, match: "prefix" },
  { key: "export", href: "/dashboard/export", icon: DownloadIcon, match: "prefix" },
];

function trimTrailingSlash(path: string): string {
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}

// pathname is next-intl's usePathname(): the path without the locale.
export function isNavItemActive(pathname: string, item: NavItem): boolean {
  const path = trimTrailingSlash(pathname);
  if (path === item.href) return true;
  return item.match === "prefix" && path.startsWith(`${item.href}/`);
}
