"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn, focusRing } from "@/lib/utils";
import { NAV_ITEMS, isNavItemActive } from "./nav-items";

// The main navigation, used by the desktop sidebar and the mobile sheet.
// The current page has aria-current, a bar in the accent color and a
// heavier weight, so it isn't marked by color alone.
export function AppNav({ onNavigate }: { onNavigate?: () => void }) {
  return <AppNavLinks pathname={usePathname()} onNavigate={onNavigate} />;
}

// The same links without reading the URL; pathname null marks no item.
// Under a dynamic segment (e.g. /dashboard/products/[id]) usePathname
// suspends during prerendering, so this is AppNav's Suspense fallback and the
// static shell still has a working nav.
export function AppNavLinks({
  pathname,
  onNavigate,
}: {
  pathname: string | null;
  onNavigate?: () => void;
}) {
  const t = useTranslations("Nav");

  return (
    <nav aria-label={t("label")}>
      <ul className="flex flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const active = pathname !== null && isNavItemActive(pathname, item);
          const Icon = item.icon;
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-h-11 items-center gap-3 rounded-md px-3 text-sm transition-colors md:min-h-9",
                  focusRing,
                  active
                    ? "bg-accent font-semibold text-foreground before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <Icon aria-hidden="true" className={cn("size-4", active && "text-primary")} />
                {t(item.key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
