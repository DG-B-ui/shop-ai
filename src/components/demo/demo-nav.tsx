"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn, focusRing } from "@/lib/utils";

const ITEMS = [
  { key: "products", href: "/demo/products" },
  { key: "export", href: "/demo/export" },
] as const;

// The demo's two pages. Like AppNav: usePathname suspends under a dynamic
// segment (the product page), so DemoNavLinks without a pathname is the
// Suspense fallback.
export function DemoNav() {
  return <DemoNavLinks pathname={usePathname()} />;
}

export function DemoNavLinks({ pathname }: { pathname: string | null }) {
  const t = useTranslations("Demo");
  return (
    <nav aria-label={t("navLabel")}>
      <ul className="inline-flex gap-1 rounded-lg bg-muted p-1">
        {ITEMS.map((item) => {
          const active = pathname !== null && (pathname === item.href || pathname.startsWith(`${item.href}/`));
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-11 items-center rounded-md px-4 text-sm font-medium whitespace-nowrap transition-colors md:h-8",
                  active ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                  focusRing,
                )}
              >
                {t(item.key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
